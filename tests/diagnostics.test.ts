import assert from "node:assert/strict"
import test from "node:test"
import plugin from "@day-mon/oxlint-config/plugin"
import resultPlugin from "@day-mon/oxlint-config/result-plugin"
import { diagnostics, lint } from "./lint.ts"

await test("every custom rule shows a concrete example in CLI output", () => {
  const findings = diagnostics(["base", "betterResult"], {
    "src/cases.ts": `import {Result, TaggedError} from "better-result";
      export class MissingError extends TaggedError("MissingError") {}
      export class ReadError extends Error { static create() { return new ReadError(); } }
      export function read(id?: string) {
        try { load(undefined, id); } catch (err) {
          logger.error(err.message);
          if (err.message === "missing") return;
        }
        logger.info("loaded " + id);
        const order = loadOrder().id as {name:string};
        if (/paid/.test(JSON.stringify(order))) return (() => id)();
        const result = Result.try(() => loadOrder());
        if (result) result.unwrap();
        result.unwrapOr(0);
        result.map(() => { throw new Error(); });
        if (result.isErr()) throw result.error;
        if (result.isErr()) return Result.err(result.error);
      }`,
  })
  const rules = [plugin, resultPlugin].flatMap(({ meta, rules }) =>
    Object.keys(rules).map((rule) => `${meta?.name}(${rule})`),
  )
  const examples = findings.filter(({ message }) => {
    const [, example] = message.split("Example: ")
    return example?.trim()
  })
  assert.deepEqual(
    examples.map(({ code }) => code).toSorted(),
    rules.toSorted(),
  )
  const placement = examples.find(
    ({ code }) => code === "day-mon-result(tagged-error-placement)",
  )
  assert.ok(placement?.message.includes("errors/missing.error.ts"))
})

await test("shows a working example at both error and warning severity", () => {
  const findings = diagnostics(
    {
      preset: "base",
      overrides: [
        { files: ["warn.ts"], rules: { "day-mon/name-call-result": "warn" } },
      ],
    },
    {
      "warn.ts": "export const id = loadOrder().id;",
      "error.ts": "export const id = loadOrder().id;",
    },
  )
  const message =
    "Name the result before reading a property. Example: const order = loadOrder(); return order.id;"
  const reports = findings.map(({ severity, message }) => ({
    severity,
    message,
  }))
  assert.deepEqual(
    reports.toSorted((a, b) => a.severity.localeCompare(b.severity)),
    [
      { severity: "error", message },
      { severity: "warning", message },
    ],
  )
  const [first] = reports
  const [, example] = first.message.split("Example: ")
  assert.deepEqual(
    lint("base", { "fixed.ts": `export function getId() { ${example} }` }),
    {
      "fixed.ts": [],
    },
  )
})
