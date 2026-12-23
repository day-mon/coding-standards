import { constInitializer, declarationOf, importedName, methodName, unwrap, } from "./binding.js";
import { isResult, ResultOrigin } from "./result-origin.js";
import { ResultType } from "./result-type.js";
const BUILT_IN_ERRORS = new Set([
    "Error",
    "EvalError",
    "RangeError",
    "ReferenceError",
    "SyntaxError",
    "TypeError",
    "URIError",
    "AggregateError",
]);
const MATCHING_METHODS = new Set([
    "includes",
    "startsWith",
    "endsWith",
    "indexOf",
    "lastIndexOf",
    "match",
    "matchAll",
    "search",
]);
const COMPARISON_OPERATORS = new Set([
    "==",
    "!=",
    "===",
    "!==",
    "<",
    "<=",
    ">",
    ">=",
]);
const ERROR_SUFFIX = "Error";
const ERROR_FILE_SUFFIX = ".error.ts";
function isBuiltInErrorConstructor(context, expression) {
    const node = unwrap(expression);
    if (node.type === "Identifier")
        return (BUILT_IN_ERRORS.has(node.name) &&
            context.sourceCode.isGlobalReference(node));
    if (node.type !== "MemberExpression")
        return false;
    const property = methodName(node);
    if (!property || !BUILT_IN_ERRORS.has(property))
        return false;
    const object = unwrap(node.object);
    return (object.type === "Identifier" &&
        object.name === "globalThis" &&
        context.sourceCode.isGlobalReference(object));
}
function isBetterResultTaggedError(context, expression) {
    const node = unwrap(expression);
    if (node.type === "Identifier")
        return (importedName(declarationOf(context, node), "better-result") ===
            "TaggedError");
    if (node.type !== "MemberExpression" || methodName(node) !== "TaggedError")
        return false;
    const object = unwrap(node.object);
    return (object.type === "Identifier" &&
        importedName(declarationOf(context, object), "better-result") === "*");
}
function isTaggedErrorClass(context, node) {
    if (!node.superClass)
        return false;
    const heritage = unwrap(node.superClass);
    if (heritage.type !== "CallExpression")
        return false;
    if (isBetterResultTaggedError(context, heritage.callee))
        return true;
    if (heritage.arguments.length > 0 ||
        heritage.callee.type !== "CallExpression")
        return false;
    return isBetterResultTaggedError(context, heritage.callee.callee);
}
function kebabCase(name) {
    return name
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
        .replace(/([a-z\d])([A-Z])/g, "$1-$2")
        .toLowerCase();
}
function expectedErrorFile(className) {
    const base = className.length > ERROR_SUFFIX.length && className.endsWith(ERROR_SUFFIX)
        ? className.slice(0, -ERROR_SUFFIX.length)
        : className;
    return `${kebabCase(base)}${ERROR_FILE_SUFFIX}`;
}
function derivedMessageSource(node) {
    if (node.type !== "CallExpression" || node.callee.type !== "MemberExpression")
        return null;
    const method = methodName(node.callee);
    if (!method || MATCHING_METHODS.has(method))
        return null;
    if (method === "test" || method === "exec")
        return null;
    return node.callee.object;
}
function firstArgument(args) {
    const [first] = args;
    if (!first || first.type === "SpreadElement")
        return null;
    return first;
}
export const noErrorMessageMatching = {
    create(context) {
        const origin = new ResultOrigin(context);
        const reported = new Set();
        function report(node) {
            if (reported.has(node))
                return;
            reported.add(node);
            context.report({
                node,
                message: "Branch on the error type, not its message. Example: if (MissingError.is(err)) return null;",
            });
        }
        function isError(expression) {
            const node = unwrap(expression);
            const binding = node.type === "Identifier" ? declarationOf(context, node) : null;
            if (binding?.type === "CatchClause")
                return true;
            if (node.type === "MemberExpression" &&
                methodName(node) === "error" &&
                isResult(origin.of(node.object)))
                return true;
            return ResultType.hasErrorMessage(context, expression);
        }
        function isErrorMessage(expression) {
            const seen = new Set();
            let node = expression;
            while (!seen.has(node)) {
                seen.add(node);
                node = unwrap(node);
                if (node.type === "MemberExpression" && methodName(node) === "message")
                    return isError(node.object);
                if (node.type === "MemberExpression") {
                    node = node.object;
                    continue;
                }
                if (node.type === "Identifier") {
                    node = constInitializer(declarationOf(context, node)) ?? node;
                    continue;
                }
                const source = derivedMessageSource(node);
                if (!source)
                    return false;
                node = source;
            }
            return false;
        }
        function isMatchingCall(expression) {
            const node = unwrap(expression);
            if (node.type !== "CallExpression" ||
                node.callee.type !== "MemberExpression")
                return false;
            const method = methodName(node.callee);
            if (!method)
                return false;
            if (method === "test" || method === "exec") {
                const argument = firstArgument(node.arguments);
                if (!argument)
                    return false;
                return isErrorMessage(argument);
            }
            return MATCHING_METHODS.has(method) && isErrorMessage(node.callee.object);
        }
        function checkBoolean(expression) {
            const node = unwrap(expression);
            if (node.type === "LogicalExpression" && node.operator !== "??") {
                checkBoolean(node.left);
                checkBoolean(node.right);
                return;
            }
            if (node.type === "UnaryExpression" && node.operator === "!") {
                checkBoolean(node.argument);
                return;
            }
            if (isErrorMessage(node))
                report(node);
        }
        return {
            BinaryExpression(node) {
                if (COMPARISON_OPERATORS.has(node.operator) &&
                    (isErrorMessage(node.left) || isErrorMessage(node.right)))
                    report(node);
            },
            SwitchStatement(node) {
                if (isErrorMessage(node.discriminant))
                    report(node.discriminant);
            },
            CallExpression(node) {
                if (isMatchingCall(node))
                    report(node);
            },
            IfStatement: (node) => checkBoolean(node.test),
            ConditionalExpression: (node) => checkBoolean(node.test),
            WhileStatement: (node) => checkBoolean(node.test),
            DoWhileStatement: (node) => checkBoolean(node.test),
            ForStatement(node) {
                if (node.test)
                    checkBoolean(node.test);
            },
            UnaryExpression(node) {
                if (node.operator === "!")
                    checkBoolean(node.argument);
            },
        };
    },
};
export const noErrorSubclass = {
    create(context) {
        function check(node) {
            if (!node.superClass ||
                !isBuiltInErrorConstructor(context, node.superClass))
                return;
            context.report({
                node: node.superClass,
                message: 'Define a tagged error instead of extending Error. Example: class ReadError extends TaggedError("ReadError") {}',
            });
        }
        return {
            ClassDeclaration: check,
            ClassExpression: check,
        };
    },
};
export const taggedErrorPlacement = {
    create(context) {
        const classes = [];
        function collect(node) {
            if (isTaggedErrorClass(context, node))
                classes.push(node);
        }
        function reportViolations() {
            const segments = context.filename.replaceAll("\\", "/").split("/");
            const file = segments.at(-1) ?? "";
            const inErrorsFolder = segments.slice(0, -1).includes("errors");
            classes.forEach((node, index) => {
                const name = node.id?.name;
                const valid = index === 0 &&
                    inErrorsFolder &&
                    name !== undefined &&
                    file === expectedErrorFile(name);
                if (valid)
                    return;
                const example = name
                    ? `put ${name} in errors/${expectedErrorFile(name)}`
                    : "put OrderMissingError in errors/order-missing.error.ts";
                context.report({
                    node: node.id ?? node,
                    message: `Keep one tagged error per file. Example: ${example}.`,
                });
            });
        }
        return {
            ClassDeclaration: collect,
            ClassExpression: collect,
            "Program:exit": reportViolations,
        };
    },
};
