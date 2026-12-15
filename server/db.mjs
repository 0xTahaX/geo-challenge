import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const geo = JSON.parse(readFileSync(new URL("../data/geo.json", import.meta.url), "utf8"));
export const TYPES = {
  locate: "شناسایی کشور روی نقشه", capital: "چالش پایتخت", flag: "چالش پرچم",
  border: "چالش همسایه‌ها", knowledge: "دانش جغرافیا",
};
// Flags whose current official version is disputed are left out of the quiz.
const NO_FLAG_QUESTION = new Set(["AF"]);

export function openDb(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
    display_name TEXT NOT NULL, grade INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS questions(id TEXT PRIMARY KEY, type TEXT NOT NULL, continent TEXT NOT NULL, topic TEXT NOT NULL,
    level INTEGER NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), topic TEXT NOT NULL,
    finished INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS answers(id INTEGER PRIMARY KEY, attempt_id INTEGER NOT NULL REFERENCES attempts(id),
    position INTEGER NOT NULL, question_id TEXT NOT NULL REFERENCES questions(id), correct_value TEXT NOT NULL,
    options TEXT, given TEXT, correct INTEGER, xp INTEGER, answered_seq INTEGER, UNIQUE(attempt_id, position));
  CREATE TABLE IF NOT EXISTS learning_progress(user_id INTEGER NOT NULL REFERENCES users(id), topic TEXT NOT NULL,
    level INTEGER NOT NULL, PRIMARY KEY(user_id, topic));
  `);
  seed(db);
  return db;
}

function seed(db) {
  const put = db.prepare(`INSERT INTO questions(id,type,continent,topic,level,data) VALUES(?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET level=excluded.level, data=excluded.data`);
  const add = (id, type, continent, level, data) =>
    put.run(id, type, continent, `${type}:${type === "knowledge" ? "world" : continent}`, level, JSON.stringify(data));
  db.exec("BEGIN");
  for (const c of geo.countries) {
    const flag = `/flags/${c.code.toLowerCase()}.svg`;
    add(`locate-${c.code}`, "locate", c.continent, c.level, { prompt: `کشور «${c.name}» را روی نقشه پیدا کن.`, country: c.code });
    add(`capital-${c.code}`, "capital", c.continent, c.level, { prompt: `پایتخت «${c.name}» کدام است؟`, country: c.code });
    if (!NO_FLAG_QUESTION.has(c.code))
      add(`flag-${c.code}`, "flag", c.continent, c.level, { prompt: "این پرچم متعلق به کدام کشور است؟", image: flag, country: c.code });
    if (c.neighbors.length)
      add(`border-${c.code}`, "border", c.continent, c.level, { prompt: `کدام کشور با «${c.name}» مرز زمینی دارد؟`, country: c.code });
  }
  geo.knowledge.forEach((k, i) => add(`knowledge-${i}`, "knowledge", k.continent, k.level, k));
  db.exec("COMMIT");
}
