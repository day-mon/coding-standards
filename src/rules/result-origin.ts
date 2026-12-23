import type { Context, ESTree } from "@oxlint/plugins"
import {
  argumentAt,
  constInitializer,
  declarationOf,
  isTransparentWrapper,
  methodName,
  resolveValue,
} from "./binding.ts"
import { ResultType } from "./result-type.ts"
import { TypeFacts } from "./type-facts.ts"

type Origin = "factory" | "result" | "observed" | null

export function isResult(origin: Origin): origin is "result" | "observed" {
  return origin === "result" || origin === "observed"
}

export class ResultOrigin {
  static readonly #observations = new Set([
    "tapError",
    "tapErrorAsync",
    "tapBoth",
    "tapBothAsync",
  ])
  static readonly #transformations = new Set([
    "map",
    "mapError",
    "tap",
    "tapAsync",
  ])

  static readonly #origins = new WeakMap<ESTree.Node, Origin>()
  readonly #context: Context

  constructor(context: Context) {
    this.#context = context
  }

  of(node: ESTree.Node): Origin {
    const cached = ResultOrigin.#origins.get(node)
    if (cached !== undefined) return cached
    // Mark the node before following const aliases, which can form cycles.
    ResultOrigin.#origins.set(node, null)
    const origin = this.#resolve(node)
    ResultOrigin.#origins.set(node, origin)
    return origin
  }

  #resolve(node: ESTree.Node): Origin {
    const type = TypeFacts.at(this.#context, node)
    if (!type) return null
    if (ResultType.matches(type))
      return this.#observed(node) ? "observed" : "result"
    return ResultType.isFactory(type) ? "factory" : null
  }

  #observed(node: ESTree.Node): boolean {
    if (node.type === "ConditionalExpression")
      return (
        this.of(node.consequent) === "observed" &&
        this.of(node.alternate) === "observed"
      )
    if (isTransparentWrapper(node))
      return this.of(node.expression) === "observed"
    if (node.type === "CallExpression") return this.#observedCall(node)
    if (node.type === "Identifier") {
      const init = constInitializer(declarationOf(this.#context, node))
      return !!init && this.of(init) === "observed"
    }
    if (node.type !== "AwaitExpression") return false
    return this.#observedAwait(node)
  }

  #observedAwait(node: ESTree.AwaitExpression): boolean {
    const awaited = resolveValue(this.#context, node.argument)
    return awaited.type === "CallExpression" && this.#observedCall(awaited)
  }

  #isObserver(expression: ESTree.Expression): boolean {
    const node = resolveValue(this.#context, expression)
    if (node.type !== "CallExpression" || node.arguments.length !== 1)
      return false
    const { callee } = node
    if (callee.type !== "MemberExpression") return false
    const method = methodName(callee)
    return (
      !!method &&
      ResultOrigin.#observations.has(method) &&
      this.of(callee.object) === "factory"
    )
  }

  #observedPromise(call: ESTree.CallExpression): boolean {
    const handler = argumentAt(call, 0)
    return (
      call.arguments.length === 1 &&
      !!handler &&
      this.#isObserver(handler) &&
      TypeFacts.methodOwner(this.#context, call) === "Promise"
    )
  }

  #observedCall(call: ESTree.CallExpression): boolean {
    const { callee } = call
    if (callee.type !== "MemberExpression") return this.#isObserver(callee)
    const name = methodName(callee)
    if (!name) return false
    if (name === "then") return this.#observedPromise(call)
    if (
      !ResultOrigin.#observations.has(name) &&
      !ResultOrigin.#transformations.has(name)
    )
      return false
    const input = this.#input(callee.object, call)
    if (!isResult(input)) return false
    return ResultOrigin.#observations.has(name) || input === "observed"
  }

  #input(receiver: ESTree.Expression, call: ESTree.CallExpression): Origin {
    const origin = this.of(receiver)
    if (origin !== "factory") return origin
    const first = argumentAt(call, 0)
    return first ? this.of(first) : null
  }
}
