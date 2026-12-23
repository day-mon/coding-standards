import { fileURLToPath } from "node:url";
export const base = {
    plugins: ["unicorn", "oxc"],
    jsPlugins: [fileURLToPath(new URL("./plugin.js", import.meta.url))],
    rules: {
        "day-mon/name-call-result": "error",
        "day-mon/named-options": "error",
        "day-mon/no-catch": "error",
        "day-mon/no-iife": "error",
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
    },
};
