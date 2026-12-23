import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("asks for named inputs on optional and long signatures", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "optional.ts": "export function greet(name?: string) { return name; }",
      "default.ts": "export const greet = (name = 'world') => name;",
      "three.js": "export class Box { size(x, y, z) { return x * y * z; } }",
      "two.ts":
        "export function add(this: void, x: number, y: number) { return x+y; }",
      "options.ts":
        "interface Options { name?: string } export const greet = ({name}: Options = {}) => name;",
    }),
    {
      "optional.ts": error,
      "default.ts": error,
      "three.js": error,
      "two.ts": [],
      "options.ts": [],
    },
  )
})

await test("preserves callbacks, inherited signatures and injection while checking owned interfaces", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "callback.ts":
        "export const keys = [1, 2].map((x, i, list) => x + i + list.length);",
      "contract.ts": `export class Axis implements Shape { move(x, y, z) { return [x,y,z]; } }`,
      "typed.ts": "export const move: Move = (x,y,z) => [x,y,z];",
      "override.ts":
        "export class Axis extends Shape { override move(x,y,z) { return [x,y,z]; } }",
      "decorated.ts":
        "export class List { constructor(@inject('store') readonly store?: Store) {} }",
      "port.ts":
        "export interface Parser { parse(text: string, radix?: number): number }",
    }),
    {
      "callback.ts": [],
      "contract.ts": [],
      "typed.ts": [],
      "override.ts": [],
      "decorated.ts": [],
      "port.ts": error,
    },
  )
})

await test("enforces interface, function, constructor and call signatures", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "method-optional.ts":
        "export interface Parser { parse(text: string, radix?: number): number }",
      "method-long.ts":
        "export interface Box { size(x: number, y: number, z: number): number }",
      "type-literal.ts":
        "export type Api = { parse(text: string, radix?: number): number };",
      "function-optional.ts":
        "export type Handler = (name: string, flag?: boolean) => void;",
      "function-long.ts":
        "export type Reducer = (left: number, right: number, seed: number) => number;",
      "constructor-optional.ts":
        "export type Factory = new (name: string, count?: number) => object;",
      "constructor-long.ts":
        "export type LongFactory = new (a: string, b: string, c: string) => object;",
      "call-signature.ts":
        "export interface Callable { (name: string, count?: number): void }",
      "construct-signature.ts":
        "export interface ShapeFactory { new (name: string, count?: number): object }",
      "valid-method.ts":
        "export interface Pair { join(left: string, right: string): string }",
      "valid-call.ts":
        "export interface PairCallable { (left: string, right: string): string }",
      "valid-construct.ts":
        "export interface PairFactory { new (left: string, right: string): object }",
      "valid-function.ts":
        "export type PairFn = (left: string, right: string) => void;",
      "valid-constructor.ts":
        "export type PairCtor = new (left: string, right: string) => object;",
    }),
    {
      "method-optional.ts": error,
      "method-long.ts": error,
      "type-literal.ts": error,
      "function-optional.ts": error,
      "function-long.ts": error,
      "constructor-optional.ts": error,
      "constructor-long.ts": error,
      "call-signature.ts": error,
      "construct-signature.ts": error,
      "valid-method.ts": [],
      "valid-call.ts": [],
      "valid-construct.ts": [],
      "valid-function.ts": [],
      "valid-constructor.ts": [],
    },
  )
})

await test("keeps pseudo parameters exempt across signatures", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "method.ts":
        "export interface Pair { join(this: Pair, left: string, right: string): string }",
      "function-type.ts":
        "export type PairFn = (this: void, left: string, right: string) => void;",
      "call-signature.ts":
        "export interface PairCallable { (this: void, left: string, right: string): void }",
      "long.ts":
        "export interface Triple { join(this: Triple, a: string, b: string, c: string): void }",
    }),
    {
      "method.ts": [],
      "function-type.ts": [],
      "call-signature.ts": [],
      "long.ts": error,
    },
  )
})

await test("checks inline options and finite rest tuples but preserves callback parameters", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "record.ts":
        "export function load(opts: {id: string; limit?: number}) {return opts;}",
      "wrapped.ts":
        "export function load({limit}: Readonly<{limit?: number}>) {return limit;}",
      "tuple.ts":
        "export function load(...args: [string, number?]) {return args;}",
      "long-tuple.ts":
        "export function load(id: string, ...args: [number, boolean]) {return [id, ...args];}",
      "pair.ts":
        "export function load(...args: [string, number]) {return args;}",
      "callback-type.ts":
        "export function register(cb: (x: number, i: number, all: number[]) => void) {return cb;}",
    }),
    {
      "record.ts": error,
      "wrapped.ts": error,
      "tuple.ts": error,
      "long-tuple.ts": error,
      "pair.ts": [],
      "callback-type.ts": [],
    },
  )
})

await test("checks non-callback functions but keeps callbacks and typed contracts exempt", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "object-method.ts":
        "export const service = { parse(text: string, radix?: number) { return radix ?? 10; } };",
      "object-property.ts":
        "export const service = { parse: (text: string, radix?: number) => radix ?? 10 };",
      "default-function.ts":
        "export default function (name?: string) { return name; }",
      "default-arrow.ts": "export default (name?: string) => name;",
      "field.ts":
        "export class Service { parse = (text: string, radix?: number) => radix ?? 10; }",
      "typed-object.ts":
        "export const service: Service = { parse(text: string, radix?: number) { return radix ?? 10; } };",
      "callback.ts":
        "export const values = [1, 2].map((value: number, index: number, all: number[]) => value + index + all.length);",
      "callback-options.ts":
        "export const values = [1, 2].map(({ value }: { value?: number }) => value ?? 0);",
    }),
    {
      "object-method.ts": error,
      "object-property.ts": error,
      "default-function.ts": error,
      "default-arrow.ts": error,
      "field.ts": error,
      "typed-object.ts": [],
      "callback.ts": [],
      "callback-options.ts": [],
    },
  )
})

await test("requires named types for inline destructured options with optional fields, defaults or three fields", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint("base", {
      "optional.ts":
        "export function greet({ name }: { name?: string }) { return name; }",
      "optional-method.ts":
        "export interface Parser { parse({ text }: { text?: string }): number }",
      "optional-function-type.ts":
        "export type Greet = ({ name }: { name?: string }) => string;",
      "long.ts":
        "export function route({ path, method, handler }: { path: string; method: string; handler: string }) { return path + method + handler; }",
      "long-js.js":
        "export function route({ path, method, handler }) { return path + method + handler; }",
      "field-default.ts":
        "export function greet({ name = 'world' }) { return name; }",
      "parameter-default.ts":
        "export function greet({ name }: { name: string } = {}) { return name; }",
      "named-interface.ts":
        "interface Options { name?: string } export const greet = ({ name }: Options = {}) => name;",
      "named-interface-optional.ts":
        "interface Options { name?: string } export const greet = ({ name }: Options) => name;",
      "named-interface-long.ts":
        "interface Route { path: string; method?: string; handler: string } export function route({ path, method, handler }: Route) { return path + method + handler; }",
      "named-interface-default.ts":
        "interface Options { name?: string } export function greet({ name = 'x' }: Options) { return name; }",
      "named-type-alias.ts":
        "type Options = { name?: string }; export function greet({ name }: Options) { return name; }",
      "simple-inline.ts":
        "export function pick({ id }: { id: string }) { return id; }",
      "pair-inline.ts":
        "export function area({ width, height }: { width: number; height: number }) { return width * height; }",
    }),
    {
      "optional.ts": error,
      "optional-method.ts": error,
      "optional-function-type.ts": error,
      "long.ts": error,
      "long-js.js": [],
      "field-default.ts": error,
      "parameter-default.ts": error,
      "named-interface.ts": [],
      "named-interface-optional.ts": [],
      "named-interface-long.ts": [],
      "named-interface-default.ts": [],
      "named-type-alias.ts": [],
      "simple-inline.ts": [],
      "pair-inline.ts": [],
    },
  )
})

await test("externalMethods exempts only exact interface methods in configured files", () => {
  const error = ["day-mon(named-options)"]
  assert.deepEqual(
    lint(
      {
        preset: "base",
        overrides: [
          {
            files: ["sdk.ts", "implementation.ts"],
            rules: {
              "day-mon/named-options": [
                "error",
                { externalMethods: ["Parser.parse"] },
              ],
            },
          },
        ],
      },
      {
        "sdk.ts": `export interface Parser {
  parse(text: string, radix?: number): number;
  format(text: string, radix?: number): number;
}
export interface Formatter {
  parse(text: string, radix?: number): number;
}
export function parse(text: string, radix?: number): number { return radix ?? 10; }`,
        "implementation.ts":
          "export class Parser { parse(text: string, radix?: number) { return radix ?? 10; } }",
        "outside.ts":
          "export interface Parser { parse(text: string, radix?: number): number }",
      },
    ),
    {
      "sdk.ts": [error[0], error[0], error[0]],
      "implementation.ts": error,
      "outside.ts": error,
    },
  )
})

await test("rejects catch blocks and IIFEs without banning finally or ordinary callbacks", () => {
  assert.deepEqual(
    lint("base", {
      "catch.js": "try { run(); } catch (error) { report(error); }",
      "finally.js": "try { run(); } finally { cleanup(); }",
      "immediate.js": "export const value = (() => 123)();",
      "callback.js": "export const value = [1].map(x => x * 2);",
    }),
    {
      "catch.js": ["day-mon(no-catch)"],
      "finally.js": [],
      "immediate.js": ["day-mon(no-iife)"],
      "callback.js": [],
    },
  )
})
