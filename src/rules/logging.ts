import type { Context, ESTree, Rule } from "@oxlint/plugins"
import {
  argumentAt,
  constInitializer,
  declarationOf,
  destructuredField,
  importedName,
  methodName,
  resolveValue,
  unwrap as unwrapExpression,
} from "./binding.ts"
import { TypeFacts } from "./type-facts.ts"

const LOG_METHODS = new Set([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "log",
])
const LOG_RECEIVER_NAMES = new Set(["log", "logger"])
const BOUNDARY_TYPES = new Set<ESTree.Node["type"]>([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
])
const REGEX_OBJECT_METHODS = new Set(["test", "exec"])
const STRING_REGEX_METHODS = new Set(["match", "matchAll", "search"])
const INTERPOLATED_MESSAGE =
  'Keep the message stable. Example: logger.info({ userId }, "user loaded");'
const MANUAL_ERROR_MESSAGE =
  'Let the logger serialize the error. Example: logger.error({ err }, "read failed");'
const SERIALIZED_JSON_MESSAGE =
  'Check the field before serializing. Example: expect(order.status).toBe("paid");'

function globalName(
  context: Context,
  expression: ESTree.Expression,
): string | null {
  const node = unwrapExpression(expression)
  if (node.type !== "Identifier" || declarationOf(context, node) !== undefined)
    return null
  return node.name
}

function isNamedLogger(node: ESTree.Expression): boolean {
  if (node.type === "Identifier") return LOG_RECEIVER_NAMES.has(node.name)
  if (node.type === "MemberExpression")
    return LOG_RECEIVER_NAMES.has(methodName(node) ?? "")
  return false
}

function isLoggerReceiver(
  context: Context,
  expression: ESTree.Expression,
): boolean {
  const node = unwrapExpression(expression)
  if (isNamedLogger(node) || isNamedLogger(resolveValue(context, node)))
    return true
  const type = TypeFacts.at(context, expression)
  const info = type?.getProperty("info")
  return (
    info
      ?.getDeclarations()
      .some((declaration) =>
        TypeFacts.isPackageEntry(declaration.getSourceFile(), "pino"),
      ) ?? false
  )
}

function isLogCall(context: Context, call: ESTree.CallExpression): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression") return false
  const method = methodName(callee)
  return (
    method !== null &&
    LOG_METHODS.has(method) &&
    isLoggerReceiver(context, callee.object)
  )
}

function logMessage(
  context: Context,
  call: ESTree.CallExpression,
): ESTree.Expression | null {
  if (!isLogCall(context, call)) return null
  const first = argumentAt(call, 0)
  if (!first) return null
  const node = resolveValue(context, first)
  return node.type === "ObjectExpression" ? argumentAt(call, 1) : first
}

function isStaticMessage(expression: ESTree.Expression): boolean {
  const node = unwrapExpression(expression)
  if (node.type === "Literal") return typeof node.value === "string"
  if (node.type === "TemplateLiteral") return node.expressions.length === 0
  if (node.type !== "BinaryExpression" || node.operator !== "+") return false
  return isStaticMessage(node.left) && isStaticMessage(node.right)
}

function isDynamicMessage(expression: ESTree.Expression): boolean {
  const node = unwrapExpression(expression)
  if (node.type === "TemplateLiteral") return node.expressions.length > 0
  if (node.type === "BinaryExpression" && node.operator === "+")
    return !isStaticMessage(node)
  return false
}

function insideLogCall(context: Context, node: ESTree.Node): boolean {
  for (
    let current: ESTree.Node | null = node.parent;
    current;
    current = current.parent
  ) {
    if (BOUNDARY_TYPES.has(current.type)) return false
    if (current.type === "CallExpression" && isLogCall(context, current))
      return true
  }
  return false
}

function isErrorArgument(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const argument = argumentAt(call, 0)
  return argument !== null && TypeFacts.isError(context, argument)
}

function utilImport(context: Context, node: ESTree.Expression): string | null {
  if (node.type !== "Identifier") return null
  const binding = declarationOf(context, node)
  return importedName(binding, "node:util") ?? importedName(binding, "util")
}

function isStringConverter(
  context: Context,
  callee: ESTree.Expression,
): boolean {
  if (callee.type === "Identifier")
    return (
      globalName(context, callee) === "String" ||
      utilImport(context, callee) === "inspect"
    )
  if (callee.type !== "MemberExpression" || methodName(callee) !== "inspect")
    return false
  const source = utilImport(context, callee.object)
  return (
    source === "*" ||
    source === "default" ||
    globalName(context, callee.object) === "util"
  )
}

function isManualStringifyCall(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type === "MemberExpression" && methodName(callee) === "toString")
    return TypeFacts.isError(context, callee.object)
  if (!isJsonStringify(context, call) && !isStringConverter(context, callee))
    return false
  return isErrorArgument(context, call)
}

function isJsonStringify(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression" || methodName(callee) !== "stringify")
    return false
  return globalName(context, callee.object) === "JSON"
}

function isRegexExpression(
  context: Context,
  expression: ESTree.Expression,
): boolean {
  const current = resolveValue(context, expression)
  if (current.type === "Literal") return "regex" in current
  const type = TypeFacts.at(context, expression)
  return !!type && TypeFacts.isBuiltIn(type, "RegExp")
}

function isSerializedJson(
  context: Context,
  expression: ESTree.Expression,
): boolean {
  const current = resolveValue(context, expression)
  return current.type === "CallExpression" && isJsonStringify(context, current)
}

function regexObjectCall(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression") return false
  const name = methodName(callee)
  const argument = argumentAt(call, 0)
  if (name === null || !REGEX_OBJECT_METHODS.has(name) || argument === null)
    return false
  return (
    isSerializedJson(context, argument) &&
    TypeFacts.methodOwner(context, call) === "RegExp"
  )
}

function stringRegexCall(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression") return false
  const name = methodName(callee)
  const argument = argumentAt(call, 0)
  if (name === null || !STRING_REGEX_METHODS.has(name) || argument === null)
    return false
  return (
    isSerializedJson(context, callee.object) &&
    isRegexExpression(context, argument)
  )
}

function expectedValue(
  context: Context,
  receiver: ESTree.Expression,
): ESTree.Expression | null {
  const node = unwrapExpression(receiver)
  if (node.type === "MemberExpression")
    return expectedValue(context, node.object)
  if (node.type !== "CallExpression") return null
  const callee = resolveValue(context, node.callee)
  if (callee.type !== "Identifier") return null
  const binding = declarationOf(context, callee)
  const name =
    importedName(binding, "vitest") ?? importedName(binding, "@jest/globals")
  if (name !== "expect" && globalName(context, callee) !== "expect") return null
  return argumentAt(node, 0)
}

function toMatchCall(context: Context, call: ESTree.CallExpression): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression" || methodName(callee) !== "toMatch")
    return false
  const pattern = argumentAt(call, 0)
  if (pattern === null || !isRegexExpression(context, pattern)) return false
  const actual = expectedValue(context, callee.object)
  return actual !== null && isSerializedJson(context, actual)
}

function isAssertReceiver(
  context: Context,
  expression: ESTree.Expression,
): boolean {
  const receiver = resolveValue(context, expression)
  const node =
    receiver.type === "MemberExpression" && methodName(receiver) === "strict"
      ? resolveValue(context, receiver.object)
      : receiver
  if (node.type !== "Identifier") return false
  const binding = declarationOf(context, node)
  if (!binding) return node.name === "assert"
  return ["node:assert", "node:assert/strict", "assert", "assert/strict"].some(
    (source) => {
      const name = importedName(binding, source)
      return name === "*" || name === "default" || name === "strict"
    },
  )
}

function assertMatcherCall(
  context: Context,
  call: ESTree.CallExpression,
): boolean {
  const callee = unwrapExpression(call.callee)
  if (callee.type !== "MemberExpression") return false
  const name = methodName(callee)
  if (name !== "match" && name !== "doesNotMatch") return false
  if (!isAssertReceiver(context, callee.object)) return false
  const actual = argumentAt(call, 0)
  const pattern = argumentAt(call, 1)
  if (!actual || !pattern) return false
  return (
    isSerializedJson(context, actual) && isRegexExpression(context, pattern)
  )
}

function regexJsonCall(context: Context, call: ESTree.CallExpression): boolean {
  return (
    regexObjectCall(context, call) ||
    stringRegexCall(context, call) ||
    toMatchCall(context, call) ||
    assertMatcherCall(context, call)
  )
}

export const noInterpolatedLogMessage: Rule = {
  create(context) {
    return {
      CallExpression(call) {
        const message = logMessage(context, call)
        if (!message || !isDynamicMessage(message)) return
        context.report({ node: message, message: INTERPOLATED_MESSAGE })
      },
    }
  },
}

export const noManualErrorSerialization: Rule = {
  create(context) {
    function report(node: ESTree.Node): void {
      context.report({ node, message: MANUAL_ERROR_MESSAGE })
    }

    function checkField(
      node: ESTree.Node,
      field: { name: string | null; object: ESTree.Expression },
    ): void {
      if (field.name !== "message" && field.name !== "stack") return
      if (
        insideLogCall(context, node) &&
        TypeFacts.isError(context, field.object)
      )
        report(node)
    }

    return {
      VariableDeclarator(node) {
        const init = constInitializer(node)
        const alias =
          init?.type === "MemberExpression"
            ? { name: methodName(init), object: init.object }
            : null
        if (!alias && node.id.type !== "ObjectPattern") return
        const bindings = context.sourceCode.getDeclaredVariables(node)
        const references = bindings.flatMap((binding) => binding.references)
        for (const { identifier } of references) {
          const field = alias ?? destructuredField(context, identifier)
          if (field) checkField(identifier, field)
        }
      },
      MemberExpression(node) {
        checkField(node, { name: methodName(node), object: node.object })
      },
      TemplateLiteral(node) {
        if (!insideLogCall(context, node)) return
        for (const expression of node.expressions) {
          if (TypeFacts.isError(context, expression)) report(expression)
        }
      },
      BinaryExpression(node) {
        if (node.operator !== "+" || !insideLogCall(context, node)) return
        if (TypeFacts.isError(context, node.left)) report(node.left)
        if (TypeFacts.isError(context, node.right)) report(node.right)
      },
      CallExpression(node) {
        if (
          insideLogCall(context, node) &&
          isManualStringifyCall(context, node)
        )
          report(node)
      },
    }
  },
}

export const noRegexOnSerializedJson: Rule = {
  create(context) {
    return {
      CallExpression(call) {
        if (!regexJsonCall(context, call)) return
        context.report({ node: call, message: SERIALIZED_JSON_MESSAGE })
      },
    }
  },
}
