import { declarationOf, definitionOf, importedName, methodName, resolveValue, unwrap as unwrapExpression, } from "./binding.js";
const LOG_METHODS = new Set([
    "trace",
    "debug",
    "info",
    "warn",
    "error",
    "fatal",
    "log",
]);
const LOG_RECEIVER_NAMES = new Set(["log", "logger"]);
const ERROR_NAMES = new Set(["err", "error", "exception", "cause"]);
const BOUNDARY_TYPES = new Set([
    "FunctionDeclaration",
    "FunctionExpression",
    "ArrowFunctionExpression",
]);
const REGEX_OBJECT_METHODS = new Set(["test", "exec"]);
const STRING_REGEX_METHODS = new Set(["match", "matchAll", "search"]);
const INTERPOLATED_MESSAGE = 'Keep the message stable. Example: logger.info({ userId }, "user loaded");';
const MANUAL_ERROR_MESSAGE = 'Let the logger serialize the error. Example: logger.error({ err }, "read failed");';
const SERIALIZED_JSON_MESSAGE = 'Check the field before serializing. Example: expect(order.status).toBe("paid");';
function globalName(context, expression) {
    const node = unwrapExpression(expression);
    if (node.type !== "Identifier" || declarationOf(context, node) !== undefined)
        return null;
    return node.name;
}
function argumentAt(call, index) {
    const argument = call.arguments[index];
    if (!argument || argument.type === "SpreadElement")
        return null;
    return argument;
}
function isLoggerReceiver(expression) {
    const node = unwrapExpression(expression);
    if (node.type === "Identifier")
        return LOG_RECEIVER_NAMES.has(node.name);
    if (node.type !== "MemberExpression")
        return false;
    const name = methodName(node);
    return name !== null && LOG_RECEIVER_NAMES.has(name);
}
function logCallee(call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return null;
    const method = methodName(callee);
    if (method === null ||
        !LOG_METHODS.has(method) ||
        !isLoggerReceiver(callee.object))
        return null;
    return callee;
}
function logMessage(context, call) {
    if (!logCallee(call))
        return null;
    const first = argumentAt(call, 0);
    if (!first)
        return null;
    const node = resolveValue(context, first);
    return node.type === "ObjectExpression" ? argumentAt(call, 1) : first;
}
function isStaticMessage(expression) {
    const node = unwrapExpression(expression);
    if (node.type === "Literal")
        return typeof node.value === "string";
    if (node.type === "TemplateLiteral")
        return node.expressions.length === 0;
    if (node.type !== "BinaryExpression" || node.operator !== "+")
        return false;
    return isStaticMessage(node.left) && isStaticMessage(node.right);
}
function isDynamicMessage(expression) {
    const node = unwrapExpression(expression);
    if (node.type === "TemplateLiteral")
        return node.expressions.length > 0;
    if (node.type === "BinaryExpression" && node.operator === "+")
        return !isStaticMessage(node);
    return false;
}
function isErrorName(name) {
    return ERROR_NAMES.has(name) || name.endsWith("Error") || name.endsWith("Err");
}
function isErrorConstructor(callee) {
    const node = unwrapExpression(callee);
    if (node.type === "Identifier")
        return isErrorName(node.name);
    if (node.type !== "MemberExpression")
        return false;
    const name = methodName(node);
    return name !== null && isErrorName(name);
}
function declarationErrorInit(declaration) {
    if (declaration?.type !== "VariableDeclarator" || !declaration.init)
        return null;
    const init = unwrapExpression(declaration.init);
    if (init.type === "ObjectExpression")
        return false;
    if (init.type === "NewExpression")
        return isErrorConstructor(init.callee);
    if (init.type === "Identifier")
        return isErrorName(init.name);
    return null;
}
function declaredErrorType(definition) {
    const type = definition?.name.typeAnnotation?.typeAnnotation;
    if (type?.type === "TSTypeLiteral")
        return false;
    if (type?.type === "TSTypeReference" && type.typeName.type === "Identifier")
        return isErrorName(type.typeName.name);
    return null;
}
function isErrorIdentifier(context, identifier) {
    const definition = definitionOf(context, identifier);
    if (definition?.type === "CatchClause")
        return true;
    return (declaredErrorType(definition) ??
        declarationErrorInit(definition?.node) ??
        isErrorName(identifier.name));
}
function isErrorExpression(context, expression) {
    const node = unwrapExpression(expression);
    if (node.type === "Identifier")
        return isErrorIdentifier(context, node);
    if (node.type === "NewExpression")
        return isErrorConstructor(node.callee);
    if (node.type !== "MemberExpression")
        return false;
    const name = methodName(node);
    return name !== null && isErrorName(name);
}
function insideLogCall(node) {
    for (let current = node.parent; current; current = current.parent) {
        if (BOUNDARY_TYPES.has(current.type))
            return false;
        if (current.type === "CallExpression" && logCallee(current))
            return true;
    }
    return false;
}
function isErrorArgument(context, call) {
    const argument = argumentAt(call, 0);
    return argument !== null && isErrorExpression(context, argument);
}
function isStringCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "Identifier")
        return false;
    if (globalName(context, callee) === "String")
        return isErrorArgument(context, call);
    const binding = declarationOf(context, callee);
    return (importedName(binding, "node:util") === "inspect" &&
        isErrorArgument(context, call));
}
function isManualStringifyCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type === "Identifier")
        return isStringCall(context, call);
    if (callee.type !== "MemberExpression")
        return false;
    const name = methodName(callee);
    if (name === "toString")
        return isErrorExpression(context, callee.object);
    if (name === "inspect")
        return isErrorArgument(context, call);
    if (name !== "stringify")
        return false;
    return (globalName(context, callee.object) === "JSON" &&
        isErrorArgument(context, call));
}
function isJsonStringify(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression" || methodName(callee) !== "stringify")
        return false;
    return globalName(context, callee.object) === "JSON";
}
function isRegexExpression(context, expression) {
    const current = resolveValue(context, expression);
    if (current.type === "Literal")
        return "regex" in current;
    if (current.type !== "NewExpression" && current.type !== "CallExpression")
        return false;
    return globalName(context, current.callee) === "RegExp";
}
function isSerializedJson(context, expression) {
    const current = resolveValue(context, expression);
    return current.type === "CallExpression" && isJsonStringify(context, current);
}
function regexObjectCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return false;
    const name = methodName(callee);
    const argument = argumentAt(call, 0);
    if (name === null || !REGEX_OBJECT_METHODS.has(name) || argument === null)
        return false;
    return (isRegexExpression(context, callee.object) &&
        isSerializedJson(context, argument));
}
function stringRegexCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return false;
    const name = methodName(callee);
    const argument = argumentAt(call, 0);
    if (name === null || !STRING_REGEX_METHODS.has(name) || argument === null)
        return false;
    return (isSerializedJson(context, callee.object) &&
        isRegexExpression(context, argument));
}
function expectedValue(receiver) {
    const node = unwrapExpression(receiver);
    if (node.type === "MemberExpression")
        return expectedValue(node.object);
    if (node.type !== "CallExpression")
        return null;
    const callee = unwrapExpression(node.callee);
    if (callee.type !== "Identifier" || callee.name !== "expect")
        return null;
    return argumentAt(node, 0);
}
function toMatchCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression" || methodName(callee) !== "toMatch")
        return false;
    const pattern = argumentAt(call, 0);
    if (pattern === null || !isRegexExpression(context, pattern))
        return false;
    const actual = expectedValue(callee.object);
    return actual !== null && isSerializedJson(context, actual);
}
function isAssertReceiver(expression) {
    const node = unwrapExpression(expression);
    if (node.type === "Identifier")
        return node.name === "assert";
    if (node.type !== "MemberExpression" || methodName(node) !== "strict")
        return false;
    const object = unwrapExpression(node.object);
    return object.type === "Identifier" && object.name === "assert";
}
function assertMatcherCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return false;
    const name = methodName(callee);
    if (name !== "match" && name !== "doesNotMatch")
        return false;
    if (!isAssertReceiver(callee.object))
        return false;
    const actual = argumentAt(call, 0);
    const pattern = argumentAt(call, 1);
    if (!actual || !pattern)
        return false;
    return (isSerializedJson(context, actual) && isRegexExpression(context, pattern));
}
function regexJsonCall(context, call) {
    return (regexObjectCall(context, call) ||
        stringRegexCall(context, call) ||
        toMatchCall(context, call) ||
        assertMatcherCall(context, call));
}
export const noInterpolatedLogMessage = {
    create(context) {
        return {
            CallExpression(call) {
                const message = logMessage(context, call);
                if (!message || !isDynamicMessage(message))
                    return;
                context.report({ node: message, message: INTERPOLATED_MESSAGE });
            },
        };
    },
};
export const noManualErrorSerialization = {
    create(context) {
        function report(node) {
            if (insideLogCall(node))
                context.report({ node, message: MANUAL_ERROR_MESSAGE });
        }
        return {
            MemberExpression(node) {
                const name = methodName(node);
                if ((name === "message" || name === "stack") &&
                    isErrorExpression(context, node.object))
                    report(node);
            },
            TemplateLiteral(node) {
                for (const expression of node.expressions) {
                    if (isErrorExpression(context, expression))
                        report(expression);
                }
            },
            BinaryExpression(node) {
                if (node.operator !== "+")
                    return;
                if (isErrorExpression(context, node.left))
                    report(node.left);
                if (isErrorExpression(context, node.right))
                    report(node.right);
            },
            CallExpression(node) {
                if (isManualStringifyCall(context, node))
                    report(node);
            },
        };
    },
};
export const noRegexOnSerializedJson = {
    create(context) {
        return {
            CallExpression(call) {
                if (!regexJsonCall(context, call))
                    return;
                context.report({ node: call, message: SERIALIZED_JSON_MESSAGE });
            },
        };
    },
};
