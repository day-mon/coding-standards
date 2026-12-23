import { fileURLToPath } from "node:url"
import cloudflareConfig from "@cloudflare/oxlint-config"
import type { OxlintConfig } from "oxlint"
import * as groups from "./rule-groups.ts"

function rulesFor(
  preset: keyof typeof groups,
): NonNullable<OxlintConfig["rules"]> {
  const categories = Object.values(groups[preset])
  return Object.fromEntries(
    categories.flatMap((group) => Object.entries(group)),
  )
}

export const base: OxlintConfig = {
  plugins: ["unicorn", "oxc"],
  jsPlugins: [fileURLToPath(new URL("./plugin.js", import.meta.url))],
  rules: rulesFor("base"),
}

export const typescript: OxlintConfig = {
  plugins: ["typescript"],
  overrides: [
    {
      files: ["**/*.{ts,tsx,mts,cts}"],
      rules: rulesFor("typescript"),
    },
  ],
}

export const vitest: OxlintConfig = {
  overrides: [
    {
      plugins: ["vitest"],
      files: [
        "**/*.{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
        "**/__tests__/**/*",
      ],
      rules: rulesFor("vitest"),
    },
  ],
}

export const react: OxlintConfig = {
  plugins: ["react"],
  rules: rulesFor("react"),
}

export const betterResult: OxlintConfig = {
  jsPlugins: [fileURLToPath(new URL("./result-plugin.js", import.meta.url))],
  rules: rulesFor("betterResult"),
}

export const cloudflare: typeof cloudflareConfig = {
  ...cloudflareConfig,
  categories: { ...cloudflareConfig.categories, correctness: "warn" },
  // Cloudflare's TypeScript test override also disables checks from base and typescript.
  overrides: cloudflareConfig.overrides?.filter(
    ({ rules }) => rules?.["typescript/only-throw-error"] !== "off",
  ),
}

const landminesPlugin = fileURLToPath(
  import.meta.resolve("@interfere/landmines"),
)

export const landmines: OxlintConfig = {
  jsPlugins: [landminesPlugin],
  rules: rulesFor("landmines"),
}

export const landminesStructure: OxlintConfig = {
  jsPlugins: [landminesPlugin],
  rules: rulesFor("landminesStructure"),
}
