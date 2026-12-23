import { fileURLToPath } from "node:url";
export const base = {
    plugins: ["unicorn", "oxc"],
    jsPlugins: [fileURLToPath(new URL("./plugin.js", import.meta.url))],
    rules: {
        "day-mon/name-call-result": "error",
        "day-mon/named-options": "error",
        "day-mon/no-catch": "error",
        "day-mon/no-iife": "error",
        "day-mon/no-class-name-self-reference": "error",
        "day-mon/no-inline-object-assertion": "error",
        "day-mon/no-placeholder-arguments": "error",
        "day-mon/no-interpolated-log-message": "error",
        "day-mon/no-manual-error-serialization": "error",
        "day-mon/no-regex-on-serialized-json": "error",
        complexity: ["error", 8],
        "max-depth": ["error", 2],
        eqeqeq: ["error", "always"],
        "prefer-const": "error",
        "no-var": "error",
        "no-console": "error",
        "no-empty": "error",
        "no-else-return": "error",
        "no-nested-ternary": "error",
        "no-param-reassign": "error",
        "no-throw-literal": "error",
        "no-useless-catch": "error",
        "no-unsafe-finally": "error",
        "no-async-promise-executor": "error",
        "no-promise-executor-return": "error",
        "unicorn/no-useless-promise-resolve-reject": "error",
    },
};
export const typescript = {
    plugins: ["typescript"],
    overrides: [
        {
            files: ["**/*.{ts,tsx,mts,cts}"],
            rules: {
                "typescript/consistent-type-imports": "error",
                "typescript/consistent-type-definitions": ["error", "interface"],
                "typescript/consistent-type-assertions": [
                    "error",
                    {
                        assertionStyle: "as",
                        objectLiteralTypeAssertions: "never",
                        arrayLiteralTypeAssertions: "never",
                    },
                ],
                "typescript/no-explicit-any": "error",
                "typescript/no-non-null-assertion": "error",
                "typescript/no-restricted-types": [
                    "error",
                    {
                        types: {
                            ReturnType: "Import the return type or name the contract.",
                            Parameters: "Import the parameter type or name the contract.",
                        },
                    },
                ],
                "typescript/no-floating-promises": "error",
                "typescript/no-misused-promises": "error",
                "typescript/no-unnecessary-type-assertion": "error",
                "typescript/switch-exhaustiveness-check": "error",
                "typescript/prefer-nullish-coalescing": [
                    "error",
                    {
                        ignorePrimitives: { string: true },
                    },
                ],
            },
        },
    ],
};
export const vitest = {
    overrides: [
        {
            plugins: ["vitest"],
            files: [
                "**/*.{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
                "**/__tests__/**/*",
            ],
            rules: {
                "vitest/consistent-test-it": [
                    "error",
                    { fn: "test", withinDescribe: "test" },
                ],
                "vitest/consistent-each-for": ["error", { test: "for", it: "for" }],
                "vitest/no-conditional-expect": "error",
                "vitest/no-disabled-tests": "error",
                "vitest/no-focused-tests": "error",
                "vitest/no-identical-title": "error",
                "vitest/prefer-strict-equal": "error",
                "vitest/require-awaited-expect-poll": "error",
                "vitest/require-mock-type-parameters": "error",
                "vitest/valid-expect": "error",
            },
        },
    ],
};
export const react = {
    plugins: ["react"],
    rules: {
        "react/rules-of-hooks": "error",
        "react/exhaustive-deps": "error",
        "react/jsx-key": "error",
        "react/jsx-no-duplicate-props": "error",
        "react/jsx-no-undef": "error",
        "react/no-danger-with-children": "error",
        "react/no-direct-mutation-state": "error",
    },
};
export const betterResult = {
    jsPlugins: [fileURLToPath(new URL("./result-plugin.js", import.meta.url))],
    rules: {
        "day-mon-result/no-unwrap": "error",
        "day-mon-result/no-silent-fallback": "error",
        "day-mon-result/no-truthy-result": "error",
        "day-mon-result/no-error-message-matching": "error",
        "day-mon-result/no-error-subclass": "error",
        "day-mon-result/tagged-error-placement": "error",
        "day-mon-result/no-throw-result-error": "error",
        "day-mon-result/no-result-error-forwarding": "error",
        "day-mon-result/no-throw-in-result-callback": "error",
    },
};
export const antiSlop = {
    plugins: ["oxc"],
    jsPlugins: [
        fileURLToPath(import.meta.resolve("@aranlucas/oxlint-plugin-anti-slop")),
    ],
    rules: {
        "oxc/no-accumulating-spread": "error",
        "anti-slop/no-array-filter-map": "error",
        "anti-slop/no-chained-type-assertions": "error",
        "anti-slop/no-conditional-empty-object-spread": "error",
        "anti-slop/no-known-value-widening": "error",
        "anti-slop/no-module-mocking": "error",
        "anti-slop/no-object-parameters": "error",
        "anti-slop/no-reduce-accumulator-copy": "error",
        "anti-slop/no-reflect-apply": "error",
        "anti-slop/no-reflect-get": "error",
        "anti-slop/no-runtime-typeof": "error",
        "anti-slop/no-shape-in-symbol-names": "error",
        "anti-slop/no-unknown-parameters": "error",
        "anti-slop/no-unknown-returns": "error",
        "anti-slop/no-unknown-type-aliases": "error",
        "anti-slop/no-unsafe-dictionary-type": "error",
        "anti-slop/no-widen-then-assert": "error",
        "anti-slop/require-safety-comment-for-type-assertion": "error",
    },
};
const landminesPlugin = fileURLToPath(import.meta.resolve("@interfere/landmines"));
export const landmines = {
    jsPlugins: [landminesPlugin],
    rules: {
        "landmines/no-fixed-sleep": "error",
        "landmines/no-flake-masking": "error",
        "landmines/no-test-doubles": "error",
        "landmines/no-unsignaled-poll": "error",
        "landmines/strict-msw": "error",
    },
};
export const landminesStructure = {
    jsPlugins: [landminesPlugin],
    rules: {
        "landmines/colocated-tests": "error",
        "landmines/test-file-names": "error",
    },
};
