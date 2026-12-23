import { TypeFacts } from "./type-facts.js";
export class ResultType {
    static #entries = new WeakMap();
    static matches(type) {
        if (type.isUnion())
            return type.getUnionTypes().every((part) => this.matches(part));
        if (type.isIntersection())
            return type.getIntersectionTypes().some((part) => this.matches(part));
        return this.#isVariant(type);
    }
    static isFactory(type) {
        const symbol = type.getSymbol();
        if (!symbol || !type.getProperty("unwrap"))
            return false;
        const source = this.#entry(symbol);
        if (!source)
            return false;
        const exported = source
            .getExportSymbols()
            .find((item) => item.getName() === "Result");
        const target = exported?.getAliasedSymbol() ?? exported;
        return target?.getValueDeclaration()?.getType().getSymbol() === symbol;
    }
    static isTaggedError(type) {
        const tag = type.getProperty("_tag");
        return !!tag && !!this.#entry(tag);
    }
    static #isVariant(type) {
        const symbol = type.getSymbol();
        if (!symbol)
            return false;
        const name = symbol.getName();
        return (name === "Ok" || name === "Err") && !!this.#entry(symbol);
    }
    static #entry(symbol) {
        const declarations = symbol.getDeclarations();
        return declarations
            .map((node) => node.getSourceFile())
            .find((source) => {
            const cached = this.#entries.get(source);
            if (cached !== undefined)
                return cached;
            const matches = TypeFacts.isPackageEntry(source, "better-result");
            this.#entries.set(source, matches);
            return matches;
        });
    }
}
