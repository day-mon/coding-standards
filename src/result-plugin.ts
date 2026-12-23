import type { ESTree, Plugin, Rule } from "@oxlint/plugins"
import { argumentAt, methodName } from "./rules/binding.ts"
import { isResult, ResultOrigin } from "./rules/result-origin.ts"
import { TypeFacts } from "./rules/type-facts.ts"
import {
  noErrorMessageMatching,
  noErrorSubclass,
  taggedErrorPlacement,
} from "./rules/errors.ts"
import {
  noResultErrorForwarding,
  noThrowInResultCallback,
  noThrowResultError,
} from "./rules/result-failures.ts"

const noUnwrap: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    return {
      CallExpression({ callee }) {
        if (
          callee.type !== "MemberExpression" ||
          methodName(callee) !== "unwrap"
        )
          return
        const receiver = origin.of(callee.object)
        if (receiver !== "factory" && !isResult(receiver)) return
        context.report({
          node: callee.property,
          message:
            "Handle both outcomes instead of unwrapping. Example: return result.match({ ok: showOrder, err: showError });",
        })
      },
    }
  },
}

const noSilentFallback: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    return {
      CallExpression(call) {
        const { callee } = call
        if (
          callee.type !== "MemberExpression" ||
          methodName(callee) !== "unwrapOr"
        )
          return
        const receiver = origin.of(callee.object)
        const isStatic = receiver === "factory" && call.arguments.length === 2
        if (!isStatic && receiver !== "result") return
        if (isStatic && origin.of(call.arguments[0]) === "observed") return
        context.report({
          node: callee.property,
          message:
            "Report the failure before using a fallback. Example: return result.tapError(report).unwrapOr(0);",
        })
      },
    }
  },
}

const noTruthyResult: Rule = {
  create(context) {
    const origin = new ResultOrigin(context)
    function check(node: ESTree.Expression): void {
      if (!isResult(origin.of(node))) return
      context.report({
        node,
        message:
          "A Result is always truthy. Example: if (result.isOk()) return result.value;",
      })
    }
    return {
      IfStatement: (node) => check(node.test),
      ConditionalExpression: (node) => check(node.test),
      WhileStatement: (node) => check(node.test),
      DoWhileStatement: (node) => check(node.test),
      ForStatement(node) {
        if (node.test) check(node.test)
      },
      UnaryExpression(node) {
        if (node.operator === "!") check(node.argument)
      },
      CallExpression(call) {
        const value = argumentAt(call, 0)
        if (!value || call.arguments.length !== 1) return
        if (TypeFacts.methodOwner(context, call) === "BooleanConstructor")
          check(value)
      },
      LogicalExpression(node) {
        if (node.operator !== "??") check(node.left)
      },
    }
  },
}

const resultPlugin: Plugin = {
  meta: { name: "day-mon-result" },
  rules: {
    "no-unwrap": noUnwrap,
    "no-silent-fallback": noSilentFallback,
    "no-truthy-result": noTruthyResult,
    "no-error-message-matching": noErrorMessageMatching,
    "no-error-subclass": noErrorSubclass,
    "tagged-error-placement": taggedErrorPlacement,
    "no-throw-result-error": noThrowResultError,
    "no-result-error-forwarding": noResultErrorForwarding,
    "no-throw-in-result-callback": noThrowInResultCallback,
  },
}

export default resultPlugin
