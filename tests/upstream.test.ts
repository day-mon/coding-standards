import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("loads the compiled anti-slop policy without enabling it in base", () => {
  const files = {
    "list.ts":
      "export const values = [1,2,3].filter(n => n > 1).map(n => n * 2);",
    "read.ts": `export const get = (obj: object) => Reflect.get(obj, "size");`,
    "clean.ts": `export const labels = ["one","two"].map(name => name.toUpperCase());`,
  }
  assert.deepEqual(lint("antiSlop", files), {
    "list.ts": ["anti-slop(no-array-filter-map)"],
    "read.ts": ["anti-slop(no-object-parameters)", "anti-slop(no-reflect-get)"],
    "clean.ts": [],
  })
  assert.deepEqual(lint("base", files), {
    "list.ts": [],
    "read.ts": [],
    "clean.ts": [],
  })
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
