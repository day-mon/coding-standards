import nameCallResult from "./rules/name-call-result.js";
import namedOptions from "./rules/named-options.js";
import { noClassNameSelfReference, noInlineObjectAssertion, noPlaceholderArguments, } from "./rules/syntax.js";
import { noInterpolatedLogMessage, noManualErrorSerialization, noRegexOnSerializedJson, } from "./rules/logging.js";
const plugin = {
    meta: { name: "day-mon" },
    rules: {
        "name-call-result": nameCallResult,
        "named-options": namedOptions,
        "no-class-name-self-reference": noClassNameSelfReference,
        "no-inline-object-assertion": noInlineObjectAssertion,
        "no-placeholder-arguments": noPlaceholderArguments,
        "no-interpolated-log-message": noInterpolatedLogMessage,
        "no-manual-error-serialization": noManualErrorSerialization,
        "no-regex-on-serialized-json": noRegexOnSerializedJson,
        "no-catch": {
            create(context) {
                return {
                    CatchClause(node) {
                        context.report({
                            node,
                            message: "Handle the failure at the boundary. Example: const order = await loadOrder().catch(handleFailure);",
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
                            message: "Call a named function instead of an IIFE. Example: function total() { return price + tax; } const amount = total();",
                        });
                    },
                };
            },
        },
    },
};
export default plugin;
