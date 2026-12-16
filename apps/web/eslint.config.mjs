import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: [
      "src/app/**",
      "src/application/**",
      "src/infrastructure/**",
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.spec.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/infrastructure",
              message:
                "Import infrastructure only from composition roots or tests.",
            },
            {
              name: "infrastructure",
              message:
                "Import infrastructure only from composition roots or tests.",
            },
          ],
          patterns: [
            {
              group: [
                "@/infrastructure/**",
                "**/infrastructure/**",
                "../infrastructure/**",
                "./infrastructure/**",
              ],
              message:
                "Import infrastructure only from composition roots or tests.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/application/**/*.ts", "src/application/**/*.tsx"],
    ignores: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react",
              message: "Application use cases must remain framework-free.",
            },
            {
              name: "react-dom",
              message: "Application use cases must remain framework-free.",
            },
            {
              name: "next",
              message: "Application use cases must remain framework-free.",
            },
            {
              name: "dexie",
              message: "Application use cases depend only on domain ports.",
            },
            {
              name: "fake-indexeddb",
              message: "Application use cases depend only on domain ports.",
            },
            {
              name: "fs",
              message:
                "Application use cases must not perform infrastructure I/O.",
            },
            {
              name: "path",
              message:
                "Application use cases must not perform infrastructure I/O.",
            },
          ],
          patterns: [
            {
              group: [
                "react/**",
                "react-dom/**",
                "next/**",
                "node:*",
                "@playwright/**",
                "playwright/**",
                "jsdom",
                "happy-dom",
                "@/infrastructure/**",
                "**/infrastructure/**",
                "../infrastructure/**",
                "@/ui/**",
                "**/ui/**",
                "**/*.client",
                "**/*.browser",
              ],
              message:
                "Application use cases may depend only on domain modules and ports.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "navigator",
        "localStorage",
        "sessionStorage",
        "indexedDB",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "Worker",
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react",
              message: "The domain layer must be framework-free.",
            },
            {
              name: "react-dom",
              message: "The domain layer must be framework-free.",
            },
            {
              name: "next",
              message: "The domain layer must be framework-free.",
            },
            { name: "fs", message: "The domain layer must not perform I/O." },
            {
              name: "path",
              message:
                "The domain layer must not depend on Node infrastructure.",
            },
          ],
          patterns: [
            {
              group: [
                "react/**",
                "react-dom/**",
                "next/**",
                "@playwright/**",
                "playwright/**",
                "jsdom",
                "happy-dom",
                "node:*",
                "fs/**",
                "path/**",
                "@/application/**",
                "@/infrastructure/**",
                "@/ui/**",
                "**/application/**",
                "**/infrastructure/**",
                "**/ui/**",
              ],
              message:
                "Domain modules may import only domain or pure shared code.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "navigator",
        "localStorage",
        "sessionStorage",
        "indexedDB",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "setTimeout",
        "setInterval",
        "process",
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
]);
