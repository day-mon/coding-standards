import nameCallResult from "./rules/name-call-result.js";
import namedOptions from "./rules/named-options.js";
const plugin = {
    meta: { name: "day-mon" },
    rules: {
        "name-call-result": nameCallResult,
        "named-options": namedOptions,
        "no-catch": {
            create(context) {
                return {
                    CatchClause(node) {
                        context.report({
                            node,
                            message: "Handle expected failures at the boundary with a Result or a promise rejection handler.",
                        });
                    },
                };
            },
        },
        "no-iife": {
            create(context) {
                return {
                    CallExpression({ callee }) {
                        if (callee.type !== "FunctionExpression" &&
                            callee.type !== "ArrowFunctionExpression")
                            return;
                        context.report({
                            node: callee,
                            message: "Use a named function instead of invoking this function expression immediately.",
                        });
                    },
                };
            },
        },
    },
};
export default plugin;
