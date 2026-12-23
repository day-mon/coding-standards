import type { Context, ESTree } from "@oxlint/plugins";
type Origin = "namespace" | "factory" | "result" | "observed" | null;
export declare function methodName(member: ESTree.MemberExpression): string | null;
export declare function isResult(origin: Origin): origin is "result" | "observed";
export declare class ResultOrigin {
    #private;
    constructor(context: Context);
    of(node: ESTree.Node): Origin;
}
export {};
