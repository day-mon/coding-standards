import { argumentAt, constInitializer, declarationOf, destructuredField, importedName, methodName, resolveValue, unwrap as unwrapExpression, } from "./binding.js";
import { TypeFacts } from "./type-facts.js";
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
function isNamedLogger(node) {
    if (node.type === "Identifier")
        return LOG_RECEIVER_NAMES.has(node.name);
    if (node.type === "MemberExpression")
        return LOG_RECEIVER_NAMES.has(methodName(node) ?? "");
    return false;
}
function isLoggerReceiver(context, expression) {
    const node = unwrapExpression(expression);
    if (isNamedLogger(node) || isNamedLogger(resolveValue(context, node)))
        return true;
    const type = TypeFacts.at(context, expression);
    const info = type?.getProperty("info");
    return (info
        ?.getDeclarations()
        .some((declaration) => TypeFacts.isPackageEntry(declaration.getSourceFile(), "pino")) ?? false);
}
function isLogCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return false;
    const method = methodName(callee);
    return (method !== null &&
        LOG_METHODS.has(method) &&
        isLoggerReceiver(context, callee.object));
}
function logMessage(context, call) {
    if (!isLogCall(context, call))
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
function insideLogCall(context, node) {
    for (let current = node.parent; current; current = current.parent) {
        if (BOUNDARY_TYPES.has(current.type))
            return false;
        if (current.type === "CallExpression" && isLogCall(context, current))
            return true;
    }
    return false;
}
function isErrorArgument(context, call) {
    const argument = argumentAt(call, 0);
    return argument !== null && TypeFacts.isError(context, argument);
}
function utilImport(context, node) {
    if (node.type !== "Identifier")
        return null;
    const binding = declarationOf(context, node);
    return importedName(binding, "node:util") ?? importedName(binding, "util");
}
function isStringConverter(context, callee) {
    if (callee.type === "Identifier")
        return (globalName(context, callee) === "String" ||
            utilImport(context, callee) === "inspect");
    if (callee.type !== "MemberExpression" || methodName(callee) !== "inspect")
        return false;
    const source = utilImport(context, callee.object);
    return (source === "*" ||
        source === "default" ||
        globalName(context, callee.object) === "util");
}
function isManualStringifyCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type === "MemberExpression" && methodName(callee) === "toString")
        return TypeFacts.isError(context, callee.object);
    if (!isJsonStringify(context, call) && !isStringConverter(context, callee))
        return false;
    return isErrorArgument(context, call);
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
    const type = TypeFacts.at(context, expression);
    return !!type && TypeFacts.isBuiltIn(type, "RegExp");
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
    return (isSerializedJson(context, argument) &&
        TypeFacts.methodOwner(context, call) === "RegExp");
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
function expectedValue(context, receiver) {
    const node = unwrapExpression(receiver);
    if (node.type === "MemberExpression")
        return expectedValue(context, node.object);
    if (node.type !== "CallExpression")
        return null;
    const callee = resolveValue(context, node.callee);
    if (callee.type !== "Identifier")
        return null;
    const binding = declarationOf(context, callee);
    const name = importedName(binding, "vitest") ?? importedName(binding, "@jest/globals");
    if (name !== "expect" && globalName(context, callee) !== "expect")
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
    const actual = expectedValue(context, callee.object);
    return actual !== null && isSerializedJson(context, actual);
}
function isAssertReceiver(context, expression) {
    const receiver = resolveValue(context, expression);
    const node = receiver.type === "MemberExpression" && methodName(receiver) === "strict"
        ? resolveValue(context, receiver.object)
        : receiver;
    if (node.type !== "Identifier")
        return false;
    const binding = declarationOf(context, node);
    if (!binding)
        return node.name === "assert";
    return ["node:assert", "node:assert/strict", "assert", "assert/strict"].some((source) => {
        const name = importedName(binding, source);
        return name === "*" || name === "default" || name === "strict";
    });
}
function assertMatcherCall(context, call) {
    const callee = unwrapExpression(call.callee);
    if (callee.type !== "MemberExpression")
        return false;
    const name = methodName(callee);
    if (name !== "match" && name !== "doesNotMatch")
        return false;
    if (!isAssertReceiver(context, callee.object))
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
            context.report({ node, message: MANUAL_ERROR_MESSAGE });
        }
        function checkField(node, field) {
            if (field.name !== "message" && field.name !== "stack")
                return;
            if (insideLogCall(context, node) &&
                TypeFacts.isError(context, field.object))
                report(node);
        }
        return {
            VariableDeclarator(node) {
                const init = constInitializer(node);
                const alias = init?.type === "MemberExpression"
                    ? { name: methodName(init), object: init.object }
                    : null;
                if (!alias && node.id.type !== "ObjectPattern")
                    return;
                const bindings = context.sourceCode.getDeclaredVariables(node);
                const references = bindings.flatMap((binding) => binding.references);
                for (const { identifier } of references) {
                    const field = alias ?? destructuredField(context, identifier);
                    if (field)
                        checkField(identifier, field);
                }
            },
            MemberExpression(node) {
                checkField(node, { name: methodName(node), object: node.object });
            },
            TemplateLiteral(node) {
                if (!insideLogCall(context, node))
                    return;
                for (const expression of node.expressions) {
                    if (TypeFacts.isError(context, expression))
                        report(expression);
                }
            },
            BinaryExpression(node) {
                if (node.operator !== "+" || !insideLogCall(context, node))
                    return;
                if (TypeFacts.isError(context, node.left))
                    report(node.left);
                if (TypeFacts.isError(context, node.right))
                    report(node.right);
            },
            CallExpression(node) {
                if (insideLogCall(context, node) &&
                    isManualStringifyCall(context, node))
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
