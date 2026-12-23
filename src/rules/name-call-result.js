import { declarationOf, importedName } from "./binding.js"

/** @import { Context, ESTree, Rule } from "@oxlint/plugins" */

/**
 * @typedef {ESTree.ChainExpression
 *   | ESTree.ParenthesizedExpression
 *   | ESTree.TSAsExpression
 *   | ESTree.TSSatisfiesExpression
 *   | ESTree.TSTypeAssertion
 *   | ESTree.TSNonNullExpression
 *   | ESTree.TSInstantiationExpression} TransparentWrapper
 */

/**
 * @param {ESTree.Node} node
 * @returns {node is TransparentWrapper}
 */
function isTransparentWrapper(node) {
  switch (node.type) {
    case "ChainExpression":
    case "ParenthesizedExpression":
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSTypeAssertion":
    case "TSNonNullExpression":
    case "TSInstantiationExpression":
      return true
    default:
      return false
  }
}

/**
 * @param {ESTree.Expression} expression
 * @returns {ESTree.Expression}
 */
function unwrapCallResult(expression) {
  let current = expression

  while (true) {
    if (current.type === "AwaitExpression") {
      current = current.argument
      continue
    }
    if (isTransparentWrapper(current)) {
      current = current.expression
      continue
    }
    return current
  }
}

/**
 * @param {ESTree.Expression} expression
 * @returns {boolean}
 */
function isCallResult(expression) {
  const unwrapped = unwrapCallResult(expression)
  return (
    unwrapped.type === "CallExpression" ||
    unwrapped.type === "NewExpression" ||
    unwrapped.type === "TaggedTemplateExpression"
  )
}

/**
 * @param {ESTree.Node} node
 * @returns {{ current: ESTree.Node, parent: ESTree.Node | null }}
 */
function climbTransparentParents(node) {
  let current = node

  while (true) {
    const parent = current.parent

    if (
      !parent ||
      !isTransparentWrapper(parent) ||
      parent.expression !== current
    ) {
      return { current, parent: parent ?? null }
    }

    current = parent
  }
}

/**
 * @param {ESTree.Node} parent
 * @param {ESTree.Node} child
 * @returns {boolean}
 */
function isDeleteOperand(parent, child) {
  return (
    parent.type === "UnaryExpression" &&
    parent.operator === "delete" &&
    parent.argument === child
  )
}

/**
 * @param {ESTree.Node} parent
 * @param {ESTree.Node} child
 * @returns {boolean}
 */
function isInvocation(parent, child) {
  return (
    (parent.type === "CallExpression" && parent.callee === child) ||
    (parent.type === "TaggedTemplateExpression" && parent.tag === child)
  )
}

/**
 * @param {ESTree.Node} parent
 * @param {ESTree.Node} child
 * @returns {boolean | null}
 */
function writeOnlyBoundary(parent, child) {
  if (parent.type === "AssignmentExpression") {
    return parent.operator === "=" && parent.left === child
  }
  if (parent.type === "ForInStatement" || parent.type === "ForOfStatement") {
    return parent.left === child
  }
  return null
}

/**
 * @param {ESTree.Node} parent
 * @returns {ESTree.Node | null}
 */
function targetPatternChild(parent) {
  if (parent.type === "Property") return parent.value
  if (parent.type === "AssignmentPattern") return parent.left
  if (parent.type === "RestElement") return parent.argument
  return null
}

/**
 * @param {ESTree.Node} parent
 * @param {ESTree.Node} child
 * @returns {ESTree.Node | null}
 */
function climbTargetPattern(parent, child) {
  if (parent.type === "ArrayPattern" || parent.type === "ObjectPattern") {
    return parent
  }
  return targetPatternChild(parent) === child ? parent : null
}

/**
 * @param {ESTree.MemberExpression} member
 * @returns {boolean}
 */
function isWriteOnlyTarget(member) {
  /** @type {ESTree.Node} */
  let current = member

  while (true) {
    const link = climbTransparentParents(current)
    current = link.current

    const { parent } = link
    if (!parent) return false

    const boundary = writeOnlyBoundary(parent, current)
    if (boundary !== null) return boundary

    const pattern = climbTargetPattern(parent, current)
    if (!pattern) return false

    current = pattern
  }
}

/**
 * @param {ESTree.MemberExpression} member
 * @returns {boolean}
 */
function isAllowedMemberUse(member) {
  const { current, parent } = climbTransparentParents(member)
  if (!parent) return false

  return (
    isDeleteOperand(parent, current) ||
    isInvocation(parent, current) ||
    isWriteOnlyTarget(member)
  )
}

/** @param {ESTree.MemberExpression} node */
function leadsToMatcher(node) {
  if (node.computed || node.property.type !== "Identifier") return false
  if (!["not", "resolves", "rejects"].includes(node.property.name)) return false
  const next = node.parent
  if (next.type !== "MemberExpression" || next.object !== node) return false
  if (next.parent.type === "CallExpression" && next.parent.callee === next)
    return true
  return leadsToMatcher(next)
}

/** @param {Context} context @param {ESTree.MemberExpression} node */
function isVitestChain(context, node) {
  const { object } = node
  if (object.type !== "CallExpression" || object.callee.type !== "Identifier")
    return false
  if (!leadsToMatcher(node)) return false
  const binding = declarationOf(context, object.callee)
  return importedName(binding, "vitest") === "expect"
}

/** @type {Rule} */
const nameCallResult = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require naming a call or constructor result before reading a property or index from it.",
    },
    messages: {
      nameCallResult:
        "Name this call or constructor result before reading a property or index from it.",
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        if (!isCallResult(node.object)) return
        if (isAllowedMemberUse(node) || isVitestChain(context, node)) return

        context.report({ node, messageId: "nameCallResult" })
      },
    }
  },
}

export default nameCallResult
