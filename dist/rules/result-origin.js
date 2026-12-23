var _a;
import { constInitializer, declarationOf, importedName, isTransparentWrapper, methodName, } from "./binding.js";
import { ResultType } from "./result-type.js";
export function isResult(origin) {
    return origin === "result" || origin === "observed";
}
export class ResultOrigin {
    static #typedExpressions = new Set([
        "Identifier",
        "MemberExpression",
        "CallExpression",
        "AwaitExpression",
        "ConditionalExpression",
        "LogicalExpression",
        "TSAsExpression",
        "TSNonNullExpression",
        "TSTypeAssertion",
    ]);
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
    static #origins = new WeakMap();
    #context;
    constructor(context) {
        this.#context = context;
    }
    of(node) {
        const cached = _a.#origins.get(node);
        if (cached !== undefined)
            return cached;
        // Mark the node before following const aliases, which can form cycles.
        _a.#origins.set(node, null);
        const origin = this.#resolve(node) ?? this.#inferred(node);
        _a.#origins.set(node, origin);
        return origin;
    }
    #inferred(node) {
        if (!_a.#typedExpressions.has(node.type))
            return null;
        return ResultType.matches(this.#context, node) ? "result" : null;
    }
    #resolve(node) {
        if (node.type === "Identifier")
            return this.#binding(node);
        if (node.type === "CallExpression")
            return this.#call(node);
        if (node.type === "AwaitExpression")
            return this.of(node.argument);
        if (node.type === "ConditionalExpression")
            return this.#conditional(node);
        if (node.type === "MemberExpression" && methodName(node) === "Result") {
            return this.of(node.object) === "namespace" ? "factory" : null;
        }
        return this.#wrapped(node);
    }
    #conditional(node) {
        const left = this.of(node.consequent);
        const right = this.of(node.alternate);
        return left === right ? left : null;
    }
    #wrapped(node) {
        return isTransparentWrapper(node) ? this.of(node.expression) : null;
    }
    #binding(id) {
        const declaration = declarationOf(this.#context, id);
        if (!declaration)
            return null;
        if (declaration.type !== "VariableDeclarator")
            return this.#import(declaration);
        const init = constInitializer(declaration);
        return init ? this.of(init) : null;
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
            return this.of(callee) === "observer" ? "observed" : null;
        const name = methodName(callee);
        if (!name)
            return null;
        const [first] = call.arguments;
        if (name === "then" &&
            call.arguments.length === 1 &&
            this.of(first) === "observer")
            return "observed";
        const receiver = this.of(callee.object);
        if (receiver !== "factory")
            return _a.#transform(name, receiver);
        return this.#staticCall(name, call);
    }
    #staticCall(name, call) {
        if (_a.#factories.has(name))
            return "result";
        if (call.arguments.length >= 2)
            return _a.#transform(name, this.of(call.arguments[0]));
        return _a.#observations.has(name) ? "observer" : null;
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
