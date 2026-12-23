var _a;
import { declarationOf, importedName } from "./binding.js";
export function methodName(member) {
    const { property, computed } = member;
    if (!computed && property.type === "Identifier")
        return property.name;
    if (property.type === "Literal" && typeof property.value === "string")
        return property.value;
    return null;
}
export function isResult(origin) {
    return origin === "result" || origin === "observed";
}
export class ResultOrigin {
    static #factories = new Set([
        "ok",
        "err",
        "try",
        "tryPromise",
        "gen",
        "all",
        "allAsync",
        "flatten",
    ]);
    static #observations = new Set([
        "tapError",
        "tapErrorAsync",
        "tapBoth",
        "tapBothAsync",
    ]);
    static #transformations = new Set([
        "map",
        "mapError",
        "tap",
        "tapAsync",
    ]);
    static #fallible = new Set([
        "andThen",
        "andThenAsync",
        "tryRecover",
        "tryRecoverAsync",
    ]);
    #origins = new WeakMap();
    #context;
    constructor(context) {
        this.#context = context;
    }
    of(node) {
        const cached = this.#origins.get(node);
        if (cached !== undefined)
            return cached;
        // Mark the node before following const aliases, which can form cycles.
        this.#origins.set(node, null);
        const origin = this.#resolve(node);
        this.#origins.set(node, origin);
        return origin;
    }
    #resolve(node) {
        if (node.type === "Identifier")
            return this.#binding(node);
        if (node.type === "CallExpression")
            return this.#call(node);
        if (node.type === "AwaitExpression")
            return this.of(node.argument);
        if (node.type === "MemberExpression" && methodName(node) === "Result") {
            return this.of(node.object) === "namespace" ? "factory" : null;
        }
        return this.#wrapped(node);
    }
    #wrapped(node) {
        if (node.type === "ChainExpression" ||
            node.type === "TSAsExpression" ||
            node.type === "TSNonNullExpression" ||
            node.type === "TSSatisfiesExpression" ||
            node.type === "TSTypeAssertion") {
            return this.of(node.expression);
        }
        return null;
    }
    #binding(id) {
        const declaration = declarationOf(this.#context, id);
        if (!declaration)
            return null;
        if (declaration.type !== "VariableDeclarator")
            return this.#import(declaration);
        const { parent, init } = declaration;
        if (parent.type !== "VariableDeclaration" || parent.kind !== "const")
            return null;
        if (declaration.id.type !== "Identifier" || !init)
            return null;
        return this.of(init);
    }
    #import(node) {
        const name = importedName(node, "better-result");
        if (name === "*")
            return "namespace";
        return name === "Result" ? "factory" : null;
    }
    #call(call) {
        const { callee } = call;
        if (callee.type !== "MemberExpression")
            return null;
        const name = methodName(callee);
        if (!name)
            return null;
        const receiver = this.of(callee.object);
        if (receiver === "factory" && _a.#factories.has(name))
            return "result";
        if (receiver === "factory" && call.arguments.length >= 2) {
            return _a.#transform(name, this.of(call.arguments[0]));
        }
        return _a.#transform(name, receiver);
    }
    static #transform(name, receiver) {
        if (!isResult(receiver))
            return null;
        if (this.#observations.has(name))
            return "observed";
        if (this.#fallible.has(name))
            return "result";
        if (this.#transformations.has(name))
            return receiver;
        return null;
    }
}
_a = ResultOrigin;
