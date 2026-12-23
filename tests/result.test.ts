import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("recognizes imported factories, aliases, const bindings and static unwrap", () => {
  const error = ["day-mon-result(no-unwrap)"]
  assert.deepEqual(
    lint("betterResult", {
      "alias.ts": `import {Result as R} from "better-result";
      const n = R.try(() => 2); export const value = n.map(x => x + 1).unwrap();`,
      "static.ts": `import {Result} from "better-result"; export const value = Result.unwrap(getValue());`,
      "namespace.ts": `import * as lib from "better-result";
      export const value = lib.Result.err(new Error()).unwrap();`,
      "async.ts": `import {Result} from "better-result";
      export async function load() { return (await Result.tryPromise(async () => 9)).unwrap(); }`,
    }),
    {
      "alias.ts": error,
      "static.ts": error,
      "namespace.ts": error,
      "async.ts": error,
    },
  )
})

await test("requires error observation before defaulting, including after another fallible step", () => {
  const start = `import {Result} from "better-result"; const price = Result.try(() => 1);`
  const error = ["day-mon-result(no-silent-fallback)"]
  assert.deepEqual(
    lint("betterResult", {
      "direct.ts": `${start} export const cost = price.unwrapOr(0);`,
      "static.ts": `${start} export const cost = Result.unwrapOr(price, 0);`,
      "curried.ts": `import {Result} from "better-result"; export const fallback = Result.unwrapOr(0);`,
      "observed.ts": `${start} const logged = price.tapError(report); export const cost = logged.unwrapOr(0);`,
      "later.ts": `${start} export const cost = price.tapError(report).andThen(discount).unwrapOr(0);`,
      "match.ts": `${start} export const cost = price.match({ok: show, err: report});`,
    }),
    {
      "direct.ts": error,
      "static.ts": error,
      "curried.ts": [],
      "observed.ts": [],
      "later.ts": error,
      "match.ts": [],
    },
  )
})

await test("checks the result object rather than the value it contains", () => {
  const start = `import {Result} from "better-result"; const valid = Result.ok(false);`
  const error = ["day-mon-result(no-truthy-result)"]
  assert.deepEqual(
    lint("betterResult", {
      "if.ts": `${start} if (valid) run();`,
      "negated.ts": `${start} export const failed = !valid;`,
      "ternary.ts": `${start} export const status = valid ? "yes" : "no";`,
      "and.ts": `${start} export const status = valid && run();`,
      "check.ts": `${start} if (valid.isOk() && valid.value) run();`,
    }),
    {
      "if.ts": error,
      "negated.ts": error,
      "ternary.ts": error,
      "and.ts": error,
      "check.ts": [],
    },
  )
})

await test("does not infer provenance from names alone", () => {
  assert.deepEqual(
    lint("betterResult", {
      "shadow.ts": `import {Result} from "better-result";
      export const x = Result.ok(1); export const decode = Result => Result.ok(1).unwrap();`,
      "other.ts": `import {Result} from "other"; export const payload = Result.ok(1).unwrap();`,
      "user.ts": `export const unpack = box => box.unwrapOr("plain");`,
      "loop.ts": `export const a = b; export const b = a; export const x = a.unwrap();`,
    }),
    {
      "shadow.ts": [],
      "other.ts": [],
      "user.ts": [],
      "loop.ts": [],
    },
  )
})
