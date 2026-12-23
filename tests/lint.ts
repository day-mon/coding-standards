import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, relative, resolve } from "node:path"
import { after } from "node:test"
import type * as presets from "@day-mon/oxlint-config"
import type { OxlintConfig } from "oxlint"

const root = resolve(import.meta.dirname, "..")
const OXLINT_CLI = join(root, "node_modules/oxlint/bin/oxlint")

type Preset = keyof typeof presets

interface ConsumerConfig {
  preset: Preset | Preset[]
  overrides?: OxlintConfig["overrides"]
  tsconfigs?: Record<string, object>
}

interface Finding {
  filename: string
  code: string
  severity: string
  message: string
}

interface Report {
  diagnostics: Finding[]
  number_of_files: number
}

function temporaryDirectory(): string {
  const cwd = mkdtempSync(join(tmpdir(), "oxlint-presets-"))
  after(() => rmSync(cwd, { recursive: true, force: true }))
  return cwd
}

export function ruleCatalog(): unknown {
  // Bun on Linux can truncate the Oxlint catalog when stdout is a pipe.
  const path = join(temporaryDirectory(), "rules.json")
  const output = openSync(path, "w")
  try {
    execFileSync(process.execPath, [OXLINT_CLI, "--rules", "--format=json"], {
      stdio: ["ignore", output, "pipe"],
    })
  } finally {
    closeSync(output)
  }
  const json = readFileSync(path, "utf8")
  return JSON.parse(json)
}

function consumer(config: Preset | Preset[] | ConsumerConfig) {
  const {
    preset,
    overrides = [],
    tsconfigs,
  } = typeof config === "string" || Array.isArray(config)
    ? { preset: config }
    : config
  const cwd = temporaryDirectory()
  const scope = join(cwd, "node_modules/@day-mon")
  mkdirSync(scope, { recursive: true })
  symlinkSync(root, join(scope, "oxlint-config"), "junction")
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module" }))
  if (preset.includes("betterResult")) {
    symlinkSync(
      join(root, "node_modules/better-result"),
      join(cwd, "node_modules/better-result"),
      "junction",
    )
  }
  const names = [preset].flat().join(", ")
  const projectSettings = preset.includes("cloudflare")
    ? "env: cloudflare.env, ignorePatterns: cloudflare.ignorePatterns,"
    : ""
  writeFileSync(
    join(cwd, "oxlint.config.mts"),
    `
    import { ${names} } from "@day-mon/oxlint-config";
    export default { extends: [${names}], ${projectSettings} overrides: ${JSON.stringify(overrides)} };
  `,
  )
  const projects = tsconfigs ?? {
    "tsconfig.json": {
      compilerOptions: {
        target: "ES2023",
        module: "NodeNext",
        jsx: "preserve",
        strict: true,
        noEmit: true,
      },
    },
  }
  for (const [file, project] of Object.entries(projects))
    writeFileSync(join(cwd, file), JSON.stringify(project))
  return { cwd, preset }
}

export function diagnostics(
  config: Preset | Preset[] | ConsumerConfig,
  files: Record<string, string>,
): Finding[] {
  const { cwd, preset } = consumer(config)
  for (const [path, source] of Object.entries(files)) {
    const file = join(cwd, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, source)
  }
  const paths = Object.keys(files)
  const args = [OXLINT_CLI, "--format=json", "--threads=1", ...paths]
  if (preset.includes("typescript")) args.push("--type-aware")
  const bin = join(root, "node_modules/.bin")
  const run = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` },
  })
  assert.ok(run.status === 0 || run.status === 1, run.stderr || run.stdout)
  assert.ok(run.stdout.startsWith("{"), run.stderr || run.stdout)
  const report: Report = JSON.parse(run.stdout)
  assert.equal(report.number_of_files, paths.length, run.stdout)
  return report.diagnostics.map((finding) => ({
    ...finding,
    filename: relative(cwd, resolve(cwd, finding.filename)),
  }))
}

export function lint(
  config: Preset | Preset[] | ConsumerConfig,
  files: Record<string, string>,
): Record<string, string[]> {
  const findings: Record<string, string[]> = {}
  for (const path of Object.keys(files)) findings[path] = []
  for (const { filename, code, message } of diagnostics(config, files)) {
    if (code.startsWith("day-mon(") || code.startsWith("day-mon-result(")) {
      assert.ok(message.includes("Example: "), `${code}: ${message}`)
    }
    findings[filename].push(code)
  }
  for (const codes of Object.values(findings)) codes.sort()
  return findings
}
