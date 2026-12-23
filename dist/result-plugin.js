import { isResult, methodName, ResultOrigin } from "./rules/result-origin.js";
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
                    message: "Handle the error with match or propagate the Result instead of unwrapping it.",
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
                    message: "Use tapError to report the failure before returning a fallback, or handle both cases with match.",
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
                message: "A Result object is always truthy. Test isOk() or isErr() instead.",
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
    },
};
export default resultPlugin;
