import type { Context, ESTree, Rule } from "@oxlint/plugins"
import { declarationOf, importedName } from "./binding.ts"

interface ParentLink {
  current: ESTree.Node
  parent: ESTree.Node | null
}

function isTransparentWrapper(node: ESTree.Node) {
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

function unwrapCallResult(expression: ESTree.Expression): ESTree.Expression {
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

function isCallResult(expression: ESTree.Expression): boolean {
  const unwrapped = unwrapCallResult(expression)
  return (
    unwrapped.type === "CallExpression" ||
    unwrapped.type === "NewExpression" ||
    unwrapped.type === "TaggedTemplateExpression"
  )
}

function climbTransparentParents(node: ESTree.Node): ParentLink {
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

function isDeleteOperand(parent: ESTree.Node, child: ESTree.Node): boolean {
  return (
    parent.type === "UnaryExpression" &&
    parent.operator === "delete" &&
    parent.argument === child
  )
}

function isInvocation(parent: ESTree.Node, child: ESTree.Node): boolean {
  return (
    (parent.type === "CallExpression" && parent.callee === child) ||
    (parent.type === "TaggedTemplateExpression" && parent.tag === child)
  )
}

function writeOnlyBoundary(
  parent: ESTree.Node,
  child: ESTree.Node,
): boolean | null {
  if (parent.type === "AssignmentExpression") {
    return parent.operator === "=" && parent.left === child
  }
  if (parent.type === "ForInStatement" || parent.type === "ForOfStatement") {
    return parent.left === child
  }
  return null
}

function targetPatternChild(parent: ESTree.Node): ESTree.Node | null {
  if (parent.type === "Property") return parent.value
  if (parent.type === "AssignmentPattern") return parent.left
  if (parent.type === "RestElement") return parent.argument
  return null
}

function climbTargetPattern(
  parent: ESTree.Node,
  child: ESTree.Node,
): ESTree.Node | null {
  if (parent.type === "ArrayPattern" || parent.type === "ObjectPattern") {
    return parent
  }
  return targetPatternChild(parent) === child ? parent : null
}

function isWriteOnlyTarget(member: ESTree.MemberExpression): boolean {
  let current: ESTree.Node = member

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

function isAllowedMemberUse(member: ESTree.MemberExpression): boolean {
  const { current, parent } = climbTransparentParents(member)
  if (!parent) return false

  return (
    isDeleteOperand(parent, current) ||
    isInvocation(parent, current) ||
    isWriteOnlyTarget(member)
  )
}

function leadsToMatcher(node: ESTree.MemberExpression): boolean {
  if (node.computed || node.property.type !== "Identifier") return false
  if (!["not", "resolves", "rejects"].includes(node.property.name)) return false
  const next = node.parent
  if (next.type !== "MemberExpression" || next.object !== node) return false
  if (next.parent.type === "CallExpression" && next.parent.callee === next)
    return true
  return leadsToMatcher(next)
}

function isVitestChain(
  context: Context,
  node: ESTree.MemberExpression,
): boolean {
  const { object } = node
  if (object.type !== "CallExpression" || object.callee.type !== "Identifier")
    return false
  if (!leadsToMatcher(node)) return false
  const binding = declarationOf(context, object.callee)
  return importedName(binding, "vitest") === "expect"
}

const nameCallResult: Rule = {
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
