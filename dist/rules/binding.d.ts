import type { Context, ESTree } from "@oxlint/plugins";
export declare function declarationOf(context: Context, id: ESTree.Node): ESTree.Node | undefined;
export declare function importedName(binding: ESTree.Node | undefined, source: string): string | null;
