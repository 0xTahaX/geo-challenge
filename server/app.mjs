import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { join, normalize, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { geo } from "./db.mjs";
import * as game from "./game.mjs";

const { HttpError } = game;
const scrypt = promisify(scryptCb);
const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const sha = (s) => createHash("sha256").update(s).digest("hex");
const WEEK = 7 * 864e5;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}
async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(Buffer.from(hash, "hex"), await scrypt(password, salt, 64));
}

async function body(req) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "نوع درخواست نامعتبر است.");
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > 4096) throw new HttpError(413, "درخواست بیش از حد بزرگ است."); }
  try { const v = JSON.parse(raw || "{}"); if (v && typeof v === "object") return v; } catch {}
  throw new HttpError(400, "درخواست نامعتبر است.");
}

export function createApp(db) {
  const failures = new Map(); // username -> {n, until}
  const cookie = (token, maxAge) => `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
  const currentUser = (req) => {
    const token = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie ?? "")?.[1];
    return token ? db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?`)
      .get(sha(token), Date.now()) : undefined;
  };
  const signIn = (res, userId) => {
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(sha(token), userId, Date.now() + WEEK);
    res.setHeader("Set-Cookie", cookie(token, WEEK / 1000));
    return { ok: true };
  };

  async function api(req, res, path) {
    const route = `${req.method} ${path}`;
    if (route === "POST /api/register") {
      const b = await body(req);
      const username = String(b.username ?? "").trim().toLowerCase(), password = String(b.password ?? "");
      const name = String(b.displayName ?? "").trim(), grade = Number(b.grade);
      if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "نام کاربری: ۳ تا ۲۰ حرف انگلیسی، عدد یا _");
      if (password.length < 8 || password.length > 100) throw new HttpError(400, "رمز عبور باید دست‌کم ۸ نویسه باشد.");
      if (name.length < 2 || name.length > 30) throw new HttpError(400, "نام نمایشی باید ۲ تا ۳۰ نویسه باشد.");
      if (!Number.isInteger(grade) || grade < 1 || grade > 12) throw new HttpError(400, "پایهٔ تحصیلی نامعتبر است.");
      const hash = await hashPassword(password);
      try {
        const id = db.prepare("INSERT INTO users(username,password,display_name,grade) VALUES(?,?,?,?)").run(username, hash, name, grade).lastInsertRowid;
        return signIn(res, Number(id));
      } catch (e) {
        if (String(e.message).includes("UNIQUE")) throw new HttpError(409, "این نام کاربری قبلاً گرفته شده است.");
        throw e;
      }
    }
    if (route === "POST /api/login") {
      const b = await body(req);
      const username = String(b.username ?? "").trim().toLowerCase();
      const f = failures.get(username);
      if (f && f.n >= 5 && f.until > Date.now()) throw new HttpError(429, "تلاش‌های ناموفق زیاد بود. چند دقیقه بعد دوباره امتحان کن.");
      const user = db.prepare("SELECT * FROM users WHERE username=?").get(username);
      if (!user || !(await checkPassword(String(b.password ?? ""), user.password))) {
        failures.set(username, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 5 * 60e3 });
        throw new HttpError(401, "نام کاربری یا رمز عبور نادرست است.");
      }
      failures.delete(username);
      return signIn(res, user.id);
    }
    if (route === "GET /api/geo") return { continents: geo.continents, countries: geo.countries };

    const user = currentUser(req);
    if (!user) throw new HttpError(401, "ابتدا وارد شو.");
    if (route === "POST /api/logout") {
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
      res.setHeader("Set-Cookie", cookie("", 0));
      return { ok: true };
    }
    if (route === "GET /api/me") return game.profile(db, user);
    if (route === "GET /api/leaderboard") return game.leaderboard(db, user.id);
    if (route === "POST /api/missions") return game.startMission(db, user.id, String((await body(req)).topic));
    if (route === "POST /api/answers") {
      const b = await body(req);
      return game.answer(db, user.id, Number(b.attemptId) || 0, Number.isInteger(b.position) ? b.position : -1, b.given);
    }
    throw new HttpError(404, "پیدا نشد.");
  }

  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (path.startsWith("/api/")) {
        const result = await api(req, res, path);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(JSON.stringify(result));
      }
      const file = normalize(join(PUBLIC, path === "/" ? "index.html" : path));
      if (!file.startsWith(PUBLIC + sep)) throw new HttpError(404, "پیدا نشد.");
      const content = await readFile(file).catch(() => { throw new HttpError(404, "پیدا نشد."); });
      res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
      res.end(content);
    } catch (e) {
      const status = e.status ?? (e instanceof URIError ? 400 : 500);
      if (status === 500) console.error(e);
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: status === 500 ? "خطای سرور" : e.message }));
    }
  });
}
