function ownsMethod(method) {
    if (method.override || method.decorators.length || method.computed)
        return false;
    if (method.parent.type !== "ClassBody")
        return false;
    return ownsClass(method.parent.parent);
}
function ownsClass(owner) {
    if (owner.type !== "ClassDeclaration" && owner.type !== "ClassExpression")
        return false;
    return (!owner.superClass && !owner.implements?.length && !owner.decorators.length);
}
function ownsSignature(fn) {
    const { parent } = fn;
    if (!fn.body || fn.params.some((param) => param.decorators?.length))
        return false;
    if (fn.type === "FunctionDeclaration")
        return true;
    if (parent.type === "MethodDefinition")
        return ownsMethod(parent);
    return parent.type === "VariableDeclarator" && !parent.id.typeAnnotation;
}
function isOptional(param) {
    const value = param.type === "TSParameterProperty" ? param.parameter : param;
    return value.type === "AssignmentPattern" || value.optional === true;
}
function needsOptions(params) {
    const positional = params.filter((param) => param.type !== "Identifier" || param.name !== "this");
    if (positional.length > 2)
        return true;
    const [first] = positional;
    if (positional.length === 1 &&
        first.type === "AssignmentPattern" &&
        first.left.type === "ObjectPattern")
        return false;
    return positional.some(isOptional);
}
const namedOptions = {
    create(context) {
        function check(fn) {
            if (!needsOptions(fn.params) || !ownsSignature(fn))
                return;
            context.report({
                node: fn.params[0],
                message: "Use one destructured options object for optional inputs or more than two arguments. Name its type in TypeScript.",
            });
        }
        return {
            FunctionDeclaration: check,
            FunctionExpression: check,
            ArrowFunctionExpression: check,
        };
    },
};
export default namedOptions;
