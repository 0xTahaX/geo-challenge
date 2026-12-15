// Usage: node scripts/reset-password.mjs <username> <new-password>
import { fileURLToPath } from "node:url";
import { openDb } from "../server/db.mjs";
import { hashPassword } from "../server/app.mjs";

const [username, password] = process.argv.slice(2);
if (!username || !password || password.length < 8) { console.error("Usage: node scripts/reset-password.mjs <username> <password of 8+ chars>"); process.exit(1); }
const db = openDb(process.env.DB_FILE ?? fileURLToPath(new URL("../data/geo.db", import.meta.url)));
const user = db.prepare("SELECT id FROM users WHERE username=?").get(username.toLowerCase());
if (!user) { console.error("User not found"); process.exit(1); }
db.prepare("UPDATE users SET password=? WHERE id=?").run(await hashPassword(password), user.id);
db.prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
console.log("Password updated.");
