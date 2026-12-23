import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, relative, resolve } from "node:path"
import { after } from "node:test"

const root = resolve(import.meta.dirname, "..")
const cli = join(root, "node_modules/oxlint/bin/oxlint")

/**
 * @typedef {keyof typeof import("@day-mon/oxlint-config")} Preset
 * @typedef {{ diagnostics: {filename: string, code: string}[], number_of_files: number }} Report
 */

/**
 * @param {Preset | Preset[]} preset
 * @param {Record<string, string>} files
 * @returns {Record<string, string[]>}
 */
export function lint(preset, files) {
  const cwd = mkdtempSync(join(tmpdir(), "oxlint-presets-"))
  after(() => rmSync(cwd, { recursive: true, force: true }))
  const scope = join(cwd, "node_modules/@day-mon")
  mkdirSync(scope, { recursive: true })
  symlinkSync(root, join(scope, "oxlint-config"), "junction")
  const names = [preset].flat().join(", ")
  writeFileSync(
    join(cwd, "oxlint.config.mts"),
    `
    import { ${names} } from "@day-mon/oxlint-config";
    export default { extends: [${names}] };
  `,
  )
  writeFileSync(
    join(cwd, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { target: "ES2023", strict: true, noEmit: true },
    }),
  )
  /** @type {Record<string, string[]>} */
  const findings = {}
  for (const [path, source] of Object.entries(files)) {
    const file = join(cwd, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, source)
    findings[path] = []
  }
  const paths = Object.keys(files)
  const args = [cli, "--format=json", "--threads=1", ...paths]
  if (preset.includes("typescript")) args.push("--type-aware")
  const bin = join(root, "node_modules/.bin")
  const run = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` },
  })
  assert.ok(run.status === 0 || run.status === 1, run.stderr || run.stdout)
  assert.ok(run.stdout.startsWith("{"), run.stderr || run.stdout)
  /** @type {Report} */
  const report = JSON.parse(run.stdout)
  assert.equal(report.number_of_files, paths.length, run.stdout)
  for (const { filename, code } of report.diagnostics) {
    const path = relative(cwd, resolve(cwd, filename))
    findings[path].push(code)
  }
  for (const codes of Object.values(findings)) codes.sort()
  return findings
}
