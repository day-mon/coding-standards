import { dirname } from "node:path";
import { Project, ts } from "ts-morph";
export class ResultType {
    static #projects = new Map();
    static #sources = new WeakMap();
    static matches(context, expression) {
        const type = this.#typeAt(context, expression);
        if (!type)
            return false;
        const variants = type.isUnion() ? type.getUnionTypes() : [type];
        return variants.every((variant) => this.#isVariant(variant));
    }
    static hasErrorMessage(context, expression) {
        const type = this.#typeAt(context, expression);
        const message = type?.getProperty("message");
        if (!message)
            return false;
        const declarations = message.getDeclarations();
        return declarations.some((declaration) => {
            const owner = declaration.getFirstAncestorByKind(ts.SyntaxKind.InterfaceDeclaration);
            if (owner?.getName() !== "Error")
                return false;
            const source = declaration.getSourceFile();
            const program = source.getProject().getProgram();
            return program.compilerObject.isSourceFileDefaultLibrary(source.compilerNode);
        });
    }
    static #typeAt(context, expression) {
        const file = this.#source(context);
        const [start, end] = expression.range;
        const node = file.getDescendantAtStartWithWidth(start, end - start);
        if (!node)
            return;
        const { parent } = expression;
        const isOptional = parent?.type === "MemberExpression" &&
            parent.optional &&
            parent.object === expression;
        const declared = node.getType();
        return isOptional ? declared.getNonNullableType() : declared;
    }
    static #isVariant(type) {
        const symbol = type.getSymbol();
        if (!symbol)
            return false;
        const name = symbol.getName();
        if (name !== "Ok" && name !== "Err")
            return false;
        const declarations = symbol.getDeclarations();
        return declarations.some((declaration) => {
            const path = declaration.getSourceFile().getFilePath();
            return path.includes("/node_modules/better-result/");
        });
    }
    static #source({ physicalFilename, sourceCode, cwd }) {
        const cached = this.#sources.get(sourceCode.ast);
        if (cached)
            return cached;
        const config = ts.findConfigFile(dirname(physicalFilename), (path) => ts.sys.fileExists(path));
        const key = config ?? cwd;
        const project = this.#projects.get(key) ?? this.#open(config);
        this.#projects.set(key, project);
        const source = project.getSourceFile(physicalFilename) ??
            project.createSourceFile(physicalFilename, sourceCode.text, {
                overwrite: true,
            });
        if (source.getFullText() !== sourceCode.text)
            source.replaceWithText(sourceCode.text);
        this.#sources.set(sourceCode.ast, source);
        return source;
    }
    static #open(config) {
        if (config)
            return new Project({
                tsConfigFilePath: config,
                skipFileDependencyResolution: true,
            });
        return new Project({
            compilerOptions: {
                strict: true,
                allowJs: true,
                module: ts.ModuleKind.NodeNext,
            },
        });
    }
}
