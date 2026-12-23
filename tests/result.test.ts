import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

await test("uses the referenced project that owns a file and its import aliases", () => {
  assert.deepEqual(
    lint(
      {
        preset: "betterResult",
        tsconfigs: {
          "tsconfig.json": {
            files: [],
            references: [
              { path: "./tsconfig.tools.json" },
              { path: "./tsconfig.app.json" },
            ],
          },
          "tsconfig.tools.json": { include: ["tools"] },
          "tsconfig.app.json": {
            include: ["src"],
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "bundler",
              paths: { "@/*": ["./src/*"] },
            },
          },
        },
      },
      {
        "src/outcome.ts": `export { Result } from "better-result";`,
        "src/use.ts": `import {Result} from "@/outcome"; export const n = Result.ok(1).unwrap();`,
        "src/failure.ts": `export function check(problem: Error) { return problem.message === "x"; }`,
        "tools/record.ts": `export function check(data: { message: string }) { return data.message === "x"; }`,
      },
    ),
    {
      "src/outcome.ts": [],
      "src/use.ts": ["day-mon-result(no-unwrap)"],
      "src/failure.ts": ["day-mon-result(no-error-message-matching)"],
      "tools/record.ts": [],
    },
  )
})

await test("checks actual Results rather than promises or unrelated then methods", () => {
  const start = `import {Result} from "better-result"; const pending = Result.tryPromise(async () => 1);`
  assert.deepEqual(
    lint("betterResult", {
      "pending.ts": `${start} if (pending) display();`,
      "resolved.ts": `${start} if (await pending) display();`,
      "observer.ts": `${start} if (pending.then(Result.tapError(report))) display();`,
      "custom.ts": `import {Result} from "better-result";
        declare const action: {then(handler: unknown): boolean};
        if (action.then(Result.tapError(report))) display();`,
      "exports.ts": `export {Result as Outcome} from "better-result";`,
      "reexport.ts": `import {Outcome} from "./exports.js";
        export const count = Outcome.unwrap(Outcome.ok(1));`,
      "alias.ts": `import {Result} from "better-result";
        export function check(item: Result<number, Error>) {
          const copy = item;
          if (item.isErr()) return Result.err(copy.error);
        }`,
      "intersection.ts": `import type {Result} from "better-result";
        export function read(item: Result<number, Error> & {id: string}) {return item.unwrap()}`,
      "destructured.ts": `import type {Result} from "better-result";
        export function read(item: Result<number, Error>) {
          if (item.isErr()) {const {error: cause} = item; throw cause}
        }`,
    }),
    {
      "pending.ts": [],
      "resolved.ts": ["day-mon-result(no-truthy-result)"],
      "observer.ts": [],
      "custom.ts": [],
      "exports.ts": [],
      "reexport.ts": ["day-mon-result(no-unwrap)"],
      "alias.ts": ["day-mon-result(no-result-error-forwarding)"],
      "intersection.ts": ["day-mon-result(no-unwrap)"],
      "destructured.ts": ["day-mon-result(no-throw-result-error)"],
    },
  )
})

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

await test("checks Results returned by other modules without matching lookalike types", () => {
  const load = `import {load} from "./inventory.js";`
  assert.deepEqual(
    lint("betterResult", {
      "inventory.ts": `import type { Result as Outcome } from "better-result";
        export declare function load(): Outcome<number, Error>;
        export declare function refresh(): Promise<Outcome<number, Error>>;`,
      "read.ts": `${load} export const quantity = load().unwrap();`,
      "read-async.ts": `import {refresh} from "./inventory.js";
        export async function update() { return (await refresh()).unwrapOr(0); }`,
      "condition.ts": `${load} if (load()) display();`,
      "observed.ts": `${load} const count = load().tapError(report);
        export const quantity = count.map(Math.abs).unwrapOr(0);`,
      "union.ts": `${load} const count = maybe ? load() : undefined;
        if (count) display(count);`,
      "foreign.ts": `interface Ok { unwrap(): number }
        declare function load(): Ok; export const n = load().unwrap();`,
      "nested.ts": `import type { Result } from "better-result";
        export function show(input: {count: Result<number, Error>}) { return input.count.unwrap(); }`,
    }),
    {
      "inventory.ts": [],
      "read.ts": ["day-mon-result(no-unwrap)"],
      "read-async.ts": ["day-mon-result(no-silent-fallback)"],
      "condition.ts": ["day-mon-result(no-truthy-result)"],
      "observed.ts": [],
      "union.ts": [],
      "foreign.ts": [],
      "nested.ts": ["day-mon-result(no-unwrap)"],
    },
  )
})

await test("distinguishes optional access and type assertions from presence checks", () => {
  const setup = `import type {Result} from "better-result";
    declare const value: Result<number, Error> | undefined;`
  const error = ["day-mon-result(no-unwrap)"]
  assert.deepEqual(
    lint("betterResult", {
      "optional.ts": `${setup} export const n = value?.unwrap();`,
      "asserted.ts": `${setup} export const n = value!.unwrap();`,
      "cast.ts": `${setup} export const n = (value as Result<number, Error>).unwrap();`,
      "presence.ts": `${setup} if (value) display(value);`,
      "boolean.ts": `${setup} export const ok = Boolean(value!);`,
      "global.ts": `${setup} export const ok = globalThis.Boolean(value!);`,
      "alias-boolean.ts": `${setup} const cast = Boolean; export const ok = cast(value!);`,
      "shadow.ts": `${setup} export function read(Boolean) { return Boolean(value!); }`,
    }),
    {
      "optional.ts": error,
      "asserted.ts": error,
      "cast.ts": error,
      "presence.ts": [],
      "boolean.ts": ["day-mon-result(no-truthy-result)"],
      "global.ts": ["day-mon-result(no-truthy-result)"],
      "alias-boolean.ts": ["day-mon-result(no-truthy-result)"],
      "shadow.ts": [],
    },
  )
})

await test("keeps error observation through curried functions and async chains", () => {
  const setup = `import {Result} from "better-result";
    declare function load(): Promise<Result<number, Error>>;
    declare function report(error: Error): void;`
  const error = ["day-mon-result(no-silent-fallback)"]
  assert.deepEqual(
    lint("betterResult", {
      "then.ts": `${setup} const item = await load().then(Result.tapError(report));
        export const value = item.unwrapOr(0);`,
      "alias.ts": `${setup} const observe = Result.tapError(report);
        export const value = observe(await load()).unwrapOr(0);`,
      "inline.ts": `${setup} export const value = Result.tapError(report)(await load()).unwrapOr(0);`,
      "both.ts": `${setup} const a = await load(); const b = await load();
        export const value = (flag ? a.tapError(report) : b.tapError(report)).unwrapOr(0);`,
      "one.ts": `${setup} const a = await load(); const b = await load();
        export const value = (flag ? a.tapError(report) : b).unwrapOr(0);`,
      "ordinary.ts": `${setup} const item = await load().then(x => x);
        export const value = item.unwrapOr(0);`,
    }),
    {
      "then.ts": [],
      "alias.ts": [],
      "inline.ts": [],
      "both.ts": [],
      "one.ts": error,
      "ordinary.ts": error,
    },
  )
})

await test("propagates the same failure instead of throwing it or rebuilding it", () => {
  const setup = `import {Result as R} from "better-result";
    export function read(item: R<number, Error>, _other: R<number, Error>) {`
  const forward = ["day-mon-result(no-result-error-forwarding)"]
  assert.deepEqual(
    lint("betterResult", {
      "throw.ts": `${setup} if (item.isErr()) throw item.error; }`,
      "alias.ts": `${setup} if (item.isErr()) { const fault = item.error; throw fault; } }`,
      "cast.ts": `${setup} if (item.isErr()) throw (item.error as Error); }`,
      "rebuild.ts": `${setup} if (item.isErr()) return R.err(item.error); }`,
      "static.ts": `${setup} if (R.isError(item)) { return R.err(item.error); } }`,
      "different.ts": `${setup} if (item.isErr()) return R.err(_other.error); }`,
      "mapped.ts": `${setup} if (item.isErr()) return R.err(wrap(item.error)); }`,
      "direct.ts": `${setup} if (item.isErr()) return item; }`,
      "foreign.ts": `export function run(box:{error:Error}) {throw box.error;}`,
    }),
    {
      "throw.ts": ["day-mon-result(no-throw-result-error)"],
      "alias.ts": ["day-mon-result(no-throw-result-error)"],
      "cast.ts": ["day-mon-result(no-throw-result-error)"],
      "rebuild.ts": forward,
      "static.ts": forward,
      "different.ts": [],
      "mapped.ts": [],
      "direct.ts": [],
      "foreign.ts": [],
    },
  )
})

await test("rejects throws and explicit rejections only inside Result callbacks", () => {
  const prefix = `import {Result} from "better-result"; const cost = Result.ok(5);`
  const fail = `() => { throw new Error("failed") }`
  const error = ["day-mon-result(no-throw-in-result-callback)"]
  assert.deepEqual(
    lint("betterResult", {
      "map.ts": `${prefix} cost.map(${fail});`,
      "match.ts": `${prefix} cost.match({ok: ${fail}, err: report});`,
      "async.ts": `${prefix} cost.andThenAsync(() => Promise.reject(new Error("failed")));`,
      "alias-promise.ts": `${prefix} const P = Promise; cost.tap(() => P.reject(2));`,
      "static.ts": `${prefix} Result.map(cost, ${fail});`,
      "generator.ts": `${prefix} Result.gen(function* () { yield* cost; throw new Error(); });`,
      "catch.ts": `import {Result} from "better-result"; Result.try({try: ${fail}, catch: ${fail}});`,
      "caught.ts": `${prefix} cost.map(() => { try { throw new Error() } catch { return 1 } });`,
      "boundary.ts": `${prefix} cost.map(() => Result.try(${fail}));`,
      "nested.ts": `${prefix} cost.map(() => [1].map(${fail}));`,
      "ordinary.ts": `[1].map(${fail});`,
      "shadowed.ts": `${prefix} export function run(Promise) {cost.tap(() => Promise.reject(2))}`,
    }),
    {
      "map.ts": error,
      "match.ts": error,
      "async.ts": error,
      "alias-promise.ts": error,
      "static.ts": error,
      "generator.ts": error,
      "catch.ts": error,
      "caught.ts": [],
      "boundary.ts": [],
      "nested.ts": [],
      "ordinary.ts": [],
      "shadowed.ts": [],
    },
  )
})
