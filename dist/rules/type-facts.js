import { dirname } from "node:path";
import { Node, Project, ts } from "ts-morph";
import { declarationOf, unwrap } from "./binding.js";
export class TypeFacts {
    static #projects = new Map();
    static #sources = new WeakMap();
    static at(context, expression) {
        const node = this.#node(context, expression);
        if (!node)
            return;
        const { parent } = expression;
        const isOptional = parent?.type === "MemberExpression" &&
            parent.optional &&
            parent.object === expression;
        const declared = node.getType();
        return isOptional ? declared.getNonNullableType() : declared;
    }
    static isError(context, expression) {
        const type = this.at(context, expression);
        if (type && !type.isAny() && !type.isUnknown())
            return this.isBuiltIn(type, "Error");
        const node = unwrap(expression);
        if (node.type !== "Identifier")
            return false;
        const binding = declarationOf(context, node);
        return binding?.type === "CatchClause";
    }
    static isBuiltIn(type, name) {
        if (type.isUnion())
            return type.getUnionTypes().every((part) => this.isBuiltIn(part, name));
        if (type.isIntersection())
            return type
                .getIntersectionTypes()
                .some((part) => this.isBuiltIn(part, name));
        if (type.isTypeParameter()) {
            const constraint = type.getConstraint();
            return !!constraint && this.isBuiltIn(constraint, name);
        }
        const symbol = type.getSymbol();
        if (symbol?.getName() === name &&
            symbol.getDeclarations().some((node) => this.#isLib(node)))
            return true;
        return type.getBaseTypes().some((base) => this.isBuiltIn(base, name));
    }
    static methodOwner(context, call) {
        const node = this.#node(context, call);
        if (!node || !Node.isCallExpression(node))
            return null;
        const checker = node.getProject().getTypeChecker();
        const signature = checker.getResolvedSignature(node);
        const declaration = signature?.compilerSignature.getDeclaration();
        if (!declaration || !ts.isInterfaceDeclaration(declaration.parent))
            return null;
        const program = node.getProject().getProgram();
        if (!program.compilerObject.isSourceFileDefaultLibrary(declaration.getSourceFile()))
            return null;
        return declaration.parent.name.text;
    }
    static isPackageEntry(source, name) {
        if (!source.isFromExternalLibrary())
            return false;
        const file = source.getFilePath();
        const options = source.getProject().getCompilerOptions();
        const { resolvedModule } = ts.resolveModuleName(name, file, options, ts.sys);
        return (resolvedModule?.packageId?.name === name &&
            resolvedModule.resolvedFileName === file);
    }
    static #isLib(node) {
        const program = node.getProject().getProgram();
        return program.isSourceFileDefaultLibrary(node.getSourceFile());
    }
    static #node(context, expression) {
        const file = this.#source(context);
        const [start, end] = expression.range;
        return file.getDescendantAtStartWithWidth(start, end - start);
    }
    static #source({ physicalFilename, sourceCode, cwd }) {
        const cached = this.#sources.get(sourceCode.ast);
        if (cached)
            return cached;
        const config = ts.findConfigFile(dirname(physicalFilename), (path) => ts.sys.fileExists(path));
        const root = this.#project(config, cwd);
        const owner = root.references.get(physicalFilename.replaceAll("\\", "/"));
        const { project } = owner ? this.#project(owner, cwd) : root;
        const source = project.getSourceFile(physicalFilename) ??
            project.createSourceFile(physicalFilename, sourceCode.text, {
                overwrite: true,
            });
        if (source.getFullText() !== sourceCode.text)
            source.replaceWithText(sourceCode.text);
        this.#sources.set(sourceCode.ast, source);
        return source;
    }
    static #project(config, cwd) {
        const key = config ?? cwd;
        const cached = this.#projects.get(key);
        if (cached)
            return cached;
        const project = this.#open(config);
        const files = { project, references: this.#references(project) };
        this.#projects.set(key, files);
        return files;
    }
    static #references(project) {
        const owners = new Map();
        const program = project.getProgram();
        const pending = new Set(program.getResolvedProjectReferences());
        for (const reference of pending) {
            if (!reference)
                continue;
            const { commandLine, sourceFile, references } = reference;
            for (const file of commandLine.fileNames)
                owners.set(file, sourceFile.fileName);
            references?.forEach((child) => pending.add(child));
        }
        return owners;
    }
    static #open(config) {
        if (config)
            return new Project({
                tsConfigFilePath: config,
                compilerOptions: { allowJs: true },
                skipFileDependencyResolution: true,
            });
        return new Project({
            compilerOptions: {
                strict: true,
                allowJs: true,
                target: ts.ScriptTarget.ES2023,
                module: ts.ModuleKind.NodeNext,
            },
        });
    }
}
