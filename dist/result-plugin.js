import { methodName } from "./rules/binding.js";
import { isResult, ResultOrigin } from "./rules/result-origin.js";
import { noErrorMessageMatching, noErrorSubclass, taggedErrorPlacement, } from "./rules/errors.js";
import { noResultErrorForwarding, noThrowInResultCallback, noThrowResultError, } from "./rules/result-failures.js";
const noUnwrap = {
    create(context) {
        const origin = new ResultOrigin(context);
        return {
            CallExpression({ callee }) {
                if (callee.type !== "MemberExpression" ||
                    methodName(callee) !== "unwrap")
                    return;
                const receiver = origin.of(callee.object);
                if (receiver !== "factory" && !isResult(receiver))
                    return;
                context.report({
                    node: callee.property,
                    message: "Handle both outcomes instead of unwrapping. Example: return result.match({ ok: showOrder, err: showError });",
                });
            },
        };
    },
};
const noSilentFallback = {
    create(context) {
        const origin = new ResultOrigin(context);
        return {
            CallExpression(call) {
                const { callee } = call;
                if (callee.type !== "MemberExpression" ||
                    methodName(callee) !== "unwrapOr")
                    return;
                const receiver = origin.of(callee.object);
                const isStatic = receiver === "factory" && call.arguments.length === 2;
                if (!isStatic && receiver !== "result")
                    return;
                if (isStatic && origin.of(call.arguments[0]) === "observed")
                    return;
                context.report({
                    node: callee.property,
                    message: "Report the failure before using a fallback. Example: return result.tapError(report).unwrapOr(0);",
                });
            },
        };
    },
};
const noTruthyResult = {
    create(context) {
        const origin = new ResultOrigin(context);
        function check(node) {
            if (!isResult(origin.of(node)))
                return;
            context.report({
                node,
                message: "A Result is always truthy. Example: if (result.isOk()) return result.value;",
            });
        }
        return {
            IfStatement: (node) => check(node.test),
            ConditionalExpression: (node) => check(node.test),
            WhileStatement: (node) => check(node.test),
            DoWhileStatement: (node) => check(node.test),
            ForStatement(node) {
                if (node.test)
                    check(node.test);
            },
            UnaryExpression(node) {
                if (node.operator === "!")
                    check(node.argument);
            },
            CallExpression({ callee, arguments: args }) {
                if (callee.type !== "Identifier" || callee.name !== "Boolean")
                    return;
                const [value] = args;
                if (!value || value.type === "SpreadElement")
                    return;
                if (context.sourceCode.isGlobalReference(callee))
                    check(value);
            },
            LogicalExpression(node) {
                if (node.operator !== "??")
                    check(node.left);
            },
        };
    },
};
const resultPlugin = {
    meta: { name: "day-mon-result" },
    rules: {
        "no-unwrap": noUnwrap,
        "no-silent-fallback": noSilentFallback,
        "no-truthy-result": noTruthyResult,
        "no-error-message-matching": noErrorMessageMatching,
        "no-error-subclass": noErrorSubclass,
        "tagged-error-placement": taggedErrorPlacement,
        "no-throw-result-error": noThrowResultError,
        "no-result-error-forwarding": noResultErrorForwarding,
        "no-throw-in-result-callback": noThrowInResultCallback,
    },
};
export default resultPlugin;
