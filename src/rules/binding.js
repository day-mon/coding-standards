/** @import { Context, ESTree } from "@oxlint/plugins" */

/** @param {Context} context @param {ESTree.Node} id */
export function declarationOf(context, id) {
  const scope = context.sourceCode.getScope(id)
  const reference = scope.references.find((ref) => ref.identifier === id)
  return reference?.resolved?.defs[0]?.node
}

/** @param {ESTree.Node | undefined} binding @param {string} source */
export function importedName(binding, source) {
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
