import type { Type } from "ts-morph";
export declare class ResultType {
    #private;
    static matches(type: Type): boolean;
    static isFactory(type: Type): boolean;
    static isTaggedError(type: Type): boolean;
}
