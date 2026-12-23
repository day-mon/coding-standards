import { declarationOf, importedName } from "./binding.js"

/** @import { Context, ESTree } from "@oxlint/plugins" */
/** @typedef {"namespace" | "factory" | "result" | "observed" | null} Origin */

/** @param {ESTree.MemberExpression} member */
export function methodName(member) {
  const { property, computed } = member
  if (!computed && property.type === "Identifier") return property.name
  if (property.type === "Literal" && typeof property.value === "string")
    return property.value
  return null
}

/** @param {Origin} origin */
export function isResult(origin) {
  return origin === "result" || origin === "observed"
}

export class ResultOrigin {
  static #factories = new Set([
    "ok",
    "err",
    "try",
    "tryPromise",
    "gen",
    "all",
    "allAsync",
    "flatten",
  ])
  static #observations = new Set([
    "tapError",
    "tapErrorAsync",
    "tapBoth",
    "tapBothAsync",
  ])
  static #transformations = new Set(["map", "mapError", "tap", "tapAsync"])
  static #fallible = new Set([
    "andThen",
    "andThenAsync",
    "tryRecover",
    "tryRecoverAsync",
  ])

  /** @type {WeakMap<ESTree.Node, Origin>} */
  #origins = new WeakMap()

  /** @param {Context} context */
  constructor(context) {
    this.context = context
  }

  /** @param {ESTree.Node} node @returns {Origin} */
  of(node) {
    const cached = this.#origins.get(node)
    if (cached !== undefined) return cached
    // Mark the node before following const aliases, which can form cycles.
    this.#origins.set(node, null)
    const origin = this.#resolve(node)
    this.#origins.set(node, origin)
    return origin
  }

  /** @param {ESTree.Node} node @returns {Origin} */
  #resolve(node) {
    if (node.type === "Identifier") return this.#binding(node)
    if (node.type === "CallExpression") return this.#call(node)
    if (node.type === "AwaitExpression") return this.of(node.argument)
    if (node.type === "MemberExpression" && methodName(node) === "Result") {
      return this.of(node.object) === "namespace" ? "factory" : null
    }
    return this.#wrapped(node)
  }

  /** @param {ESTree.Node} node @returns {Origin} */
  #wrapped(node) {
    switch (node.type) {
      case "ChainExpression":
      case "TSAsExpression":
      case "TSNonNullExpression":
      case "TSSatisfiesExpression":
      case "TSTypeAssertion":
        return this.of(node.expression)
      default:
        return null
    }
  }

  /** @param {ESTree.Node} id @returns {Origin} */
  #binding(id) {
    const declaration = declarationOf(this.context, id)
    if (!declaration) return null
    if (declaration.type !== "VariableDeclarator")
      return this.#import(declaration)
    const { parent, init } = declaration
    if (parent.type !== "VariableDeclaration" || parent.kind !== "const")
      return null
    if (declaration.id.type !== "Identifier" || !init) return null
    return this.of(init)
  }

  /** @param {ESTree.Node} node @returns {Origin} */
  #import(node) {
    const name = importedName(node, "better-result")
    if (name === "*") return "namespace"
    return name === "Result" ? "factory" : null
  }

  /** @param {ESTree.CallExpression} call @returns {Origin} */
  #call(call) {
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

  /** @param {string} name @param {Origin} receiver @returns {Origin} */
  static #transform(name, receiver) {
    if (!isResult(receiver)) return null
    if (this.#observations.has(name)) return "observed"
    if (this.#fallible.has(name)) return "result"
    if (this.#transformations.has(name)) return receiver
    return null
  }
}
