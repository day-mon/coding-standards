export const base = {
    correctness: {
        "no-async-promise-executor": "error",
        "no-unsafe-finally": "error",
        "no-useless-catch": "error",
    },
    suspicious: {
        "day-mon/no-manual-error-serialization": "error",
        "day-mon/no-regex-on-serialized-json": "error",
    },
    pedantic: {
        "day-mon/no-placeholder-arguments": "error",
        eqeqeq: ["error", "always"],
        "max-depth": ["error", 2],
        "no-else-return": "error",
        "no-promise-executor-return": "error",
        "no-throw-literal": "error",
        "unicorn/no-useless-promise-resolve-reject": "error",
    },
    style: {
        "day-mon/name-call-result": "error",
        "day-mon/named-options": "error",
        "day-mon/no-class-name-self-reference": "error",
        "day-mon/no-interpolated-log-message": "error",
        "no-nested-ternary": "error",
        "prefer-const": "error",
    },
    restriction: {
        complexity: ["error", 8],
        "day-mon/no-catch": "error",
        "day-mon/no-iife": "error",
        "day-mon/no-inline-object-assertion": "error",
        "no-console": "error",
        "no-empty": "error",
        "no-param-reassign": "error",
        "no-var": "error",
    },
};
export const typescript = {
    correctness: {
        "typescript/no-floating-promises": "error",
    },
    suspicious: {
        "typescript/no-unnecessary-type-assertion": "error",
    },
    pedantic: {
        "typescript/no-misused-promises": "error",
        "typescript/prefer-nullish-coalescing": [
            "error",
            { ignorePrimitives: { string: true } },
        ],
        "typescript/switch-exhaustiveness-check": "error",
    },
    style: {
        "typescript/consistent-type-assertions": [
            "error",
            {
                assertionStyle: "as",
                objectLiteralTypeAssertions: "never",
                arrayLiteralTypeAssertions: "never",
            },
        ],
        "typescript/consistent-type-definitions": ["error", "interface"],
        "typescript/consistent-type-imports": "error",
    },
    restriction: {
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
    },
};
export const vitest = {
    correctness: {
        "vitest/no-conditional-expect": "error",
        "vitest/no-disabled-tests": "error",
        "vitest/no-focused-tests": "error",
        "vitest/require-awaited-expect-poll": "error",
        "vitest/require-mock-type-parameters": "error",
        "vitest/valid-expect": "error",
    },
    style: {
        "vitest/consistent-each-for": ["error", { test: "for", it: "for" }],
        "vitest/consistent-test-it": [
            "error",
            { fn: "test", withinDescribe: "test" },
        ],
        "vitest/no-identical-title": "error",
        "vitest/prefer-strict-equal": "error",
    },
};
export const react = {
    correctness: {
        "react/exhaustive-deps": "error",
        "react/jsx-key": "error",
        "react/jsx-no-duplicate-props": "error",
        "react/jsx-no-undef": "error",
        "react/no-danger-with-children": "error",
        "react/no-direct-mutation-state": "error",
    },
    pedantic: {
        "react/rules-of-hooks": "error",
    },
};
export const betterResult = {
    correctness: {
        "day-mon-result/no-throw-in-result-callback": "error",
        "day-mon-result/no-truthy-result": "error",
    },
    suspicious: {
        "day-mon-result/no-error-message-matching": "error",
        "day-mon-result/no-silent-fallback": "error",
    },
    pedantic: {
        "day-mon-result/no-result-error-forwarding": "error",
    },
    style: {
        "day-mon-result/tagged-error-placement": "error",
    },
    restriction: {
        "day-mon-result/no-error-subclass": "error",
        "day-mon-result/no-throw-result-error": "error",
        "day-mon-result/no-unwrap": "error",
    },
};
export const landmines = {
    correctness: {
        "landmines/strict-msw": "error",
    },
    suspicious: {
        "landmines/no-fixed-sleep": "error",
        "landmines/no-flake-masking": "error",
        "landmines/no-test-doubles": "error",
        "landmines/no-unsignaled-poll": "error",
    },
};
export const landminesStructure = {
    restriction: {
        "landmines/colocated-tests": "error",
        "landmines/test-file-names": "error",
    },
};
