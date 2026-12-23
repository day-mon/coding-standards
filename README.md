# @day-mon/oxlint-config

Share Oxlint rules across projects without copying configuration files. Each project chooses its presets and pins its own version.

## Use it in a TypeScript project

1. Install from [npm](https://www.npmjs.com/package/@day-mon/oxlint-config) with Node 22.18+ on the 22.x line, or Node 24.11 or later.

   ```sh
   npm install -DE oxlint@1.99.0 tsrs@7.1.0 @day-mon/oxlint-config
   ```

   `-DE` saves exact versions as development dependencies. Commit `package.json` and `package-lock.json` so CI installs the same versions with `npm ci`.

2. Create `oxlint.config.mts` at the project root. If the project has an Oxlint config, merge its rules into this file first. Keep only one config in the directory.

   ```ts
   import { defineConfig } from "oxlint"
   import { base, typescript } from "@day-mon/oxlint-config"

   export default defineConfig({
     extends: [base, typescript],
   })
   ```

3. Run Oxlint from the project root. Replace `src` with your source and test directories, for example `src tests`.

   ```sh
   npx oxlint --type-aware --max-warnings 0 src
   ```

   To lint the entire project, use `--ignore-pattern '**/node_modules/**' .` instead of `src`. This excludes installed dependencies even without a `.gitignore`.

If you already install from GitHub, replace the Git specifier in `devDependencies` with the matching npm version (starting at `1.0.0`) and run `npm install` to refresh the lockfile. You can remove `--allow-git=root` if no other dependency needs it.

## Pick presets

Import any combination of these named exports. Add each one to `extends` once. No preset imports another.

| Preset | What it checks |
| --- | --- |
| `base` | JavaScript and TypeScript. Maximum complexity 8, maximum nesting depth 2, strict equality, promise handling and the custom rules below. |
| `typescript` | Type imports, interfaces, assertions, `any`, `ReturnType`, `Parameters` and type-aware checks such as floating promises. A string fallback with `\|\|` can still handle empty strings. |
| `vitest` | Test and spec files and files in `__tests__`. Prefer `test`, `test.for` and `toStrictEqual`. Reject focused tests and conditional assertions. |
| `react` | Hook usage, dependency arrays, JSX keys, duplicate props and direct state mutation. |
| `betterResult` | Result handling, error propagation, callback failures and tagged error classes. |
| `cloudflare` | [Cloudflare's preset](https://github.com/cloudflare/oxlint-config) checks unsafe values, promises, type imports and code quality. It also reports TypeScript compiler errors. |
| `landmines` | Five [Landmines](https://github.com/interfere-inc/landmines) checks for fixed sleeps, retries that mask flakes, test doubles, polling and unhandled MSW requests. |
| `landminesStructure` | Landmines' test names and colocation rules. Skip this preset if you keep tests in a separate `tests/` tree. |

For JavaScript alone, use `base` without `tsrs` or `--type-aware`.

## Rule categories

Choose [presets](src/index.ts) in `extends`. Use [the rule groups](src/rule-groups.ts) to find a rule within a preset. Categories describe why a rule exists. They aren't extra presets and don't set severity.

| Category | What it means | Example |
| --- | --- | --- |
| `correctness` | Definite mistakes or code that has no effect | `typescript/no-floating-promises` |
| `suspicious` | Likely mistakes, such as hiding a failure | `day-mon-result/no-silent-fallback` |
| `pedantic` | Stricter checks that can flag valid code | `max-depth` |
| `perf` | Avoidable work, such as copying an array on every iteration | `oxc/no-accumulating-spread` |
| `style` | Inconsistent ways to express the same idea | `day-mon/name-call-result` |
| `restriction` | Language features or APIs the project disallows | `day-mon/no-catch` |
| `nursery` | New rules still under development | `no-useless-assignment` |

The groups follow Oxlint's built-in categories and Landmines' published lists. We use the same labels for our custom rules. The `perf` and `nursery` examples come from the opt-in `cloudflare` preset, not `base`.

## Switch from `antiSlop` to `cloudflare`

The `cloudflare` export replaces `antiSlop`. It stays opt-in. Projects that use only `base` and `typescript` don't enable Cloudflare's rules.

1. If you installed `oxlint-tsgolint` for v0.2.0, remove it from `devDependencies` and replace the Git specifier for `@day-mon/oxlint-config` with `1.0.0`. Run the [install command above](#use-it-in-a-typescript-project) to upgrade Oxlint and install `tsrs`.
2. Replace `antiSlop` in your imports and `extends`. Put `cloudflare` first so later presets can override it. Set `env` and `ignorePatterns` at the root because Oxlint doesn't inherit them through `extends`.

   ```ts
   import { defineConfig } from "oxlint"
   import { base, cloudflare, typescript } from "@day-mon/oxlint-config"

   export default defineConfig({
     extends: [cloudflare, base, typescript],
     env: cloudflare.env,
     ignorePatterns: cloudflare.ignorePatterns,
   })
   ```

3. Review any `anti-slop/*` overrides. Some checks now use `quality/*`, such as `quality/no-array-filter-map`. Others, like the ban on `typeof`, no longer apply.
4. Run `npx oxlint --max-warnings 0 src`. Cloudflare enables type-aware linting and type checking automatically.

This preset keeps Oxlint's default correctness warnings and skips Cloudflare's TypeScript test exemptions. Tests still reject explicit `any`, non-null assertions and thrown strings.

## What a diagnostic looks like

Every `day-mon` and `day-mon-result` error or warning shows a correct example in the diagnostic itself. For example, `loadOrder().id` produces:

```text
day-mon(name-call-result): Name the result before reading a property. Example: const order = loadOrder(); return order.id;
```

Examples illustrate the pattern. Adapt the names and return values to your code. Oxlint and third-party plugins supply their own messages.

## Custom rules by category

`base` enables `day-mon/*`. `betterResult` enables `day-mon-result/*`. To override one rule, use its full ID, not the category.

| Category | Rule | Preferred pattern |
| --- | --- | --- |
| `correctness` | `day-mon-result/no-throw-in-result-callback` | Capture throwing operations with `Result.try` or `Result.tryPromise` inside an inline callback. |
| `correctness` | `day-mon-result/no-truthy-result` | Check `isOk()` or `isErr()` instead of testing the object. |
| `suspicious` | `day-mon/no-manual-error-serialization` | Pass the error intact: `logger.error({ err }, "read failed")`. |
| `suspicious` | `day-mon/no-regex-on-serialized-json` | Check a field directly: `expect(order.status).toBe("paid")`. |
| `suspicious` | `day-mon-result/no-error-message-matching` | Branch on a tag or typed field, not the error message. |
| `suspicious` | `day-mon-result/no-silent-fallback` | Observe the failure with `tapError` before `unwrapOr`. |
| `pedantic` | `day-mon/no-placeholder-arguments` | Use `loadOrders({ limit: 10 })` instead of skipping a positional argument with `undefined` or `{}`. |
| `pedantic` | `day-mon-result/no-result-error-forwarding` | Return the existing failure instead of rebuilding it with `Result.err`. In `Result.gen`, propagate it with `yield*`. |
| `style` | `day-mon/name-call-result` | Name the result: `const order = loadOrder(); return order.id;` |
| `style` | `day-mon/named-options` | Use one destructured object: `function load({ id, limit }: LoadOptions) { return fetchOrders(id, limit) }` |
| `style` | `day-mon/no-class-name-self-reference` | Use `this.parse(text)` inside a static method. Use the class name from instance methods. |
| `style` | `day-mon/no-interpolated-log-message` | Keep the message stable: `logger.info({ userId }, "user loaded")`. |
| `style` | `day-mon-result/tagged-error-placement` | Put one tagged error in each file. For example, put `OrderMissingError` in `errors/order-missing.error.ts`. |
| `restriction` | `day-mon/no-catch` | Handle expected failures at the boundary, for example `await load().catch(handleFailure)`. `try` with `finally` is allowed. |
| `restriction` | `day-mon/no-iife` | Declare a named function and call it separately. |
| `restriction` | `day-mon/no-inline-object-assertion` | Validate untrusted data with `UserSchema.parse(input)` rather than asserting an inline type, including one inside a generic. |
| `restriction` | `day-mon-result/no-error-subclass` | Define a `TaggedError` instead of extending a built-in `Error` class. |
| `restriction` | `day-mon-result/no-throw-result-error` | Return the failed Result instead of throwing its error. |
| `restriction` | `day-mon-result/no-unwrap` | Return the Result or handle both cases with `match`. |

### Custom rules in `base`

`day-mon/name-call-result` requires a binding before you read a property or index from a call, constructor or tagged template. It checks optional and awaited expressions too.

```ts
// Reported
const unnamedHost = new URL(input).hostname

// Allowed
const address = new URL(input)
const host = address.hostname
const labels = input.trim().split(".")
```

Destructuring, method chains and Vitest matcher chains such as `expect(value).not.toBe(null)` are allowed. The rule checks for a binding, not the quality of its name.

The logging rules recognize Pino types and the `log` and `logger` naming conventions. They check the value's type at the log call. A payload named `ApiError` doesn't count as an `Error` just because it has a `message` field.

`day-mon/named-options` flags optional inputs and signatures with more than two parameters, including interface methods, function types and constructors. Use one destructured object. In TypeScript, name the options type when fields are optional, have defaults or number more than two. The rule skips inline callbacks, typed function variables, decorated signatures and methods on classes that extend or implement another type.

If an external interface fixes the signature, exempt only its exact method in a file override:

```ts
export default defineConfig({
  extends: [base, typescript],
  overrides: [{
    files: ["src/adapters/parser.ts"],
    rules: {
      "day-mon/named-options": ["error", { externalMethods: ["Parser.parse"] }],
    },
  }],
})
```

### Custom rules in `betterResult`

The rules use the TypeScript checker bundled with `ts-morph` to identify `better-result` declarations, including re-exports and return types from other files. They follow project references from the nearest `tsconfig.json`. The consuming project must be able to resolve `better-result`. An unrelated `unwrap` method or a pending `Promise<Result>` doesn't count as a Result.

The error rules follow aliases and inheritance. They check the parsed comparison operator and distinguish standard `String` and `RegExp` methods from unrelated methods like `runner.exec(error.message)`.

## Maintain the package

1. Install the Bun version in `package.json`. Run `bun ci --ignore-scripts` and `bun run hooks` in this repository. The commit hook checks [Conventional Commits](https://www.conventionalcommits.org/).
2. Edit the TypeScript files under `src/`. Put each selected rule in one category per preset in `src/rule-groups.ts`. Use `bun run oxlint --rules --format=json` to look up built-in categories. Add passing and failing examples under `tests/`.
3. Run `bun --bun run check`. It builds the package, tests the compiled rules in temporary projects, checks types and runs type-aware Oxlint. CI also tests the committed `dist/` on Node 22 and 26 for compatibility.
4. Commit the generated `dist/` files with the source changes. Both npm and GitHub installs use the compiled JavaScript and type declarations without running a build.
5. Use a conventional PR title and squash merge. The title becomes the commit subject on `main`.

`bun run build` regenerates `dist/` without running the tests. Don't edit generated files directly.

Keep project-specific file paths and exceptions in the consuming project's config.

## Releases

Don't bump versions or create tags by hand. After checks pass on `main`, [semantic-release](https://github.com/semantic-release/semantic-release) reads the commits since the last tag and applies the largest change.

| Commit or PR title | Release |
| --- | --- |
| `fix: handle optional property reads` or `perf: cache type lookups` | Patch |
| `feat: add a logging rule` | Minor |
| `feat!: remove a preset` | Major. A `BREAKING CHANGE:` footer on a commit also works. |
| `docs: clarify setup` or `ci: update the workflow` | None |

GitHub Actions runs the semantic-release CLI on Bun. It updates `package.json`, tags the version commit and publishes the release notes on GitHub. The root package version isn't stored in `bun.lock`.

The `publish` job checks out that exact commit and publishes it to npm without installing dependencies or running package scripts. Only this job can request an OpenID Connect (OIDC) token. Pull requests and commits that don't produce a release skip publishing.

The [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) must allow `npm publish` for `day-mon/coding-standards`, workflow `release.yml`, environment `npm`. The GitHub environment allows only `main`. No npm token goes in repository secrets.

If npm publishing fails after the GitHub release succeeds, fix the cause and choose **Re-run failed jobs** in that Actions run. This reuses the release commit without creating another version.

Release dependencies have their own lockfile in `.github/release`. The CLI includes `@semantic-release/npm` by default. Bun replaces it with an empty local package so the GitHub release job doesn't install npm or load its publishing plugin.

To preview a release from `main`, run `bun ci --cwd .github/release --ignore-scripts` and `bun .github/release/node_modules/.bin/semantic-release --dry-run` from the repository root. A local preview needs Git push access and a `GITHUB_TOKEN`. On pull requests the CLI loads the config and plugins, then skips the release.
