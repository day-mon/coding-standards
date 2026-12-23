export function methodName(member) {
    const { property, computed } = member;
    if (!computed && property.type === "Identifier")
        return property.name;
    if (property.type === "Literal" && typeof property.value === "string")
        return property.value;
    return null;
}
export function isTransparentWrapper(node) {
    return (node.type === "ChainExpression" ||
        node.type === "ParenthesizedExpression" ||
        node.type === "TSAsExpression" ||
        node.type === "TSSatisfiesExpression" ||
        node.type === "TSTypeAssertion" ||
        node.type === "TSNonNullExpression" ||
        node.type === "TSInstantiationExpression");
}
export function unwrap(expression) {
    let current = expression;
    while (isTransparentWrapper(current))
        current = current.expression;
    return current;
}
export function definitionOf(context, id) {
    let scope = context.sourceCode.getScope(id);
    while (scope) {
        const reference = scope.references.find((ref) => ref.identifier === id);
        if (reference)
            return reference.resolved?.defs[0];
        scope = scope.upper;
    }
}
export function declarationOf(context, id) {
    const definition = definitionOf(context, id);
    return definition?.node;
}
export function constInitializer(declaration) {
    if (declaration?.type !== "VariableDeclarator")
        return null;
    const { parent, id, init } = declaration;
    if (parent.type !== "VariableDeclaration" || parent.kind !== "const")
        return null;
    return id.type === "Identifier" ? init : null;
}
export function resolveValue(context, expression) {
    let current = unwrap(expression);
    const seen = new Set();
    while (current.type === "Identifier" && !seen.has(current)) {
        seen.add(current);
        const initializer = constInitializer(declarationOf(context, current));
        if (!initializer)
            break;
        current = unwrap(initializer);
    }
    return current;
}
export function importedName(binding, source) {
    if (binding?.parent?.type !== "ImportDeclaration" ||
        binding.parent.source.value !== source)
        return null;
    if (binding.type === "ImportNamespaceSpecifier")
        return "*";
    if (binding.type !== "ImportSpecifier" ||
        binding.imported.type !== "Identifier")
        return null;
    return binding.imported.name;
}
