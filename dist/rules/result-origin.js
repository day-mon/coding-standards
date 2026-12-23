var _a;
import { argumentAt, constInitializer, declarationOf, isTransparentWrapper, methodName, resolveValue, } from "./binding.js";
import { ResultType } from "./result-type.js";
import { TypeFacts } from "./type-facts.js";
export function isResult(origin) {
    return origin === "result" || origin === "observed";
}
export class ResultOrigin {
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
        const origin = this.#resolve(node);
        _a.#origins.set(node, origin);
        return origin;
    }
    #resolve(node) {
        const type = TypeFacts.at(this.#context, node);
        if (!type)
            return null;
        if (ResultType.matches(type))
            return this.#observed(node) ? "observed" : "result";
        return ResultType.isFactory(type) ? "factory" : null;
    }
    #observed(node) {
        if (node.type === "ConditionalExpression")
            return (this.of(node.consequent) === "observed" &&
                this.of(node.alternate) === "observed");
        if (isTransparentWrapper(node))
            return this.of(node.expression) === "observed";
        if (node.type === "CallExpression")
            return this.#observedCall(node);
        if (node.type === "Identifier") {
            const init = constInitializer(declarationOf(this.#context, node));
            return !!init && this.of(init) === "observed";
        }
        if (node.type !== "AwaitExpression")
            return false;
        return this.#observedAwait(node);
    }
    #observedAwait(node) {
        const awaited = resolveValue(this.#context, node.argument);
        return awaited.type === "CallExpression" && this.#observedCall(awaited);
    }
    #isObserver(expression) {
        const node = resolveValue(this.#context, expression);
        if (node.type !== "CallExpression" || node.arguments.length !== 1)
            return false;
        const { callee } = node;
        if (callee.type !== "MemberExpression")
            return false;
        const method = methodName(callee);
        return (!!method &&
            _a.#observations.has(method) &&
            this.of(callee.object) === "factory");
    }
    #observedPromise(call) {
        const handler = argumentAt(call, 0);
        return (call.arguments.length === 1 &&
            !!handler &&
            this.#isObserver(handler) &&
            TypeFacts.methodOwner(this.#context, call) === "Promise");
    }
    #observedCall(call) {
        const { callee } = call;
        if (callee.type !== "MemberExpression")
            return this.#isObserver(callee);
        const name = methodName(callee);
        if (!name)
            return false;
        if (name === "then")
            return this.#observedPromise(call);
        if (!_a.#observations.has(name) &&
            !_a.#transformations.has(name))
            return false;
        const input = this.#input(callee.object, call);
        if (!isResult(input))
            return false;
        return _a.#observations.has(name) || input === "observed";
    }
    #input(receiver, call) {
        const origin = this.of(receiver);
        if (origin !== "factory")
            return origin;
        const first = argumentAt(call, 0);
        return first ? this.of(first) : null;
    }
}
_a = ResultOrigin;
