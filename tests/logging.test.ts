import assert from "node:assert/strict"
import test from "node:test"
import { lint } from "./lint.ts"

const INTERPOLATED = "day-mon(no-interpolated-log-message)"
const MANUAL_ERROR = "day-mon(no-manual-error-serialization)"
const SERIALIZED_JSON = "day-mon(no-regex-on-serialized-json)"

await test("reports interpolated and concatenated messages on structured loggers", () => {
  assert.deepEqual(
    lint("base", {
      "src/template.ts": `export function log(id: string) { logger.info(\`user \${id} logged in\`); }`,
      "src/concat.ts": `export function log(id: string) { logger.debug("user " + id); }`,
      "src/prefix.ts": `export function log(label: string) { log.warn(label + " done"); }`,
      "src/structured.ts": `export class Service {
        logger = { error: (...args: unknown[]) => args };
        log(err: unknown, id: string) { this.logger.error({ err }, \`failed \${id}\`); }
      }`,
      "src/optional.ts": `export function log(id: string) { logger?.fatal(\`failed \${id}\`); }`,
      "src/context.ts": `export function log(id: string) { const fields = {id}; logger.info(fields, \`loaded \${id}\`); }`,
      "src/field-template.ts": `export function log(id: string) { ctx.logger.warn({ detail: \`user \${id}\` }, "user loaded"); }`,
    }),
    {
      "src/template.ts": [INTERPOLATED],
      "src/concat.ts": [INTERPOLATED],
      "src/prefix.ts": [INTERPOLATED],
      "src/structured.ts": [INTERPOLATED],
      "src/optional.ts": [INTERPOLATED],
      "src/context.ts": [INTERPOLATED],
      "src/field-template.ts": [],
    },
  )
})

await test("keeps static messages, structured fields and other receivers valid", () => {
  assert.deepEqual(
    lint("base", {
      "src/fields.ts": `export function log(userId: string) { logger.info({ userId }, "user loaded"); }`,
      "src/static.ts": `export function log() { logger.debug("cache warmed"); }`,
      "src/template.ts":
        "export function log() { logger.warn(`cache warmed`); }",
      "src/field.ts": `export function log(id: string) { this.logger.info({ detail: \`user \${id}\` }, "user loaded"); }`,
      "src/static-concat.ts": `export function log() { log.info("user " + "loaded"); }`,
      "src/identifier.ts": `export function log(message: string) { logger.error({ detail: message }, message); }`,
      "src/other.ts": `export function log(id: string) { analytics.info(\`user \${id}\`); }`,
      "src/static-branch.ts": `export function log(flag: boolean) { logger.info(flag ? "ready" : "waiting"); }`,
    }),
    {
      "src/fields.ts": [],
      "src/static.ts": [],
      "src/template.ts": [],
      "src/field.ts": [],
      "src/static-concat.ts": [],
      "src/identifier.ts": [],
      "src/other.ts": [],
      "src/static-branch.ts": [],
    },
  )
})

await test("reports manual error messages, stacks, stringification and formatting", () => {
  assert.deepEqual(
    lint("base", {
      "src/message.ts": `const err = new Error("boom"); logger.error(err.message);`,
      "src/field-message.ts": `const err = new Error("boom"); logger.warn({ message: err.message }, "request failed");`,
      "src/stack.ts": `const err = new Error("boom"); logger.error({ stack: err.stack }, "request failed");`,
      "src/string.ts": `const err = new Error("boom"); logger.error(String(err));`,
      "src/json.ts": `const err = new Error("boom"); logger.error(JSON.stringify(err));`,
      "src/toString.ts": `const err = new Error("boom"); logger.error(err.toString());`,
      "src/concat-stack.ts": `const err = new Error("boom"); logger.error({ detail: "failed: " + err.stack }, "request failed");`,
      "src/template-error.ts": `const err = new Error("boom"); logger.error({ detail: \`failed: \${err}\` }, "request failed");`,
      "src/inspect.ts": `const err = new Error("boom"); logger.error({ detail: util.inspect(err) }, "request failed");`,
      "src/failure.ts": `const failure = new Error("boom"); logger.error(failure.message);`,
      "src/typed.ts": `export function report(err: Error) { logger.error(err.message); }`,
      "src/typed-other.ts": `export function report(problem: Error) { logger.warn(problem.message); }`,
    }),
    {
      "src/message.ts": [MANUAL_ERROR],
      "src/field-message.ts": [MANUAL_ERROR],
      "src/stack.ts": [MANUAL_ERROR],
      "src/string.ts": [MANUAL_ERROR],
      "src/json.ts": [MANUAL_ERROR],
      "src/toString.ts": [MANUAL_ERROR],
      "src/concat-stack.ts": [MANUAL_ERROR],
      "src/template-error.ts": [MANUAL_ERROR],
      "src/inspect.ts": [MANUAL_ERROR],
      "src/failure.ts": [MANUAL_ERROR],
      "src/typed.ts": [MANUAL_ERROR],
      "src/typed-other.ts": [MANUAL_ERROR],
    },
  )
})

await test("recognizes caught errors regardless of their name", () => {
  assert.deepEqual(
    lint("base", {
      "src/catch.ts": `export function run() {
        try { work(); } catch (problem) { logger.error(problem.message); }
      }`,
    }),
    {
      "src/catch.ts": ["day-mon(no-catch)", MANUAL_ERROR],
    },
  )
})

await test("keeps whole error fields and unrelated message properties valid", () => {
  assert.deepEqual(
    lint("base", {
      "src/error-object.ts": `const err = new Error("boom"); logger.error({ err }, "request failed");`,
      "src/error-argument.ts": `const err = new Error("boom"); logger.error(err);`,
      "src/error-field.ts": `const err = new Error("boom"); logger.error({ error: err }, "request failed");`,
      "src/unrelated.ts": `const response = { message: "ok" }; logger.info({ message: response.message }, "loaded");`,
      "src/unrelated-direct.ts": `const response = { message: "ok" }; logger.info(response.message);`,
      "src/plain-error.ts": `const error = { message: "not an error" }; logger.info(error.message);`,
      "src/typed-payload.ts": `export function show(error: {message: string}) { logger.info(error.message); }`,
      "src/error-fields.ts": `const err = new Error("boom"); logger.error({ code: err.code, name: err.name }, "request failed");`,
      "src/payload-stringify.ts": `const payload = { message: "ok" }; logger.info({ payload: JSON.stringify(payload) }, "loaded");`,
      "src/payload-string.ts": `const response = { message: "ok" }; logger.info({ message: String(response.message) }, "loaded");`,
      "src/payload-template.ts": `const response = { message: "ok" }; logger.info({ detail: \`\${response.message}\` }, "loaded");`,
    }),
    {
      "src/error-object.ts": [],
      "src/error-argument.ts": [],
      "src/error-field.ts": [],
      "src/unrelated.ts": [],
      "src/unrelated-direct.ts": [],
      "src/plain-error.ts": [],
      "src/typed-payload.ts": [],
      "src/error-fields.ts": [],
      "src/payload-stringify.ts": [],
      "src/payload-string.ts": [],
      "src/payload-template.ts": [],
    },
  )
})

await test("reports regex tests and matches on serialized JSON and const aliases", () => {
  assert.deepEqual(
    lint("base", {
      "src/direct-test.ts": `export function check(payload: unknown) { return /"ok":true/.test(JSON.stringify(payload)); }`,
      "src/alias-test.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return /"ok":true/.test(json); }`,
      "src/alias-chain.ts": `export function check(payload: unknown) {
        const raw = JSON.stringify(payload);
        const json = raw;
        return json.match(/"ok":true/);
      }`,
      "src/match-all.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return Array.from(json.matchAll(/"id":\\d+/g)); }`,
      "src/search.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return json.search(/"id":/) >= 0; }`,
      "src/exec.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return /"id"/.exec(json); }`,
      "src/regex-alias.ts": `export function check(payload: unknown) {
        const json = JSON.stringify(payload);
        const pattern = /"ok"/;
        return pattern.test(json);
      }`,
      "src/regex-constructor.ts": `export function check(payload: unknown) {
        const json = JSON.stringify(payload);
        const pattern = new RegExp('"ok"');
        return pattern.test(json);
      }`,
      "src/expect-direct.ts": `import { expect } from "vitest";
        export function check(payload: unknown) { expect(JSON.stringify(payload)).toMatch(/"ok":true/); }`,
      "src/expect-alias.ts": `import { expect } from "vitest";
        export function check(payload: unknown) { const json = JSON.stringify(payload); expect(json).toMatch(/"ok"/); }`,
      "src/expect-negated.ts": `import { expect } from "vitest";
        export function check(payload: unknown) { const json = JSON.stringify(payload); expect(json).not.toMatch(/"ok"/); }`,
      "src/expect-pattern.ts": `import { expect } from "vitest";
        export function check(payload: unknown) {
          const json = JSON.stringify(payload);
          const pattern = /"ok"/;
          expect(json).toMatch(pattern);
        }`,
      "src/assert-match.ts": `import assert from "node:assert/strict";
        export function check(payload: unknown) { const json = JSON.stringify(payload); assert.match(json, /"ok"/); }`,
      "src/assert-not-match.ts": `import assert from "node:assert/strict";
        export function check(payload: unknown) { assert.doesNotMatch(JSON.stringify(payload), /"ok"/); }`,
    }),
    {
      "src/direct-test.ts": [SERIALIZED_JSON],
      "src/alias-test.ts": [SERIALIZED_JSON],
      "src/alias-chain.ts": [SERIALIZED_JSON],
      "src/match-all.ts": [SERIALIZED_JSON],
      "src/search.ts": [SERIALIZED_JSON],
      "src/exec.ts": [SERIALIZED_JSON],
      "src/regex-alias.ts": [SERIALIZED_JSON],
      "src/regex-constructor.ts": [SERIALIZED_JSON],
      "src/expect-direct.ts": [SERIALIZED_JSON],
      "src/expect-alias.ts": [SERIALIZED_JSON],
      "src/expect-negated.ts": [SERIALIZED_JSON],
      "src/expect-pattern.ts": [SERIALIZED_JSON],
      "src/assert-match.ts": [SERIALIZED_JSON],
      "src/assert-not-match.ts": [SERIALIZED_JSON],
    },
  )
})

await test("keeps plain string checks and shadowed JSON valid", () => {
  assert.deepEqual(
    lint("base", {
      "src/includes.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return json.includes('"ok":true'); }`,
      "src/index-of.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return json.indexOf('"ok"') >= 0; }`,
      "src/starts-with.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return json.startsWith("{"); }`,
      "src/to-contain.ts": `import { expect } from "vitest";
        export function check(payload: unknown) { const json = JSON.stringify(payload); expect(json).toContain('"ok":true'); }`,
      "src/to-match-string.ts": `import { expect } from "vitest";
        export function check(payload: unknown) { const json = JSON.stringify(payload); expect(json).toMatch("ok"); }`,
      "src/plain-test.ts": `export function check() { return /"ok"/.test('{"ok":true}'); }`,
      "src/plain-alias.ts": `export function check() { const json = '{"ok":true}'; return /"ok"/.test(json); }`,
      "src/parameter.ts": `export function check(json: string) { return /"ok"/.test(json); }`,
      "src/shadow-direct.ts": `export function check(JSON: { stringify(value: unknown): string }, payload: unknown) {
        return /"ok"/.test(JSON.stringify(payload));
      }`,
      "src/shadow-alias.ts": `export function check(JSON: { stringify(value: unknown): string }, payload: unknown) {
        const json = JSON.stringify(payload);
        return /"ok"/.test(json);
      }`,
      "src/shadow-local.ts": `const JSON = { stringify: (value: unknown) => String(value) };
        export function check(payload: unknown) { return /"ok"/.test(JSON.stringify(payload)); }`,
      "src/replace.ts": `export function check(payload: unknown) { const json = JSON.stringify(payload); return json.replace(/"ok"/g, ""); }`,
    }),
    {
      "src/includes.ts": [],
      "src/index-of.ts": [],
      "src/starts-with.ts": [],
      "src/to-contain.ts": [],
      "src/to-match-string.ts": [],
      "src/plain-test.ts": [],
      "src/plain-alias.ts": [],
      "src/parameter.ts": [],
      "src/shadow-direct.ts": [],
      "src/shadow-alias.ts": [],
      "src/shadow-local.ts": [],
      "src/replace.ts": [],
    },
  )
})
