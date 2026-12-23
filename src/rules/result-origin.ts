import type { Context, ESTree } from "@oxlint/plugins"
import { declarationOf, importedName } from "./binding.ts"

type Origin = "namespace" | "factory" | "result" | "observed" | null

export function methodName(member: ESTree.MemberExpression): string | null {
  const { property, computed } = member
  if (!computed && property.type === "Identifier") return property.name
  if (property.type === "Literal" && typeof property.value === "string")
    return property.value
  return null
}

export function isResult(origin: Origin): origin is "result" | "observed" {
  return origin === "result" || origin === "observed"
}

export class ResultOrigin {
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

  readonly #origins = new WeakMap<ESTree.Node, Origin>()
  readonly #context: Context

  constructor(context: Context) {
    this.#context = context
  }

  of(node: ESTree.Node): Origin {
    const cached = this.#origins.get(node)
    if (cached !== undefined) return cached
    // Mark the node before following const aliases, which can form cycles.
    this.#origins.set(node, null)
    const origin = this.#resolve(node)
    this.#origins.set(node, origin)
    return origin
  }

  #resolve(node: ESTree.Node): Origin {
    if (node.type === "Identifier") return this.#binding(node)
    if (node.type === "CallExpression") return this.#call(node)
    if (node.type === "AwaitExpression") return this.of(node.argument)
    if (node.type === "MemberExpression" && methodName(node) === "Result") {
      return this.of(node.object) === "namespace" ? "factory" : null
    }
    return this.#wrapped(node)
  }

  #wrapped(node: ESTree.Node): Origin {
    if (
      node.type === "ChainExpression" ||
      node.type === "TSAsExpression" ||
      node.type === "TSNonNullExpression" ||
      node.type === "TSSatisfiesExpression" ||
      node.type === "TSTypeAssertion"
    ) {
      return this.of(node.expression)
    }
    return null
  }

  #binding(id: ESTree.Node): Origin {
    const declaration = declarationOf(this.#context, id)
    if (!declaration) return null
    if (declaration.type !== "VariableDeclarator")
      return this.#import(declaration)
    const { parent, init } = declaration
    if (parent.type !== "VariableDeclaration" || parent.kind !== "const")
      return null
    if (declaration.id.type !== "Identifier" || !init) return null
    return this.of(init)
  }

  #import(node: ESTree.Node): Origin {
    const name = importedName(node, "better-result")
    if (name === "*") return "namespace"
    return name === "Result" ? "factory" : null
  }

  #call(call: ESTree.CallExpression): Origin {
    const { callee } = call
    if (callee.type !== "MemberExpression") return null
    const name = methodName(callee)
    if (!name) return null
    const receiver = this.of(callee.object)
    if (receiver === "factory" && ResultOrigin.#factories.has(name))
      return "result"
    if (receiver === "factory" && call.arguments.length >= 2) {
      return ResultOrigin.#transform(name, this.of(call.arguments[0]))
    }
    return ResultOrigin.#transform(name, receiver)
  }

  static #transform(name: string, receiver: Origin): Origin {
    if (!isResult(receiver)) return null
    if (this.#observations.has(name)) return "observed"
    if (this.#fallible.has(name)) return "result"
    if (this.#transformations.has(name)) return receiver
    return null
  }
}
