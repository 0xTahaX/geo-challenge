import { build } from "esbuild";
await build({ entryPoints: ["src/main.tsx"], bundle: true, minify: true, outfile: "public/app.js",
  define: { "process.env.NODE_ENV": '"production"' }, target: "es2022", legalComments: "linked" });
