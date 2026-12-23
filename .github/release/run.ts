import { appendFileSync } from "node:fs"
import semanticRelease, {
  getLogger,
  resolveConfig,
  resolveEnvCi,
} from "@semantic-release/core"

const { stdout, stderr } = process
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ),
)
const cwd = process.cwd()
const envCi = resolveEnvCi({ cwd, env })
const logger = getLogger({ stdout, stderr })
const context = { cwd, env, envCi, stdout, stderr, logger }
const dryRun =
  env.GITHUB_EVENT_NAME !== "push" || env.GITHUB_REF !== "refs/heads/main"
const { options, plugins } = await resolveConfig(
  context,
  { dryRun },
  { buildPlugins: true },
)
if (!plugins)
  throw new Error("semantic-release did not load the configured plugins")

const branch = { name: envCi.branch }
const release = await semanticRelease({
  context: { ...context, options, branch, branches: [branch] },
  plugins,
})

if (!dryRun && release && env.GITHUB_OUTPUT) {
  const { gitHead, version } = release.nextRelease
  appendFileSync(env.GITHUB_OUTPUT, `commit=${gitHead}\nversion=${version}\n`)
}
