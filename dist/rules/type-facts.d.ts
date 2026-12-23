import type { Context, ESTree } from "@oxlint/plugins";
import { type SourceFile, type Type } from "ts-morph";
export declare class TypeFacts {
    #private;
    static at(context: Context, expression: ESTree.Node): Type | undefined;
    static isError(context: Context, expression: ESTree.Expression): boolean;
    static isBuiltIn(type: Type, name: "Error" | "RegExp"): boolean;
    static methodOwner(context: Context, call: ESTree.CallExpression): string | null;
    static isPackageEntry(source: SourceFile, name: string): boolean;
}
