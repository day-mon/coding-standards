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

await test("preserves callback contracts, inherited signatures and positional injection", () => {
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
      "port.ts": [],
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
