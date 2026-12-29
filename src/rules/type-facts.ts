import { dirname } from "node:path"
import type { Context, ESTree } from "@oxlint/plugins"
import { Node, Project, ts, type SourceFile, type Type } from "ts-morph"
import { declarationOf, unwrap } from "./binding.ts"

export class TypeFacts {
  static readonly #projects = new Map<string, Project>()
  static readonly #owners = new Map<string, ReadonlyMap<string, string>>()
  static readonly #sources = new WeakMap<ESTree.Program, SourceFile>()

  static at(context: Context, expression: ESTree.Node): Type | undefined {
    const node = this.#node(context, expression)
    if (!node) return
    const { parent } = expression
    const isOptional =
      parent?.type === "MemberExpression" &&
      parent.optional &&
      parent.object === expression
    const declared = node.getType()
    return isOptional ? declared.getNonNullableType() : declared
  }

  static isError(context: Context, expression: ESTree.Expression): boolean {
    const type = this.at(context, expression)
    if (type && !type.isAny() && !type.isUnknown())
      return this.isBuiltIn(type, "Error")
    const node = unwrap(expression)
    if (node.type !== "Identifier") return false
    const binding = declarationOf(context, node)
    return binding?.type === "CatchClause"
  }

  static isBuiltIn(type: Type, name: "Error" | "RegExp"): boolean {
    if (type.isUnion())
      return type.getUnionTypes().every((part) => this.isBuiltIn(part, name))
    if (type.isIntersection())
      return type
        .getIntersectionTypes()
        .some((part) => this.isBuiltIn(part, name))
    if (type.isTypeParameter()) {
      const constraint = type.getConstraint()
      return !!constraint && this.isBuiltIn(constraint, name)
    }
    const symbol = type.getSymbol()
    if (
      symbol?.getName() === name &&
      symbol.getDeclarations().some((node) => this.#isLib(node))
    )
      return true
    return type.getBaseTypes().some((base) => this.isBuiltIn(base, name))
  }

  static methodOwner(
    context: Context,
    call: ESTree.CallExpression,
  ): string | null {
    const node = this.#node(context, call)
    if (!node || !Node.isCallExpression(node)) return null
    const checker = node.getProject().getTypeChecker()
    const signature = checker.getResolvedSignature(node)
    const declaration = signature?.compilerSignature.getDeclaration()
    if (!declaration || !ts.isInterfaceDeclaration(declaration.parent))
      return null
    const program = node.getProject().getProgram()
    if (
      !program.compilerObject.isSourceFileDefaultLibrary(
        declaration.getSourceFile(),
      )
    )
      return null
    return declaration.parent.name.text
  }

  static isPackageEntry(source: SourceFile, name: string): boolean {
    if (!source.isFromExternalLibrary()) return false
    const file = source.getFilePath()
    const options = source.getProject().getCompilerOptions()
    const { resolvedModule } = ts.resolveModuleName(name, file, options, ts.sys)
    return (
      resolvedModule?.packageId?.name === name &&
      resolvedModule.resolvedFileName === file
    )
  }

  static #isLib(node: Node): boolean {
    const program = node.getProject().getProgram()
    return program.isSourceFileDefaultLibrary(node.getSourceFile())
  }

  static #node(context: Context, expression: ESTree.Node): Node | undefined {
    const file = this.#source(context)
    const [start, end] = expression.range
    return file.getDescendantAtStartWithWidth(start, end - start)
  }

  static #source({ physicalFilename, sourceCode, cwd }: Context): SourceFile {
    const cached = this.#sources.get(sourceCode.ast)
    if (cached) return cached
    const config = ts.findConfigFile(dirname(physicalFilename), (path) =>
      ts.sys.fileExists(path),
    )
    const owner =
      config &&
      this.#references(config).get(physicalFilename.replaceAll("\\", "/"))
    const project = this.#project(owner ?? config, cwd)
    const source =
      project.getSourceFile(physicalFilename) ??
      project.createSourceFile(physicalFilename, sourceCode.text, {
        overwrite: true,
      })
    if (source.getFullText() !== sourceCode.text)
      source.replaceWithText(sourceCode.text)
    this.#sources.set(sourceCode.ast, source)
    return source
  }

  static #project(config: string | undefined, cwd: string): Project {
    const key = config ?? cwd
    const cached = this.#projects.get(key)
    if (cached) return cached
    const project = this.#open(config)
    this.#projects.set(key, project)
    return project
  }

  static #references(config: string): ReadonlyMap<string, string> {
    const cached = this.#owners.get(config)
    if (cached) return cached
    const owners = new Map<string, string>()
    // Walk config metadata before opening a potentially unused solution program.
    const root = this.#parse(config, { ...ts.sys, readDirectory: () => [] })
    const pending = new Set(this.#children(root))
    for (const path of pending) {
      if (path === config || !ts.sys.fileExists(path)) continue
      const parsed = this.#parse(path, ts.sys)
      for (const file of parsed.fileNames) owners.set(file, path)
      for (const child of this.#children(parsed)) pending.add(child)
    }
    this.#owners.set(config, owners)
    return owners
  }

  static #parse(path: string, host: ts.ParseConfigHost): ts.ParsedCommandLine {
    const source = ts.readJsonConfigFile(path, (file) => ts.sys.readFile(file))
    return ts.parseJsonSourceFileConfigFileContent(source, host, dirname(path))
  }

  static #children(config: ts.ParsedCommandLine): string[] {
    return config.projectReferences?.map(ts.resolveProjectReferencePath) ?? []
  }

  static #open(config: string | undefined): Project {
    if (config)
      return new Project({
        tsConfigFilePath: config,
        compilerOptions: { allowJs: true },
        skipFileDependencyResolution: true,
      })
    return new Project({
      compilerOptions: {
        strict: true,
        allowJs: true,
        target: ts.ScriptTarget.ES2023,
        module: ts.ModuleKind.NodeNext,
      },
    })
  }
}
