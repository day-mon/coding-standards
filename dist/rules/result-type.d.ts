import type { Context, ESTree } from "@oxlint/plugins";
export declare class ResultType {
    #private;
    static matches(context: Context, expression: ESTree.Node): boolean;
    static hasErrorMessage(context: Context, expression: ESTree.Expression): boolean;
}
