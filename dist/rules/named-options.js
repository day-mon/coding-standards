import { extname } from "node:path";
import { z } from "zod";
const OPTIONS = z.strictObject({
    externalMethods: z.array(z.string()).optional(),
});
const JS_EXTENSIONS = new Set([".js", ".jsx", ".cjs", ".mjs"]);
function isOptionalParameter(param) {
    const value = param.type === "TSParameterProperty" ? param.parameter : param;
    return value.type === "AssignmentPattern" || value.optional === true;
}
function hasComplexFields(type) {
    if (type?.type === "TSTypeReference")
        return type.typeArguments?.params.some(hasComplexFields) ?? false;
    if (type?.type !== "TSTypeLiteral")
        return false;
    const fields = type.members.filter((member) => member.type === "TSPropertySignature");
    return fields.length > 2 || fields.some((field) => field.optional);
}
function patternType(pattern) {
    let type = pattern.typeAnnotation?.typeAnnotation;
    while (type?.type === "TSParenthesizedType")
        type = type.typeAnnotation;
    return type;
}
function inlineShapeNeedsNamedType(pattern, hasDefault) {
    const type = patternType(pattern);
    if (hasComplexFields(type))
        return true;
    if (type?.type === "TSTypeReference")
        return false;
    if (hasDefault)
        return true;
    const fields = pattern.properties.filter((item) => item.type === "Property");
    return (fields.length > 2 ||
        fields.some((field) => field.value.type === "AssignmentPattern"));
}
function hasExtraTupleInputs(params) {
    const rest = params.at(-1);
    if (rest?.type !== "RestElement")
        return false;
    const tuple = rest.typeAnnotation?.typeAnnotation;
    if (tuple?.type !== "TSTupleType")
        return false;
    if (params.length - 1 + tuple.elementTypes.length > 2)
        return true;
    return tuple.elementTypes.some((element) => element.type === "TSOptionalType" ||
        (element.type === "TSNamedTupleMember" && element.optional));
}
function violationFor(params) {
    const positional = params.filter((param) => param.type !== "Identifier" || param.name !== "this");
    if (hasExtraTupleInputs(positional))
        return "namedOptions";
    if (positional.length === 1)
        return singleInput(positional[0]);
    if (positional.length > 2 || positional.some(isOptionalParameter))
        return "namedOptions";
    return null;
}
function singleInput(param) {
    const pattern = param.type === "AssignmentPattern" ? param.left : param;
    if (pattern.type === "Identifier" &&
        hasComplexFields(pattern.typeAnnotation?.typeAnnotation))
        return "namedOptions";
    if (pattern.type === "ObjectPattern") {
        return inlineShapeNeedsNamedType(pattern, param.type === "AssignmentPattern")
            ? "namedType"
            : null;
    }
    return isOptionalParameter(param) ? "namedOptions" : null;
}
function isCallbackParameter(node) {
    const annotation = node.parent;
    if (annotation.type !== "TSTypeAnnotation")
        return false;
    const parameter = annotation.parent;
    if (parameter.type !== "Identifier")
        return false;
    const owner = parameter.parent;
    return (owner.type === "FunctionDeclaration" ||
        owner.type === "FunctionExpression" ||
        owner.type === "ArrowFunctionExpression");
}
function ownsClass(owner) {
    if (owner.type !== "ClassDeclaration" && owner.type !== "ClassExpression")
        return false;
    return (!owner.superClass && !owner.implements?.length && !owner.decorators.length);
}
function ownsMethod(method) {
    if (method.override || method.decorators.length || method.computed)
        return false;
    if (method.parent.type !== "ClassBody")
        return false;
    return ownsClass(method.parent.parent);
}
function ownsObjectMethod(property) {
    if (property.computed || property.parent.type !== "ObjectExpression")
        return false;
    const holder = property.parent.parent;
    if (holder.type === "ExportDefaultDeclaration")
        return true;
    if (holder.type !== "VariableDeclarator")
        return false;
    return !holder.id.typeAnnotation;
}
function ownsFieldProperty(property) {
    if (property.computed || property.decorators.length)
        return false;
    if (property.parent.type !== "ClassBody")
        return false;
    return ownsClass(property.parent.parent);
}
function ownsExpressionFunction(fn) {
    const { parent } = fn;
    if (parent.type === "VariableDeclarator")
        return !parent.id.typeAnnotation;
    if (parent.type === "MethodDefinition")
        return ownsMethod(parent);
    if (parent.type === "Property")
        return ownsObjectMethod(parent);
    if (parent.type === "PropertyDefinition")
        return ownsFieldProperty(parent);
    return parent.type === "ExportDefaultDeclaration";
}
function ownsCallable(fn) {
    if (!fn.body || fn.params.some((param) => param.decorators?.length))
        return false;
    if (fn.type === "FunctionDeclaration")
        return true;
    return ownsExpressionFunction(fn);
}
function isExternalMethodSignature(method, externalMethods) {
    const { parent, key } = method;
    if (parent.type !== "TSInterfaceBody" || method.computed)
        return false;
    const owner = parent.parent;
    if (owner.type !== "TSInterfaceDeclaration")
        return false;
    if (key.type === "Identifier")
        return externalMethods.has(`${owner.id.name}.${key.name}`);
    return (key.type === "Literal" &&
        externalMethods.has(`${owner.id.name}.${key.value}`));
}
const namedOptions = {
    meta: {
        type: "suggestion",
        docs: {
            description: "Require one named destructured options object for optional or more than two inputs, including interface methods, function types and inline destructured shapes. Use `{ externalMethods: ['Parser.parse'] }` to exempt exact `Interface.method` names for consumer overrides of external contracts.",
        },
        messages: {
            namedOptions: "Use one options object for optional inputs or 3+ parameters. Example: function load({ id, limit }: LoadOptions) { return fetchRows(id, limit); }",
            jsOptions: "Use one options object for optional inputs or 3+ parameters. Example: function load({ id, limit = 10 }) { return fetchRows(id, limit); }",
            namedType: "Name the options type. Example: interface LoadOptions { limit?: number } function load({ limit = 10 }: LoadOptions) { return fetchRows(limit); }",
        },
        schema: [z.toJSONSchema(OPTIONS, { target: "draft-7" })],
    },
    create(context) {
        const options = OPTIONS.optional().parse(context.options[0]);
        const externalMethods = new Set(options?.externalMethods);
        const isJavaScript = JS_EXTENSIONS.has(extname(context.physicalFilename));
        function check(params) {
            const messageId = violationFor(params);
            if (!messageId || (isJavaScript && messageId === "namedType"))
                return;
            context.report({
                node: params[0],
                messageId: isJavaScript ? "jsOptions" : messageId,
            });
        }
        function checkCallable(fn) {
            if (ownsCallable(fn))
                check(fn.params);
        }
        function checkTypedSignature(node) {
            if (node.type === "TSFunctionType" && isCallbackParameter(node))
                return;
            if (node.type === "TSMethodSignature" &&
                isExternalMethodSignature(node, externalMethods))
                return;
            check(node.params);
        }
        return {
            FunctionDeclaration: checkCallable,
            FunctionExpression: checkCallable,
            ArrowFunctionExpression: checkCallable,
            TSMethodSignature: checkTypedSignature,
            TSCallSignatureDeclaration: checkTypedSignature,
            TSConstructSignatureDeclaration: checkTypedSignature,
            TSFunctionType: checkTypedSignature,
            TSConstructorType: checkTypedSignature,
        };
    },
};
export default namedOptions;
