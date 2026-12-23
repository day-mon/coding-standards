import type { Context, ESTree } from "@oxlint/plugins"
import {
  constInitializer,
  declarationOf,
  importedName,
  isTransparentWrapper,
  methodName,
} from "./binding.ts"
import { ResultType } from "./result-type.ts"

type Origin =
  | "namespace"
  | "factory"
  | "observer"
  | "result"
  | "observed"
  | null

export function isResult(origin: Origin): origin is "result" | "observed" {
  return origin === "result" || origin === "observed"
}

export class ResultOrigin {
  static readonly #typedExpressions = new Set<ESTree.Node["type"]>([
    "Identifier",
    "MemberExpression",
    "CallExpression",
    "AwaitExpression",
    "ConditionalExpression",
    "LogicalExpression",
    "TSAsExpression",
    "TSNonNullExpression",
    "TSTypeAssertion",
  ])
  static readonly #factories = new Set([
    "ok",
    "err",
    "try",
    "tryPromise",
    "gen",
    "all",
    "allAsync",
    "flatten",
  ])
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
  static readonly #fallible = new Set([
    "andThen",
    "andThenAsync",
    "tryRecover",
    "tryRecoverAsync",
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
    const origin = this.#resolve(node) ?? this.#inferred(node)
    ResultOrigin.#origins.set(node, origin)
    return origin
  }

  #inferred(node: ESTree.Node): Origin {
    if (!ResultOrigin.#typedExpressions.has(node.type)) return null
    return ResultType.matches(this.#context, node) ? "result" : null
  }

  #resolve(node: ESTree.Node): Origin {
    if (node.type === "Identifier") return this.#binding(node)
    if (node.type === "CallExpression") return this.#call(node)
    if (node.type === "AwaitExpression") return this.of(node.argument)
    if (node.type === "ConditionalExpression") return this.#conditional(node)
    if (node.type === "MemberExpression" && methodName(node) === "Result") {
      return this.of(node.object) === "namespace" ? "factory" : null
    }
    return this.#wrapped(node)
  }

  #conditional(node: ESTree.ConditionalExpression): Origin {
    const left = this.of(node.consequent)
    const right = this.of(node.alternate)
    return left === right ? left : null
  }

  #wrapped(node: ESTree.Node): Origin {
    return isTransparentWrapper(node) ? this.of(node.expression) : null
  }

  #binding(id: ESTree.Node): Origin {
    const declaration = declarationOf(this.#context, id)
    if (!declaration) return null
    if (declaration.type !== "VariableDeclarator")
      return this.#import(declaration)
    const init = constInitializer(declaration)
    return init ? this.of(init) : null
  }

  #import(node: ESTree.Node): Origin {
    const name = importedName(node, "better-result")
    if (name === "*") return "namespace"
    return name === "Result" ? "factory" : null
  }

  #call(call: ESTree.CallExpression): Origin {
    const { callee } = call
    if (callee.type !== "MemberExpression")
      return this.of(callee) === "observer" ? "observed" : null
    const name = methodName(callee)
    if (!name) return null
    const [first] = call.arguments
    if (
      name === "then" &&
      call.arguments.length === 1 &&
      this.of(first) === "observer"
    )
      return "observed"
    const receiver = this.of(callee.object)
    if (receiver !== "factory") return ResultOrigin.#transform(name, receiver)
    return this.#staticCall(name, call)
  }

  #staticCall(name: string, call: ESTree.CallExpression): Origin {
    if (ResultOrigin.#factories.has(name)) return "result"
    if (call.arguments.length >= 2)
      return ResultOrigin.#transform(name, this.of(call.arguments[0]))
    return ResultOrigin.#observations.has(name) ? "observer" : null
  }

  static #transform(name: string, receiver: Origin): Origin {
    if (!isResult(receiver)) return null
    if (this.#observations.has(name)) return "observed"
    if (this.#fallible.has(name)) return "result"
    if (this.#transformations.has(name)) return receiver
    return null
  }
}
