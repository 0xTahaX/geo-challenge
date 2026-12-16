import path from "node:path";
import { importInbox } from "../src/infrastructure/sources/snapshot-tools.js";

const sourcesRoot = path.resolve("data/sources");
importInbox(sourcesRoot)
  .then((manifest) => {
    console.log(
      `Imported ${manifest.files.length} total snapshots into ${path.join(sourcesRoot, "raw")}.`,
    );
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
