import type { Context, Definition, ESTree } from "@oxlint/plugins";
export declare function methodName(member: ESTree.MemberExpression): string | null;
export declare function argumentAt(call: ESTree.CallExpression, index: number): ESTree.Expression | null;
export declare function isTransparentWrapper(node: ESTree.Node): node is ESTree.ChainExpression | ESTree.ParenthesizedExpression | ESTree.TSAsExpression | ESTree.TSInstantiationExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression | ESTree.TSTypeAssertion;
export declare function unwrap(expression: ESTree.Expression): ESTree.Expression;
export declare function definitionOf(context: Context, id: ESTree.Node): Definition | undefined;
export declare function declarationOf(context: Context, id: ESTree.Node): ESTree.Node | undefined;
export declare function constInitializer(declaration: ESTree.Node | undefined): ESTree.Expression | null;
export declare function destructuredField(context: Context, reference: ESTree.Node): {
    name: string;
    object: ESTree.Expression;
} | null;
export declare function resolveValue(context: Context, expression: ESTree.Expression): ESTree.Expression;
export declare function importedName(binding: ESTree.Node | undefined, source: string): string | null;
