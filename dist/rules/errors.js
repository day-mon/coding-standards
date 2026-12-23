import { argumentAt, declarationOf, destructuredField, importedName, methodName, resolveValue, unwrap, } from "./binding.js";
import { ResultType } from "./result-type.js";
import { TypeFacts } from "./type-facts.js";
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
function usesTaggedError(context, expression) {
    const heritage = unwrap(expression);
    if (heritage.type !== "CallExpression")
        return false;
    if (isBetterResultTaggedError(context, heritage.callee))
        return true;
    if (heritage.arguments.length > 0 ||
        heritage.callee.type !== "CallExpression")
        return false;
    return isBetterResultTaggedError(context, heritage.callee.callee);
}
function errorBase(context, node) {
    if (!node.superClass)
        return null;
    if (usesTaggedError(context, node.superClass))
        return "tagged";
    const constructor = TypeFacts.at(context, node.superClass);
    const signatures = constructor?.getConstructSignatures();
    if (!signatures?.length)
        return null;
    const instances = signatures.map((signature) => signature.getReturnType());
    if (instances.every((instance) => ResultType.isTaggedError(instance)))
        return "tagged";
    return instances.every((instance) => TypeFacts.isBuiltIn(instance, "Error"))
        ? "plain"
        : null;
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
export const noErrorMessageMatching = {
    create(context) {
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
        function isErrorMessage(expression) {
            const seen = new Set();
            let node = resolveValue(context, expression);
            while (!seen.has(node)) {
                seen.add(node);
                if (node.type === "Identifier")
                    return isDestructuredMessage(node);
                if (node.type === "MemberExpression" && methodName(node) === "message")
                    return TypeFacts.isError(context, node.object);
                const source = node.type === "MemberExpression"
                    ? node.object
                    : derivedMessageSource(node);
                if (!source)
                    return false;
                node = resolveValue(context, source);
            }
            return false;
        }
        function isDestructuredMessage(node) {
            const field = destructuredField(context, node);
            return (field?.name === "message" && TypeFacts.isError(context, field.object));
        }
        function isRegexMatch(node) {
            const argument = argumentAt(node, 0);
            return (!!argument &&
                isErrorMessage(argument) &&
                TypeFacts.methodOwner(context, node) === "RegExp");
        }
        function isMatchingCall(node) {
            if (node.callee.type !== "MemberExpression")
                return false;
            const method = methodName(node.callee);
            if (!method)
                return false;
            if (method === "test" || method === "exec")
                return isRegexMatch(node);
            return (MATCHING_METHODS.has(method) &&
                isErrorMessage(node.callee.object) &&
                TypeFacts.methodOwner(context, node) === "String");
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
            if (!node.superClass || errorBase(context, node) !== "plain")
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
            if (errorBase(context, node) === "tagged")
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
