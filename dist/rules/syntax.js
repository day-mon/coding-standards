import { declarationOf, importedName, isTransparentWrapper, methodName, unwrap, } from "./binding.js";
import { TypeFacts } from "./type-facts.js";
function assertionFor(type) {
    let current = type;
    while (current.parent?.type.startsWith("TS")) {
        const parent = current.parent;
        if (parent.type === "TSAsExpression" || parent.type === "TSTypeAssertion")
            return parent.typeAnnotation === current ? parent : null;
        current = parent;
    }
    return null;
}
export const noInlineObjectAssertion = {
    create(context) {
        const reported = new WeakSet();
        function check(type) {
            const assertion = assertionFor(type);
            if (!assertion || reported.has(assertion))
                return;
            reported.add(assertion);
            context.report({
                node: assertion,
                message: "Validate the input instead of asserting an inline object type. Example: const user = UserSchema.parse(input);",
            });
        }
        return { TSTypeLiteral: check, TSMappedType: check };
    },
};
function changesThis(node) {
    if (node.type === "FunctionDeclaration")
        return true;
    if (node.type === "FunctionExpression")
        return node.parent.type !== "MethodDefinition";
    return node.type === "ClassDeclaration" || node.type === "ClassExpression";
}
function isStaticValue(parent, child) {
    if (parent.type === "StaticBlock")
        return true;
    if (parent.type !== "MethodDefinition" &&
        parent.type !== "PropertyDefinition" &&
        parent.type !== "AccessorProperty")
        return false;
    return parent.static && parent.value === child;
}
function usesClassThis(node, owner) {
    let current = node;
    while (current.parent) {
        const parent = current.parent;
        if (parent.parent === owner.body)
            return isStaticValue(parent, current);
        if (changesThis(parent))
            return false;
        if (parent.type.startsWith("TS") && !isTransparentWrapper(parent))
            return false;
        current = parent;
    }
    return false;
}
export const noClassNameSelfReference = {
    create(context) {
        function check(owner) {
            const bindings = context.sourceCode.getDeclaredVariables(owner);
            const references = bindings.flatMap((binding) => binding.references);
            for (const { identifier } of references) {
                if (!usesClassThis(identifier, owner))
                    continue;
                context.report({
                    node: identifier,
                    message: "Refer to the class through this in static members. Example: static create() { return new this(); }",
                });
            }
        }
        return { ClassDeclaration: check, ClassExpression: check };
    },
};
const THIS_METHODS = new Set(["call", "apply", "bind"]);
const FUNCTION_TYPES = new Set([
    "Function",
    "CallableFunction",
    "NewableFunction",
]);
const LOCALE_APIS = new Set([
    "Collator",
    "DateTimeFormat",
    "DisplayNames",
    "DurationFormat",
    "ListFormat",
    "NumberFormat",
    "PluralRules",
    "RelativeTimeFormat",
    "Segmenter",
]);
const OPTIONAL_MIDDLE = new Set([
    "JSON.stringify",
    "Array.from",
    "Array.fromAsync",
    "Reflect.apply",
    "setTimeout",
    "setInterval",
]);
export const noPlaceholderArguments = {
    create(context) {
        function globalName(node) {
            if (node.type !== "Identifier" || declarationOf(context, node))
                return null;
            return node.name;
        }
        function placeholder(argument) {
            if (argument.type === "SpreadElement")
                return null;
            const value = unwrap(argument);
            if (value.type === "ObjectExpression" && !value.properties.length)
                return "emptyObject";
            return globalName(value) === "undefined" ? "undefined" : null;
        }
        function permitsFirst(call, kind) {
            const callee = unwrap(call.callee);
            if (callee.type !== "MemberExpression")
                return (call.type === "NewExpression" &&
                    kind === "emptyObject" &&
                    globalName(callee) === "Proxy");
            const method = methodName(callee);
            if (method && THIS_METHODS.has(method))
                return (call.type === "CallExpression" &&
                    acceptsThisArgument(call, callee.object));
            return permitsMember(callee, kind);
        }
        function acceptsThisArgument(call, receiver) {
            const type = TypeFacts.at(context, receiver);
            if (!type || type.isAny() || type.isUnknown())
                return true;
            const owner = TypeFacts.methodOwner(context, call);
            return owner !== null && FUNCTION_TYPES.has(owner);
        }
        function permitsMember(callee, kind) {
            const method = methodName(callee);
            if (!method)
                return false;
            if (kind === "undefined")
                return globalName(callee.object) === "Intl" && LOCALE_APIS.has(method);
            return kind === "emptyObject" && isTarget(callee);
        }
        function isTarget(callee) {
            const owner = globalName(callee.object);
            if (owner === "Object" || owner === "Reflect")
                return true;
            return owner === "JSON" && methodName(callee) === "stringify";
        }
        function isReactFactory(callee) {
            if (callee.type === "Identifier")
                return (importedName(declarationOf(context, callee), "react") ===
                    "createElement");
            if (callee.type !== "MemberExpression" ||
                methodName(callee) !== "createElement")
                return false;
            if (callee.object.type !== "Identifier")
                return false;
            const binding = declarationOf(context, callee.object);
            if (!binding)
                return callee.object.name === "React";
            const name = importedName(binding, "react");
            return name === "*" || name === "default";
        }
        function permitsSecond(call) {
            const callee = unwrap(call.callee);
            if (isReactFactory(callee))
                return true;
            if (callee.type === "Identifier")
                return OPTIONAL_MIDDLE.has(globalName(callee) ?? "");
            if (callee.type !== "MemberExpression")
                return false;
            const name = methodName(callee);
            return OPTIONAL_MIDDLE.has(`${globalName(callee.object)}.${name}`);
        }
        function check(call) {
            for (let index = 0; index < call.arguments.length - 1; index++) {
                const argument = call.arguments[index];
                const kind = placeholder(argument);
                if (!kind)
                    continue;
                if (index === 0 && permitsFirst(call, kind))
                    continue;
                if (index === 1 && kind === "undefined" && permitsSecond(call))
                    continue;
                context.report({
                    node: argument,
                    message: "Pass named options instead of skipping a positional argument. Example: loadOrders({ limit: 10 });",
                });
            }
        }
        return { CallExpression: check, NewExpression: check };
    },
};
