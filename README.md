# @day-mon/oxlint-config

Share Oxlint rules across projects without copying configuration files. Each project chooses its presets and pins its own version.

## Use it in a TypeScript project

1. Install from GitHub with Node 22.18 or later. This package isn't published to npm.

   ```sh
   npm install -DE --allow-git=root oxlint@1.81.0 oxlint-tsgolint@7.0.2001 'github:day-mon/coding-standards#v0.1.1'
   ```

   npm 12 blocks Git dependencies by default. `--allow-git=root` permits direct Git dependencies for this command. Omit the flag on older npm versions.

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

Commit `package.json`, your lockfile and the config. On npm 12, use `npm ci --allow-git=root` in CI. Review the lockfile's resolved commit when you change tags. You can also replace the tag with a full commit SHA.

## Pick presets

Import any combination of these named exports. Add each one to `extends` once. No preset imports another.

| Preset | What it checks |
| --- | --- |
| `base` | JavaScript and TypeScript. Maximum complexity 8, maximum nesting depth 2, strict equality, promise handling and the custom rules below. |
| `typescript` | Type imports, interfaces, assertions, `any`, `ReturnType`, `Parameters` and type-aware checks such as floating promises. A string fallback with `\|\|` can still handle empty strings. |
| `vitest` | Test and spec files and files in `__tests__`. Prefer `test`, `test.for` and `toStrictEqual`. Reject focused tests and conditional assertions. |
| `react` | Hook usage, dependency arrays, JSX keys, duplicate props and direct state mutation. |
| `betterResult` | Unchecked `unwrap`, silent `unwrapOr` and checking a Result object as a boolean. |

For JavaScript alone, use `base` without `oxlint-tsgolint` or `--type-aware`. The [preset definitions](src/index.ts) list every explicit rule. Oxlint also enables its default correctness checks.

## Custom rules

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

`day-mon/named-options` flags functions with optional inputs or more than two parameters. Use one destructured object with a named interface. The rule skips inline callbacks, typed function variables, decorated signatures and methods on classes that extend or implement another type.

`day-mon/no-catch` rejects catch blocks but permits `try` with `finally`. `day-mon/no-iife` rejects immediately invoked function expressions.

The `betterResult` rules follow direct imports from `better-result`, local `const` aliases and common method chains. They don't use the TypeScript compiler to infer arbitrary return types across files.

| Rule | Preferred pattern |
| --- | --- |
| `day-mon-result/no-unwrap` | Return the Result or handle both cases with `match`. |
| `day-mon-result/no-silent-fallback` | Observe the failure with `tapError` before `unwrapOr`. |
| `day-mon-result/no-truthy-result` | Check `isOk()` or `isErr()` instead of testing the object. |

## Maintain the package

1. Run `npm ci` in this repository.
2. Edit the TypeScript files under `src/`. Add passing and failing examples under `tests/`.
3. Run `npm run check`. It builds the package, tests the compiled rules in temporary projects, checks types and runs type-aware Oxlint.
4. Commit the generated `dist/` files with the source changes. GitHub installs use the compiled JavaScript and type declarations without running a build.

`npm run build` regenerates `dist/` without running the tests. Don't edit generated files directly.

Keep project-specific file paths and exceptions in the consuming project's config. Tag a new version when the checks pass. Existing projects keep their previous rules until they update.
