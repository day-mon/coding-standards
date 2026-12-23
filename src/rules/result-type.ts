import type { SourceFile, Symbol, Type } from "ts-morph"
import { TypeFacts } from "./type-facts.ts"

export class ResultType {
  static readonly #entries = new WeakMap<SourceFile, boolean>()

  static matches(type: Type): boolean {
    if (type.isUnion())
      return type.getUnionTypes().every((part) => this.matches(part))
    if (type.isIntersection())
      return type.getIntersectionTypes().some((part) => this.matches(part))
    return this.#isVariant(type)
  }

  static isFactory(type: Type): boolean {
    const symbol = type.getSymbol()
    if (!symbol || !type.getProperty("unwrap")) return false
    const source = this.#entry(symbol)
    if (!source) return false
    const exported = source
      .getExportSymbols()
      .find((item) => item.getName() === "Result")
    const target = exported?.getAliasedSymbol() ?? exported
    return target?.getValueDeclaration()?.getType().getSymbol() === symbol
  }

  static isTaggedError(type: Type): boolean {
    const tag = type.getProperty("_tag")
    return !!tag && !!this.#entry(tag)
  }

  static #isVariant(type: Type): boolean {
    const symbol = type.getSymbol()
    if (!symbol) return false
    const name = symbol.getName()
    return (name === "Ok" || name === "Err") && !!this.#entry(symbol)
  }

  static #entry(symbol: Symbol): SourceFile | undefined {
    const declarations = symbol.getDeclarations()
    return declarations
      .map((node) => node.getSourceFile())
      .find((source) => {
        const cached = this.#entries.get(source)
        if (cached !== undefined) return cached
        const matches = TypeFacts.isPackageEntry(source, "better-result")
        this.#entries.set(source, matches)
        return matches
      })
  }
}
