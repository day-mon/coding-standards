import assert from "node:assert/strict"
import { test } from "node:test"
import { lint } from "./lint.ts"

const INLINE = "day-mon(no-inline-object-assertion)"
const CLASS = "day-mon(no-class-name-self-reference)"
const PLACEHOLDER = "day-mon(no-placeholder-arguments)"

const inlineResults = lint("base", {
  "src/assertion/as.ts": `declare const input: unknown;
export const value = input as { name: string };`,
  "src/assertion/angle.ts": `declare const input: unknown;
export const value = <{ name: string }>input;`,
  "src/assertion/parenthesized.ts": `declare const input: unknown;
export const value = input as ({ name: string });`,
  "src/assertion/union.ts": `declare const input: unknown;
export const value = input as { name: string } | null;`,
  "src/assertion/intersection.ts": `declare const input: unknown;
interface Named { id: number }
export const value = input as Named & { name: string };`,
  "src/assertion/generic.ts": `declare const input: unknown;
export const value = input as Promise<{ name: string }>;`,
  "src/assertion/array.ts": `declare const input: unknown;
export const value = input as { name: string }[];`,
  "src/assertion/named.ts": `interface User { name: string }
type Named = User | null;
declare const input: unknown;
export const user = input as User;
export const users = input as User[];
export const maybe = input as Named;
export const parenthesized = input as (User);
export const boxed = input as Promise<User>;
export const readonly = input as Readonly<User>;`,
  "src/assertion/as-const.ts": `export const tags = ["a", "b"] as const;`,
  "src/assertion/satisfies.ts": `declare const input: unknown;
export const config = { retries: 3 } satisfies { retries: number };
export const typed: { retries: number } = { retries: 3 };
export const plain = input as object;`,
})

const classResults = lint("base", {
  "src/classes/static-method.ts": `export class Registry {
  static create(): Registry {
    return new Registry();
  }
}`,
  "src/classes/static-property.ts": `export class Registry {
  static current = new Registry();
}`,
  "src/classes/static-block.ts": `export class Registry {
  static ready = false;
  static {
    Registry.ready = true;
  }
}`,
  "src/classes/static-getter.ts": `export class Registry {
  static get instance(): Registry {
    return new Registry();
  }
}`,
  "src/classes/static-arrow.ts": `export class Registry {
  static create = () => new Registry();
}`,
  "src/classes/class-expression.ts": `export const Registry = class NamedRegistry {
  static create(): NamedRegistry {
    return new NamedRegistry();
  }
};`,
  "src/classes/instance.ts": `export class Counter {
  next = new Counter();
  clone(): Counter {
    return new Counter();
  }
}`,
  "src/classes/this-static.ts": `export class Registry {
  static ready = false;
  static current = this;
  static reset(): void {
    this.ready = false;
  }
  static {
    this.ready = true;
  }
}`,
  "src/classes/unrelated.ts": `class Other {
  clone(): Other {
    return new Other();
  }
}
export class Registry {
  static other = new Other();
  static build(): Other {
    return new Other();
  }
}`,
  "src/classes/shadowed.ts": `export class Registry {
  static label(Registry: string): string {
    return Registry;
  }
  static local(): string {
    const Registry = "local";
    return Registry;
  }
  static nested(Registry: string): () => string {
    return () => Registry;
  }
}`,
  "src/classes/type-position.ts": `export class Registry {
  static current: Registry | null = null;
  static parse(value: Registry): Registry {
    return value;
  }
}`,
})

const placeholderResults = lint("base", {
  "src/args/empty-object.ts": `declare function run(options: unknown, value: unknown): void;
run({}, 1);`,
  "src/args/undefined.ts": `declare function run(options: unknown, value: unknown, extra: unknown): void;
run(undefined, 1, 2);`,
  "src/args/new-empty-object.ts": `declare class Box {
  constructor(options: unknown, value: unknown);
}
export const box = new Box({}, 1);`,
  "src/args/new-undefined.ts": `declare class Box {
  constructor(options: unknown, value: unknown);
}
export const box = new Box(undefined, 1);`,
  "src/args/both.ts": `declare function run(first: unknown, second: unknown, value: unknown): void;
run({}, undefined, 1);`,
  "src/args/parenthesized.ts": `declare function run(options: unknown, value: unknown): void;
run(({}), 1);
run((undefined), 1);`,
  "src/args/json-wrong-position.ts": `declare const value: unknown;
export const text = JSON.stringify(undefined, value);`,
  "src/args/assign-empty-source.ts": `declare const target: unknown;
declare const source: unknown;
export const merged = Object.assign(target, {}, source);`,
  "src/args/array-wrong-position.ts": `declare const input: unknown;
declare const ctx: unknown;
export const list = Array.from(undefined, input, ctx);`,
  "src/args/allowances.ts": `declare const value: unknown;
declare const source: unknown;
declare const input: unknown;
declare const ctx: unknown;
declare const descriptor: unknown;
declare const key: string;
declare const handler: unknown;
declare const child: unknown;
declare const fn: (...args: unknown[]) => void;
import * as React from "react";
import { createElement } from "react";
export const json = JSON.stringify(value, undefined, 2);
export const emptyJson = JSON.stringify({}, undefined, 2);
export const list = Array.from(input, undefined, ctx);
export const merged = Object.assign({}, source);
export const created = Object.create({}, descriptor);
export const nullProto = Object.create(null, descriptor);
export const defined = Object.defineProperty({}, key, descriptor);
export const reflected = Reflect.get({}, key);
export const proxy = new Proxy({}, handler);
export const called = fn.call(undefined, value);
export const applied = fn.apply(undefined, [value]);
export const bound = fn.bind(undefined, value);
export const timeout = setTimeout(fn, undefined, value);
export const element = createElement("div", undefined, child);
export const reactElement = React.createElement("div", undefined, child);`,
  "src/args/locale.ts": `export const currency = new Intl.NumberFormat(undefined, { style: "decimal" });
export const date = new Intl.DateTimeFormat(undefined, { year: "numeric" });`,
  "src/args/local-intl.ts": `export function local(Intl) { return new Intl.NumberFormat(undefined, { style: "decimal" }); }`,
  "src/args/local-factory.ts": `export function local(factory) { return factory.createElement("tag", undefined, child); }`,
  "src/args/trailing.ts": `declare function run(first: unknown, second: unknown): void;
declare class Box { constructor(first: unknown, second: unknown); }
declare const values: number[];
run({});
run(1, {});
run(1, undefined);
run(undefined);
run(null, 1);
run(void 0, 1);
run(...values);
new Box(1, undefined);
new Box({});`,
  "src/args/shadowed.ts": `declare function run(value: unknown, other: unknown): void;
export function parameter(undefined: number): void {
  run(undefined, 1);
}
export function local(): void {
  const undefined = 2;
  run(undefined, 1);
}`,
})

await test("rejects assertion targets that contain inline object types", () => {
  assert.deepEqual(inlineResults["src/assertion/as.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/angle.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/parenthesized.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/union.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/intersection.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/generic.ts"], [INLINE])
  assert.deepEqual(inlineResults["src/assertion/array.ts"], [INLINE])
})

await test("allows named targets, as const, satisfies and type annotations", () => {
  assert.deepEqual(inlineResults["src/assertion/named.ts"], [])
  assert.deepEqual(inlineResults["src/assertion/as-const.ts"], [])
  assert.deepEqual(inlineResults["src/assertion/satisfies.ts"], [])
})

await test("rejects class name references inside static members and blocks", () => {
  assert.deepEqual(classResults["src/classes/static-method.ts"], [CLASS])
  assert.deepEqual(classResults["src/classes/static-property.ts"], [CLASS])
  assert.deepEqual(classResults["src/classes/static-block.ts"], [CLASS])
  assert.deepEqual(classResults["src/classes/static-getter.ts"], [CLASS])
  assert.deepEqual(classResults["src/classes/static-arrow.ts"], [CLASS])
  assert.deepEqual(classResults["src/classes/class-expression.ts"], [CLASS])
})

await test("allows instance, this, unrelated, shadowed and type references", () => {
  assert.deepEqual(classResults["src/classes/instance.ts"], [])
  assert.deepEqual(classResults["src/classes/this-static.ts"], [])
  assert.deepEqual(classResults["src/classes/unrelated.ts"], [])
  assert.deepEqual(classResults["src/classes/shadowed.ts"], [])
  assert.deepEqual(classResults["src/classes/type-position.ts"], [])
})

await test("rejects placeholder arguments before later positional arguments", () => {
  assert.deepEqual(placeholderResults["src/args/empty-object.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/undefined.ts"], [PLACEHOLDER])
  assert.deepEqual(placeholderResults["src/args/new-empty-object.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/new-undefined.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/both.ts"], [
    PLACEHOLDER,
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/parenthesized.ts"], [
    PLACEHOLDER,
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/json-wrong-position.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/assign-empty-source.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/array-wrong-position.ts"], [
    PLACEHOLDER,
  ])
})

await test("distinguishes function invocation from an unrelated method called call", () => {
  assert.deepEqual(
    lint("base", {
      "method.ts": `declare const api: {call(name: string | undefined, value: number): void};
        api.call(undefined, 1);`,
      "function.ts": `declare function task(value: number): void; task.call(undefined, 1);`,
      "unrelated.ts": `import {Children} from "react";
        Children.createElement("div", undefined, child);`,
      "untyped.js": `export function run(callback) {
        callback.call(undefined, 1);
        callback.apply(undefined, [1]);
        return callback.bind(undefined, 1);
      }`,
    }),
    {
      "method.ts": [PLACEHOLDER],
      "function.ts": [],
      "untyped.js": [],
      "unrelated.ts": [PLACEHOLDER],
    },
  )
})

await test("allows trailing placeholders, real APIs and shadowed undefined", () => {
  assert.deepEqual(placeholderResults["src/args/allowances.ts"], [])
  assert.deepEqual(placeholderResults["src/args/locale.ts"], [])
  assert.deepEqual(placeholderResults["src/args/local-intl.ts"], [PLACEHOLDER])
  assert.deepEqual(placeholderResults["src/args/local-factory.ts"], [
    PLACEHOLDER,
  ])
  assert.deepEqual(placeholderResults["src/args/trailing.ts"], [])
  assert.deepEqual(placeholderResults["src/args/shadowed.ts"], [
    "eslint(no-shadow-restricted-names)",
    "eslint(no-shadow-restricted-names)",
  ])
})
