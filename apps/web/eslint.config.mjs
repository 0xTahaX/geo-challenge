import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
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
