import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("limits depth to two and allows a guard inside a loop", () => {
  assert.deepEqual(
    lint("base", {
      "ok.js":
        "export function visit(items) { for (const x of items) { if (!x) continue; x.run(); } }",
      "nested.js":
        "export function visit(items) { for (const x of items) { if (x) { if (x.ready) x.run(); } } }",
    }),
    {
      "ok.js": [],
      "nested.js": ["eslint(max-depth)"],
    },
  )
})

await test("accepts complexity eight but rejects nine", () => {
  const guards = Array.from(
    { length: 8 },
    (_, i) => `if (x === ${i}) return x;`,
  )
  assert.deepEqual(
    lint("base", {
      "eight.js": `export function label(x) { ${guards.slice(1).join(" ")} return null; }`,
      "nine.js": `export function label(x) { ${guards.join(" ")} return null; }`,
    }),
    {
      "eight.js": [],
      "nine.js": ["eslint(complexity)"],
    },
  )
})

await test("checks type extraction and floating promises without banning string fallbacks", () => {
  assert.deepEqual(
    lint("typescript", {
      "src/input.ts": "export type Input = Parameters<typeof parseInt>[0];",
      "output.mts": "export type Output = ReturnType<typeof parseInt>;",
      "request.ts": "export function start() { Promise.resolve(1); }",
      "fallback.ts":
        "export const display = (name?: string) => name || 'unknown';",
      "number.ts": "export const size = (n?: number) => n || 10;",
    }),
    {
      "src/input.ts": ["typescript(no-restricted-types)"],
      "output.mts": ["typescript(no-restricted-types)"],
      "request.ts": ["typescript(no-floating-promises)"],
      "fallback.ts": [],
      "number.ts": ["typescript(prefer-nullish-coalescing)"],
    },
  )
})

await test("applies Vitest conventions only to test files", () => {
  const example = `import { it, expect } from "vitest"; it("checks the list", () => expect([]).toEqual([]));`
  const errors = ["vitest(consistent-test-it)", "vitest(prefer-strict-equal)"]
  assert.deepEqual(
    lint("vitest", {
      "src/example.ts": example,
      "test/list.test.tsx": example,
      "list.spec.js": example,
      "__tests__/list.ts": example,
      "math.test.ts": `import { test, expect } from "vitest";
      test("checks the value", () => { const x = Math.random(); expect(x).toBeLessThan(1); if (x) expect(x).toBeGreaterThan(0); });`,
    }),
    {
      "src/example.ts": [],
      "test/list.test.tsx": errors,
      "list.spec.js": errors,
      "__tests__/list.ts": errors,
      "math.test.ts": ["vitest(no-conditional-expect)"],
    },
  )
})

await test("allows Vitest matcher chains without exempting unrelated property reads", () => {
  const read = ["day-mon(name-call-result)"]
  assert.deepEqual(
    lint(["base", "vitest"], {
      "src/check.test.ts": `import {test, expect} from "vitest"
      test("resolves a value", async () => {
        expect(1).not.toBe(2)
        await expect(Promise.resolve(3)).resolves.not.toBe(4)
        await expect(Promise.reject(new Error("invalid"))).rejects.toThrow("invalid")
      })`,
      "other.js": "export const check = expect => expect(1).not.toBe(2);",
      "alias.js": `import {expect} from "vitest"; const verify = expect; verify(true).not.toBe(false);`,
      "property.js": `import {expect} from "vitest"; export const prop = expect(2).not;`,
    }),
    {
      "src/check.test.ts": [],
      "other.js": read,
      "alias.js": [],
      "property.js": read,
    },
  )
})

await test("combines all preset plugins in one consumer", () => {
  assert.deepEqual(
    lint(
      [
        "cloudflare",
        "base",
        "typescript",
        "vitest",
        "react",
        "betterResult",
        "landmines",
        "landminesStructure",
      ],
      {
        "src/env.d.ts": `declare namespace JSX {
          interface Element { type: string }
          interface IntrinsicElements { li: { children?: string } }
        }
        declare module "vitest" {
          export const test: { only(title: string, run: () => void): void };
          export function expect(value: unknown): { toStrictEqual(expected: unknown): void };
        }`,
        "src/list.tsx":
          "export const List = ({ids}: {ids: Array<string>}) => ids.map(id => <li>{id}</li>);",
        "src/types.ts": "export type Value = any;",
        "src/now.js": "export const time = new Date().getTime();",
        "src/key.ts":
          "export const name = new URL('https://example.org').hostname;",
        "src/result.ts": `import { Result } from "better-result"; export const x = Result.ok(42).unwrap();`,
        "src/list.test.ts": `import { test, expect } from "vitest";
      test.only("checks the list", () => expect([]).toStrictEqual([]));`,
        "src/all.test.tsx": `export type Value = any;
          export const render = (ids: Array<string>) => ids.map(id => <li>{id}</li>);`,
        "src/fake.test.js": `import {vi} from "vitest"; export const fake = vi.fn(() => 5);`,
        "src/layout.spec.ts": `export const value = 1;`,
      },
    ),
    {
      "src/env.d.ts": [],
      "src/list.tsx": ["react(jsx-key)"],
      "src/types.ts": ["typescript(no-explicit-any)"],
      "src/now.js": [],
      "src/key.ts": ["day-mon(name-call-result)"],
      "src/result.ts": ["day-mon-result(no-unwrap)"],
      "src/list.test.ts": [
        "no-only-tests(no-only-tests)",
        "vitest(no-focused-tests)",
      ],
      "src/all.test.tsx": ["react(jsx-key)", "typescript(no-explicit-any)"],
      "src/fake.test.js": ["landmines(no-test-doubles)"],
      "src/layout.spec.ts": ["landmines(test-file-names)"],
    },
  )
})
