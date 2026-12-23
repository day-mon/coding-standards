import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

const MESSAGE = "day-mon-result(no-error-message-matching)"
const SUBCLASS = "day-mon-result(no-error-subclass)"
const PLACEMENT = "day-mon-result(tagged-error-placement)"

await test("follows Error inheritance and aliases but not structural lookalikes", () => {
  assert.deepEqual(
    lint("betterResult", {
      "bases.ts": `export const Base = TypeError;
        export class Failure extends Base { override message = "failed" }`,
      "derived.ts": `import { Failure } from "./bases.js";
        export class Child extends Failure {}
        export function check(problem: Child) { return problem.message === "x" }`,
      "payload.ts": `class ApiError { name = "api"; message = "x" }
        export class RecordValue extends ApiError {}`,
      "mixed.ts": `export function check(value: Error | {message: string}) {
        return value.message === "x";
      }`,
      "payload-result.ts": `import {Result} from "better-result";
        const response = Result.err({message: "pending"});
        export const pending = response.error.message === "pending";`,
      "tagged.ts": `import {TaggedError} from "better-result";
        const Base = TaggedError("Missing");
        export class Missing extends Base {}`,
      "constrained.ts": `export function check<T extends Error>(problem: T) {
        return problem.message === "missing";
      }`,
    }),
    {
      "bases.ts": [SUBCLASS],
      "derived.ts": [MESSAGE, SUBCLASS],
      "payload.ts": [],
      "mixed.ts": [],
      "payload-result.ts": [],
      "tagged.ts": [PLACEMENT],
      "constrained.ts": [MESSAGE],
    },
  )
})

await test("checks matching method declarations and parsed comparison operators", () => {
  assert.deepEqual(
    lint("betterResult", {
      "runner.ts": `export function check(error: Error, runner: {exec(text: string): void}) {
        runner.exec(error.message);
      }`,
      "pattern.ts": `export function check(error: Error, pattern: RegExp) {
        return pattern.exec(error.message);
      }`,
      "custom.ts": `export function check(error: Error, runner: {test(text: string): boolean}) {
        return runner.test(error.message);
      }`,
      "array.ts": `export function check(error: Error) { return error.message.split(" ").includes("x"); }`,
      "string.ts": `export function check(error: Error) { return error.message.trim().includes("x"); }`,
      "destructured.ts": `export function check(error: Error) {
        const {message: reason} = error;
        return "x" <= reason;
      }`,
      "format.ts": `export function show(error: Error) { return "error: " + error.message; }`,
    }),
    {
      "runner.ts": [],
      "pattern.ts": [MESSAGE],
      "custom.ts": [],
      "array.ts": [],
      "string.ts": [MESSAGE],
      "destructured.ts": [MESSAGE],
      "format.ts": [],
    },
  )
})

await test("checks the actual Error type at the comparison, not a name or an earlier guard", () => {
  assert.deepEqual(
    lint("betterResult", {
      "callback.ts": `import type {Result} from "better-result";
      export function show(item: Result<number, Error>) {
        return item.match({ok: () => false, err: failure => failure.message === "missing"});
      }`,
      "narrowed.ts": `interface Payload { message: string }
      export function show(item: Error | Payload) {
        if (item instanceof Error) return item.name;
        return item.message === "hello";
      }`,
      "payload.ts": `interface ApiError { message: string }
      export function show(item: ApiError) { return item.message === "hello"; }`,
      "narrowed-error.ts": `export function show(item: unknown) {
      if (item instanceof Error && item.message) return item.name;
    }`,
    }),
    {
      "callback.ts": [MESSAGE],
      "narrowed.ts": [],
      "payload.ts": [],
      "narrowed-error.ts": [MESSAGE],
    },
  )
})

await test("flags comparisons, substring checks, regex checks and control flow on error.message", () => {
  const results = lint("betterResult", {
    "src/comparison.ts": `export function check(error: Error) { if (error.message === "missing") return 1; return 0; }`,
    "src/reverse.ts": `export function check(error: Error) { return "missing" !== error.message; }`,
    "src/substring.ts": `export function check(error: Error) { return error.message.includes("missing") || error.message.startsWith("x") || error.message.endsWith("y"); }`,
    "src/index-of.ts": `export function check(error: Error) { return error.message.indexOf("missing") >= 0; }`,
    "src/regex.ts": `export function check(error: Error) { return /missing/i.test(error.message); }`,
    "src/regex-method.ts": `export function check(error: Error) { return error.message.match(/missing/) !== null; }`,
    "src/switch.ts": `export function label(error: Error) { switch (error.message) { case "a": return 1; default: return 0; } }`,
    "src/truthiness.ts": `export function check(error: Error) { if (error.message) return 1; return 0; }`,
    "src/ternary.ts": `export function check(error: Error) { return error.message ? 1 : 0; }`,
    "src/negated.ts": `export function check(error: Error) { return !error.message; }`,
    "src/normalized.ts": `export function check(error: Error) { return error.message.toLowerCase().includes("missing"); }`,
    "src/catch.ts": `export function run(work: () => void) { try { work(); } catch (problem) { if (problem.message === "x") return; } }`,
    "src/catch-switch.ts": `export function run(work: () => void) { try { work(); } catch (problem) { switch (problem.message) { default: return; } } }`,
    "src/typed.ts": `export function check(problem: RangeError) { return problem.message.includes("x"); }`,
    "src/guarded.ts": `export function check(value: unknown) { if (value instanceof Error && value.message === "x") return 1; return 0; }`,
    "src/assertion.ts": `export function check(value: unknown) { return (value as Error).message === "x"; }`,
    "src/message-alias.ts": `export function check(error: Error) { const message = error.message; return message.includes("x"); }`,
    "src/result-error.ts": `import { Result } from "better-result"; export function check(fail: () => Error) { const result = Result.err(fail()); return result.error.message === "x"; }`,
    "src/new-error.ts": `export function check() { return new Error("x").message === "x"; }`,
  })
  assert.deepEqual(results, {
    "src/comparison.ts": [MESSAGE],
    "src/reverse.ts": [MESSAGE],
    "src/substring.ts": [MESSAGE, MESSAGE, MESSAGE],
    "src/index-of.ts": [MESSAGE],
    "src/regex.ts": [MESSAGE],
    "src/regex-method.ts": [MESSAGE],
    "src/switch.ts": [MESSAGE],
    "src/truthiness.ts": [MESSAGE],
    "src/ternary.ts": [MESSAGE],
    "src/negated.ts": [MESSAGE],
    "src/normalized.ts": [MESSAGE],
    "src/catch.ts": [MESSAGE],
    "src/catch-switch.ts": [MESSAGE],
    "src/typed.ts": [MESSAGE],
    "src/guarded.ts": [MESSAGE],
    "src/assertion.ts": [MESSAGE],
    "src/message-alias.ts": [MESSAGE],
    "src/result-error.ts": [MESSAGE],
    "src/new-error.ts": [MESSAGE],
  })
})

await test("allows formatting, unrelated message data and properly tagged branching", () => {
  const results = lint("betterResult", {
    "src/data-message.ts": `export function check(data: { message: string }) { return data.message.includes("missing"); }`,
    "src/plain-object-error.ts": `export function check() { const error = { message: "missing" }; return error.message.includes("missing"); }`,
    "src/format.ts":
      "export function format(error: Error) { return `Request failed: ${error.message}`; }",
    "src/log.ts": `export function log(error: Error, write: (line: string) => void) { write(error.message); }`,
    "src/throw.ts": `export function fail(error: Error) { throw new Error(error.message); }`,
    "src/return-message.ts": `export function text(error: Error) { return error.message; }`,
    "src/trim-format.ts": `export function text(error: Error) { return error.message.trim(); }`,
    "src/fallback-format.ts": `export function text(error: Error) { return error.message || "Unknown error"; }`,
    "src/join-format.ts": `export function text(error: Error) { return "Error: " + error.message; }`,
    "src/field.ts": `export function check(error: Error) { return error.code === "NOT_FOUND"; }`,
    "src/tag.ts": `export function check(error: { _tag: string }) { return error._tag === "MissingError"; }`,
    "src/custom-class.ts": `class Payload { message = "x"; } export function check() { const payload = new Payload(); return payload.message === "x"; }`,
    "src/result-value.ts": `import { Result } from "better-result"; export function check() { const result = Result.ok({ message: "x" }); return result.value.message === "x"; }`,
    "src/no-guard.ts": `export function check(value: unknown, data: { message: string }) { return value instanceof Error && data.message === "x"; }`,
  })
  assert.deepEqual(results, {
    "src/data-message.ts": [],
    "src/plain-object-error.ts": [],
    "src/format.ts": [],
    "src/log.ts": [],
    "src/throw.ts": [],
    "src/return-message.ts": [],
    "src/trim-format.ts": [],
    "src/fallback-format.ts": [],
    "src/join-format.ts": [],
    "src/field.ts": [],
    "src/tag.ts": [],
    "src/custom-class.ts": [],
    "src/result-value.ts": [],
    "src/no-guard.ts": [],
  })
})

await test("rejects built-in Error subclasses but exempts locally bound user classes", () => {
  const results = lint("betterResult", {
    "src/error.ts": "export class AppError extends Error {}",
    "src/family.ts":
      "export class TypeFailure extends TypeError {} export class RangeFailure extends RangeError {} export class AggregateFailure extends AggregateError {}",
    "src/global.ts": "export class GlobalError extends globalThis.Error {}",
    "src/expression.ts": "export const Failure = class extends SyntaxError {};",
    "src/local-error.ts": `class Error { message = "local"; } export class LocalFailure extends Error {}`,
    "src/aliased-local.ts": `const TypeError = class { message = "local"; }; export class AliasedFailure extends TypeError {}`,
    "src/imported-error.ts": `import { Error } from "./domain-errors.ts"; export class ImportedFailure extends Error {}`,
    "src/param-shadow.ts": `export function make(Error: new () => object) { class LocalFailure extends Error {} return LocalFailure; }`,
    "src/plain-base.ts": `class FailureBase { message = "x"; } export class PlainFailure extends FailureBase {}`,
    "src/errors/read.error.ts": `import { TaggedError } from "better-result"; export class ReadError extends TaggedError("ReadError") {}`,
  })
  assert.deepEqual(results, {
    "src/error.ts": [SUBCLASS],
    "src/family.ts": [SUBCLASS, SUBCLASS, SUBCLASS],
    "src/global.ts": [SUBCLASS],
    "src/expression.ts": [SUBCLASS],
    "src/local-error.ts": [],
    "src/aliased-local.ts": [],
    "src/imported-error.ts": [],
    "src/param-shadow.ts": [],
    "src/plain-base.ts": [],
    "src/errors/read.error.ts": [],
  })
})

await test("places one tagged error per errors file using class names and acronyms", () => {
  const results = lint("betterResult", {
    "src/errors/order-missing.error.ts": `import { TaggedError } from "better-result"; export class OrderMissingError extends TaggedError("OrderMissingError")<{ orderId: string }> {}`,
    "src/errors/http-timeout.error.ts": `import { TaggedError as TE } from "better-result"; export class HTTPTimeoutError extends TE("HTTPTimeoutError")<{ url: string }>() {}`,
    "src/errors/order-id-missing.error.ts": `import * as better from "better-result"; export class OrderIDMissingError extends better.TaggedError("OrderIDMissingError") {}`,
    "src/errors/api-key-missing.error.ts": `import { TaggedError } from "better-result"; export class APIKeyMissingError extends TaggedError("APIKeyMissingError")<{ key: string }>() {}`,
    "src/domain/errors/not-found.error.ts": `import { TaggedError } from "better-result"; export class NotFound extends TaggedError("NotFound") {}`,
    "src/order-missing.error.ts": `import { TaggedError } from "better-result"; export class OrderMissingError extends TaggedError("OrderMissingError") {}`,
    "src/errors/order-not-found.error.ts": `import { TaggedError } from "better-result"; export class OrderMissingError extends TaggedError("OrderMissingError") {}`,
    "src/errors/order-missing.ts": `import { TaggedError } from "better-result"; export class OrderMissingError extends TaggedError("OrderMissingError") {}`,
    "src/error/order-missing.error.ts": `import { TaggedError } from "better-result"; export class OrderMissingError extends TaggedError("OrderMissingError") {}`,
    "src/errors/http.error.ts": `import { TaggedError } from "better-result"; export class HTTPTimeoutError extends TaggedError("HTTPTimeoutError") {}`,
    "src/errors/apikey-missing.error.ts": `import { TaggedError } from "better-result"; export class APIKeyMissingError extends TaggedError("APIKeyMissingError") {}`,
    "src/errors/two.error.ts": `import { TaggedError } from "better-result"; export class TwoError extends TaggedError("TwoError") {} export class ExtraError extends TaggedError("ExtraError") {}`,
    "src/errors/v2-wrong.error.ts": `import { TaggedError as TE } from "better-result"; export class ReadError extends TE("ReadError")<{ id: string }>() {}`,
    "src/unrelated.ts": `import { TaggedError } from "other-errors"; export class WrongError extends TaggedError("WrongError") {}`,
    "src/local-factory.ts": `const TaggedError = (_tag: string) => class {}; export const foo = TaggedError("Foo"); export class FooError extends TaggedError("FooError") {}`,
    "src/shadow.ts": `import { TaggedError } from "better-result"; export const factory = TaggedError; export function make(TaggedError: (tag: string) => new () => object) { class FooError extends TaggedError("FooError") {} return FooError; }`,
    "src/errors/plain.error.ts": `export class PlainError {}`,
  })
  assert.deepEqual(results, {
    "src/errors/order-missing.error.ts": [],
    "src/errors/http-timeout.error.ts": [],
    "src/errors/order-id-missing.error.ts": [],
    "src/errors/api-key-missing.error.ts": [],
    "src/domain/errors/not-found.error.ts": [],
    "src/order-missing.error.ts": [PLACEMENT],
    "src/errors/order-not-found.error.ts": [PLACEMENT],
    "src/errors/order-missing.ts": [PLACEMENT],
    "src/error/order-missing.error.ts": [PLACEMENT],
    "src/errors/http.error.ts": [PLACEMENT],
    "src/errors/apikey-missing.error.ts": [PLACEMENT],
    "src/errors/two.error.ts": [PLACEMENT],
    "src/errors/v2-wrong.error.ts": [PLACEMENT],
    "src/unrelated.ts": [],
    "src/local-factory.ts": [],
    "src/shadow.ts": [],
    "src/errors/plain.error.ts": [],
  })
})
