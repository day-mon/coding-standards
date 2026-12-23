import type { Context, ESTree } from "@oxlint/plugins"

export function declarationOf(
  context: Context,
  id: ESTree.Node,
): ESTree.Node | undefined {
  const scope = context.sourceCode.getScope(id)
  const reference = scope.references.find((ref) => ref.identifier === id)
  return reference?.resolved?.defs[0]?.node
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
  if (
    binding.type !== "ImportSpecifier" ||
    binding.imported.type !== "Identifier"
  )
    return null
  return binding.imported.name
}
