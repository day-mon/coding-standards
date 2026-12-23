import type { Context, Definition, ESTree, Scope } from "@oxlint/plugins"

function staticName(property: ESTree.Node, computed: boolean): string | null {
  if (!computed && property.type === "Identifier") return property.name
  if (property.type === "Literal" && typeof property.value === "string")
    return property.value
  return null
}

export function methodName(member: ESTree.MemberExpression): string | null {
  return staticName(member.property, member.computed)
}

export function argumentAt(
  call: ESTree.CallExpression,
  index: number,
): ESTree.Expression | null {
  const argument = call.arguments[index]
  if (!argument || argument.type === "SpreadElement") return null
  return argument
}

export function isTransparentWrapper(node: ESTree.Node) {
  return (
    node.type === "ChainExpression" ||
    node.type === "ParenthesizedExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSTypeAssertion" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSInstantiationExpression"
  )
}

export function unwrap(expression: ESTree.Expression): ESTree.Expression {
  let current = expression
  while (isTransparentWrapper(current)) current = current.expression
  return current
}

export function definitionOf(
  context: Context,
  id: ESTree.Node,
): Definition | undefined {
  let scope: Scope | null = context.sourceCode.getScope(id)
  while (scope) {
    const reference = scope.references.find((ref) => ref.identifier === id)
    if (reference) return reference.resolved?.defs[0]
    scope = scope.upper
  }
}

export function declarationOf(
  context: Context,
  id: ESTree.Node,
): ESTree.Node | undefined {
  const definition = definitionOf(context, id)
  return definition?.node
}

function constDeclaration(
  declaration: ESTree.Node | undefined,
): ESTree.VariableDeclarator | null {
  if (declaration?.type !== "VariableDeclarator") return null
  const { parent } = declaration
  if (parent.type !== "VariableDeclaration" || parent.kind !== "const")
    return null
  return declaration
}

export function constInitializer(
  declaration: ESTree.Node | undefined,
): ESTree.Expression | null {
  const variable = constDeclaration(declaration)
  return variable?.id.type === "Identifier" ? variable.init : null
}

function bindingKey(
  pattern: ESTree.ObjectPattern,
  definition: Definition,
): string | null {
  for (const field of pattern.properties) {
    if (field.type !== "Property" || field.value !== definition.name) continue
    return staticName(field.key, field.computed)
  }
  return null
}

export function destructuredField(
  context: Context,
  reference: ESTree.Node,
): { name: string; object: ESTree.Expression } | null {
  const definition = definitionOf(context, reference)
  if (!definition) return null
  const declaration = constDeclaration(definition.node)
  if (!declaration?.init || declaration.id.type !== "ObjectPattern") return null
  const name = bindingKey(declaration.id, definition)
  return name === null ? null : { name, object: declaration.init }
}

export function resolveValue(
  context: Context,
  expression: ESTree.Expression,
): ESTree.Expression {
  let current = unwrap(expression)
  const seen = new Set<ESTree.Node>()
  while (current.type === "Identifier" && !seen.has(current)) {
    seen.add(current)
    const initializer = constInitializer(declarationOf(context, current))
    if (!initializer) break
    current = unwrap(initializer)
  }
  return current
}

export function importedName(
  binding: ESTree.Node | undefined,
  source: string,
): string | null {
  if (
    binding?.parent?.type !== "ImportDeclaration" ||
    binding.parent.source.value !== source
  )
    return null
  if (binding.type === "ImportNamespaceSpecifier") return "*"
  if (binding.type === "ImportDefaultSpecifier") return "default"
  if (binding.type !== "ImportSpecifier") return null
  return staticName(binding.imported, false)
}
