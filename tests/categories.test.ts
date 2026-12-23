import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import test from "node:test"
import * as presets from "@day-mon/oxlint-config"
import plugin from "@day-mon/oxlint-config/plugin"
import resultPlugin from "@day-mon/oxlint-config/result-plugin"
import correctness from "@interfere/landmines/configs/correctness.json" with { type: "json" }
import restriction from "@interfere/landmines/configs/restriction.json" with { type: "json" }
import suspicious from "@interfere/landmines/configs/suspicious.json" with { type: "json" }
import { z } from "zod"
import * as groups from "../dist/rule-groups.js"
import { OXLINT_CLI } from "./lint.ts"

const { cloudflare, ...explicit } = presets
const selected = Object.entries(groups).flatMap(([preset, categories]) =>
  Object.entries(categories).flatMap(([category, rules]) =>
    Object.keys(rules).map((id) => ({ preset, category, id })),
  ),
)

await test("keeps categories private and preserves the default correctness warnings", () => {
  assert.deepEqual(
    Object.keys(explicit).toSorted(),
    Object.keys(groups).toSorted(),
  )
  assert.ok(Object.values(explicit).every((preset) => !preset.categories))
  assert.deepEqual(cloudflare.categories, { correctness: "warn" })
})

await test("each explicit rule belongs to one category in its own preset", () => {
  const enabled = Object.entries(explicit).flatMap(([name, preset]) =>
    [preset, ...(preset.overrides ?? [])].flatMap((scope) =>
      Object.keys(scope.rules ?? {}).map((id) => `${name}:${id}`),
    ),
  )
  const grouped = selected.map(({ preset, id }) => `${preset}:${id}`)
  assert.deepEqual(grouped.toSorted(), enabled.toSorted())
})

function oxlintCategories(): Map<string, string> {
  const output = execFileSync(
    process.execPath,
    [OXLINT_CLI, "--rules", "--format=json"],
    { encoding: "utf8" },
  )
  const rule = z.object({
    scope: z.string(),
    value: z.string(),
    category: z.string(),
  })
  const catalog = z.array(rule).parse(JSON.parse(output))
  return new Map(
    catalog.map(({ scope, value, category }) => [
      scope === "eslint" ? value : `${scope}/${value}`,
      category,
    ]),
  )
}

await test("uses the categories published by Oxlint and Landmines", () => {
  const landmines = Object.entries({
    correctness,
    restriction,
    suspicious,
  }).flatMap(([category, { rules }]) =>
    Object.keys(rules).map((id) => [id, category] as const),
  )
  const published = new Map([...oxlintCategories(), ...landmines])
  const custom = new Set(
    [plugin, resultPlugin].flatMap(({ meta, rules }) =>
      Object.keys(rules).map((id) => `${meta?.name}/${id}`),
    ),
  )
  const mismatches = selected.filter(
    ({ id, category }) => !custom.has(id) && published.get(id) !== category,
  )
  assert.deepEqual(mismatches, [])
})
