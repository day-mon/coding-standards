import type { ESTree, Rule } from "@oxlint/plugins"
import { methodName, resolveValue } from "./binding.ts"
import { isResult, ResultOrigin } from "./result-origin.ts"

function errorOwner(
  node: ESTree.Node | undefined,
): ESTree.Expression | undefined {
  if (node?.type === "MemberExpression" && methodName(node) === "error") {
    return node.object
  }
}

export const noThrowResultError: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    return {
      ThrowStatement(node) {
        const owner = errorOwner(resolveValue(context, node.argument))
        if (!owner || !isResult(origin.of(owner))) return
        context.report({
          node,
          message:
            "Return the failure instead of throwing it. Example: if (result.isErr()) return result;",
        })
      },
    }
  },
}

function guardFor(
  statement: ESTree.ReturnStatement,
): ESTree.Expression | undefined {
  const parent = statement.parent
  const branch = parent.type === "BlockStatement" ? parent : statement
  if (branch.type === "BlockStatement" && branch.body.length !== 1) return
  const guard = branch.parent
  if (guard.type === "IfStatement" && guard.consequent === branch)
    return guard.test
}

function failedValue(
  test: ESTree.Expression,
  origin: ResultOrigin,
): ESTree.Node | undefined {
  if (test.type !== "CallExpression" || test.callee.type !== "MemberExpression")
    return
  const method = methodName(test.callee)
  const receiver = test.callee.object
  if (method === "isErr" && isResult(origin.of(receiver))) return receiver
  if (method === "isError" && origin.of(receiver) === "factory")
    return test.arguments[0]
}

function forwardedError(
  node: ESTree.Expression | null,
  origin: ResultOrigin,
): ESTree.Expression | undefined {
  if (
    node?.type !== "CallExpression" ||
    node.callee.type !== "MemberExpression"
  )
    return
  if (
    methodName(node.callee) !== "err" ||
    origin.of(node.callee.object) !== "factory"
  )
    return
  return errorOwner(node.arguments[0])
}

export const noResultErrorForwarding: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    return {
      ReturnStatement(node) {
        const owner = forwardedError(node.argument, origin)
        if (owner?.type !== "Identifier") return
        const guard = guardFor(node)
        if (!guard) return
        const value = failedValue(guard, origin)
        if (value?.type !== "Identifier" || value.name !== owner.name) return
        context.report({
          node,
          message: `Propagate the failure instead of rebuilding it. Example: if (${owner.name}.isErr()) return ${owner.name};`,
        })
      },
    }
  },
}

const CALLBACKS = new Set([
  "gen",
  "map",
  "mapError",
  "andThen",
  "andThenAsync",
  "tap",
  "tapAsync",
  "tapError",
  "tapErrorAsync",
  "tapBoth",
  "tapBothAsync",
  "match",
  "tryRecover",
  "tryRecoverAsync",
  "try",
  "tryPromise",
])

function catchesThrow(block: ESTree.Node): boolean {
  const { parent } = block
  return (
    parent?.type === "TryStatement" &&
    parent.block === block &&
    !!parent.handler
  )
}

function enclosingCallback(
  node: ESTree.Node,
): ESTree.CallExpression | undefined {
  let current = node.parent
  while (current && current.type !== "Program") {
    if (current.type === "FunctionDeclaration") return
    if (node.type === "ThrowStatement" && catchesThrow(current)) return
    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionExpression"
    )
      return callbackCall(current)
    current = current.parent
  }
}

function callbackCall(
  fn: ESTree.Function | ESTree.ArrowFunctionExpression,
): ESTree.CallExpression | undefined {
  const { parent } = fn
  if (parent.type === "CallExpression")
    return isTryBoundary(parent) ? undefined : parent
  if (parent.type !== "Property" || parent.parent.type !== "ObjectExpression")
    return
  const call = parent.parent.parent
  if (call.type !== "CallExpression") return
  if (!isTryBoundary(call) || isCatchHandler(parent.key)) return call
}

function isTryBoundary(call: ESTree.CallExpression): boolean {
  if (call.callee.type !== "MemberExpression") return false
  const method = methodName(call.callee)
  return method === "try" || method === "tryPromise"
}

function isCatchHandler(key: ESTree.Node): boolean {
  return (
    (key.type === "Identifier" && key.name === "catch") ||
    (key.type === "Literal" && key.value === "catch")
  )
}

export const noThrowInResultCallback: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    function check(node: ESTree.Node): void {
      const call = enclosingCallback(node)
      if (call?.callee.type !== "MemberExpression") return
      const method = methodName(call.callee)
      if (!method || !CALLBACKS.has(method)) return
      const receiver = origin.of(call.callee.object)
      if (receiver !== "factory" && !isResult(receiver)) return
      context.report({
        node,
        message:
          "Throwing in a Result callback causes a panic. Example: result.andThen(input => Result.try(() => UserSchema.parse(input)));",
      })
    }
    return {
      ThrowStatement: check,
      CallExpression(node) {
        const { callee } = node
        if (
          callee.type !== "MemberExpression" ||
          methodName(callee) !== "reject"
        )
          return
        const { object } = callee
        if (object.type !== "Identifier" || object.name !== "Promise") return
        if (context.sourceCode.isGlobalReference(object)) check(node)
      },
    }
  },
}
