import { fileURLToPath } from "node:url";
import { openDb } from "./db.mjs";
import { createApp } from "./app.mjs";

const db = openDb(process.env.DB_FILE ?? fileURLToPath(new URL("../data/geo.db", import.meta.url)));
const port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? "127.0.0.1";
createApp(db).listen(port, host, () => console.log(`Geo Challenge: http://${host === "0.0.0.0" ? "localhost" : host}:${port}`));
