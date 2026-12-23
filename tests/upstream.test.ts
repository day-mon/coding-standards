import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("opts into Cloudflare's quality, type safety and compiler checks separately from base", () => {
  const files = {
    "list.ts":
      "export const values = [1,2,3].filter(n => n > 1).map(n => n * 2);",
    "reduce.ts":
      "export const ids = [1,2].reduce<Array<number>>((out, n) => [...out, n], []);",
    "read.ts": `export const get = (obj: object) => Reflect.get(obj, "size");`,
    "promise.ts": `export function start() { Promise.resolve(1); }`,
    "unsafe.ts": `export function parse(input: string) { return JSON.parse(input); }`,
    "invalid.ts": `export const count: number = "three";`,
    "browser.js": `export const title = document.title;`,
    "narrow.ts": `export const isText = (value: unknown) => typeof value === "string";`,
    "clean.ts": `export const labels = ["one","two"].map(name => name.toUpperCase());`,
  }
  assert.deepEqual(lint("cloudflare", files), {
    "list.ts": ["quality(no-array-filter-map)"],
    "reduce.ts": ["oxc(no-accumulating-spread)"],
    "read.ts": ["quality(no-reflect-get)", "typescript(no-unsafe-return)"],
    "promise.ts": ["typescript(no-floating-promises)"],
    "unsafe.ts": ["typescript(no-unsafe-return)"],
    "invalid.ts": ["typescript(TS2322)"],
    "browser.js": [],
    "narrow.ts": [],
    "clean.ts": [],
  })
  assert.deepEqual(lint("base", files), {
    "list.ts": [],
    "reduce.ts": [],
    "read.ts": [],
    "promise.ts": [],
    "unsafe.ts": [],
    "invalid.ts": [],
    "browser.js": [],
    "narrow.ts": [],
    "clean.ts": [],
  })
})

await test("keeps strict test rules and default correctness checks with Cloudflare", () => {
  const files = {
    "src/input.test.ts": `export type Input = any;`,
    "src/name.spec.ts": `export function name(input: string | null) { return input!; }`,
    "src/__tests__/fail.ts": `export function fail() { throw "failed"; }`,
    "src/array.js": `export const items = new Array(3);`,
  }
  const expected = {
    "src/input.test.ts": ["typescript(no-explicit-any)"],
    "src/name.spec.ts": ["typescript(no-non-null-assertion)"],
    "src/__tests__/fail.ts": ["typescript(only-throw-error)"],
    "src/array.js": ["unicorn(no-new-array)"],
  }
  assert.deepEqual(lint(["cloudflare", "base", "typescript"], files), expected)
  assert.deepEqual(lint(["base", "typescript", "cloudflare"], files), expected)
})

await test("enforces test behavior without imposing a test directory layout", () => {
  assert.deepEqual(
    lint("landmines", {
      "wait.test.ts": `import {test} from "vitest";
        test("caches", async () => {await new Promise(resolve => setTimeout(resolve, 350))});`,
      "retry.test.ts": `import {test} from "vitest";
        test("caches", {retry: 10}, async () => {await run()});`,
      "http.test.ts": `import {setupServer} from "msw/node"; const server = setupServer(); server.listen();`,
      "fake.test.ts": `import {vi} from "vitest"; export const fake = vi.fn(() => 5);`,
      "poll.test.ts": `import {expect, test, vi} from "vitest"; const listener = vi.fn();
        test("reports", async () => { await expect.poll(() => listener.mock.calls.length).toBe(1) })`,
      "tests/calc.test.ts": `import {test,expect} from "vitest"; test("adds", () => expect(4+5).toBe(9));`,
    }),
    {
      "wait.test.ts": ["landmines(no-fixed-sleep)"],
      "retry.test.ts": ["landmines(no-flake-masking)"],
      "http.test.ts": ["landmines(strict-msw)"],
      "fake.test.ts": ["landmines(no-test-doubles)"],
      "poll.test.ts": ["landmines(no-unsignaled-poll)"],
      "tests/calc.test.ts": [],
    },
  )
})

await test("opts into test ownership and suffix rules separately", () => {
  assert.deepEqual(
    lint(["landmines", "landminesStructure"], {
      "src/lib/calc.ts": "export const sum = (a,b) => a+b;",
      "src/lib/calc.test.ts": `import {sum} from "./calc.ts"; export const value = sum(1,2);`,
      "test/calc.test.ts": `import {sum} from "../src/lib/calc.ts"; export const value = sum(1,2);`,
      "layout.spec.ts": "export const value = 1;",
    }),
    {
      "src/lib/calc.ts": [],
      "src/lib/calc.test.ts": [],
      "test/calc.test.ts": ["landmines(colocated-tests)"],
      "layout.spec.ts": ["landmines(test-file-names)"],
    },
  )
})
