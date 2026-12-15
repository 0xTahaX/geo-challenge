import { geo, TYPES } from "./db.mjs";
import { mastery, nextLevel } from "./mastery.mjs";

export const MISSION_SIZE = 8, MIN_QUESTIONS = 4;
const byCode = Object.fromEntries(geo.countries.map((c) => [c.code, c]));
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const three = (pool, fallback) => [...new Set([...shuffle(pool), ...shuffle(fallback)])].slice(0, 3);

/** Correct value and options come only from the verified bank. */
function materialize(q) {
  const d = JSON.parse(q.data);
  if (q.type === "knowledge") return { correct: d.answer, options: shuffle([d.answer, ...d.wrong]) };
  const c = byCode[d.country];
  if (q.type === "locate") return { correct: String(Number(c.num)), options: null };
  const others = geo.countries.filter((o) => o.code !== c.code);
  const same = others.filter((o) => o.continent === c.continent);
  let correct, wrong;
  if (q.type === "capital") { correct = c.capital; wrong = three(same.map((o) => o.capital), others.map((o) => o.capital)); }
  else if (q.type === "flag") { correct = c.name; wrong = three(same.map((o) => o.name), others.map((o) => o.name)); }
  else {
    const i = Math.floor(Math.random() * c.neighbors.length);
    correct = c.neighborNames[i];
    const not = (list) => list.filter((o) => !c.neighbors.includes(o.code)).map((o) => o.name);
    wrong = three(not(same), not(others));
  }
  return { correct, options: shuffle([correct, ...wrong]) };
}

const topicHistory = (db, userId, topic) => db.prepare(`SELECT a.correct, q.level FROM answers a
  JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id
  WHERE t.user_id=? AND t.topic=? AND a.given IS NOT NULL ORDER BY a.answered_seq DESC LIMIT 20`).all(userId, topic);

const levelOf = (db, userId, topic) =>
  db.prepare("SELECT level FROM learning_progress WHERE user_id=? AND topic=?").get(userId, topic)?.level ?? 1;

export function topics(db, userId) {
  return db.prepare("SELECT topic, type, COUNT(*) total FROM questions GROUP BY topic").all()
    .filter((t) => t.total >= MIN_QUESTIONS)
    .map((t) => {
      const continent = t.topic.split(":")[1];
      return { topic: t.topic, type: t.type, typeName: TYPES[t.type], continent,
        continentName: geo.continents[continent] ?? "سراسر جهان", total: t.total,
        level: levelOf(db, userId, t.topic), ...mastery(topicHistory(db, userId, t.topic)) };
    });
}

export function recommendations(list) {
  const rank = { weak: 0, developing: 1, insufficient: 2, mastered: 4 };
  // Topics already started come before untouched ones.
  const key = (t) => (t.state === "insufficient" && t.n === 0 ? 3 : rank[t.state]);
  const easyStart = ["locate:asia", "capital:asia", "flag:asia"];
  const tie = (t) => { const i = easyStart.indexOf(t.topic); return i < 0 ? 9 : i; };
  return [...list].sort((a, b) => key(a) - key(b) || a.m - b.m || tie(a) - tie(b)).slice(0, 3);
}

export function startMission(db, userId, topic) {
  const pool = db.prepare("SELECT * FROM questions WHERE topic=?").all(topic);
  if (pool.length < MIN_QUESTIONS) throw new HttpError(404, "این مأموریت وجود ندارد.");
  const level = levelOf(db, userId, topic);
  const known = new Set(db.prepare(`SELECT a.question_id id FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.user_id=? AND a.correct=1`).all(userId).map((r) => r.id));
  const picked = shuffle(pool)
    .sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || known.has(a.id) - known.has(b.id))
    .slice(0, MISSION_SIZE);
  const attemptId = Number(db.prepare("INSERT INTO attempts(user_id,topic) VALUES(?,?)").run(userId, topic).lastInsertRowid);
  const insert = db.prepare("INSERT INTO answers(attempt_id,position,question_id,correct_value,options) VALUES(?,?,?,?,?)");
  const questions = shuffle(picked).map((q, position) => {
    const { correct, options } = materialize(q);
    insert.run(attemptId, position, q.id, correct, JSON.stringify(options));
    const d = JSON.parse(q.data);
    return { position, type: q.type, level: q.level, continent: q.continent, prompt: d.prompt, image: d.image ?? null, options };
  });
  return { attemptId, topic, level, questions };
}

export function answer(db, userId, attemptId, position, given) {
  const row = db.prepare(`SELECT a.*, t.topic, q.level, q.data, q.type FROM answers a JOIN attempts t ON t.id=a.attempt_id
    JOIN questions q ON q.id=a.question_id WHERE a.attempt_id=? AND a.position=? AND t.user_id=?`).get(attemptId, position, userId);
  if (!row) throw new HttpError(404, "سؤال پیدا نشد.");
  if (row.given !== null) throw new HttpError(409, "به این سؤال قبلاً پاسخ داده‌ای.");
  if (typeof given !== "string" || !given || given.length > 100) throw new HttpError(400, "پاسخ نامعتبر است.");
  const correct = given === row.correct_value;
  const before = db.prepare(`SELECT 1 FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.user_id=? AND a.question_id=? AND a.correct=1 LIMIT 1`).get(userId, row.question_id);
  // Full XP only for newly learned items; repetition earns little.
  const xp = !correct ? 0 : before ? 2 : { 1: 10, 2: 15, 3: 20 }[row.level];
  db.prepare(`UPDATE answers SET given=?, correct=?, xp=?, answered_seq=(SELECT COALESCE(MAX(answered_seq),0)+1 FROM answers)
    WHERE id=?`).run(given, Number(correct), xp, row.id);

  const left = db.prepare("SELECT COUNT(*) n FROM answers WHERE attempt_id=? AND given IS NULL").get(attemptId).n;
  let summary = null;
  if (!left) {
    db.prepare("UPDATE attempts SET finished=1 WHERE id=?").run(attemptId);
    const progress = mastery(topicHistory(db, userId, row.topic));
    const oldLevel = levelOf(db, userId, row.topic), level = nextLevel(oldLevel, progress.state);
    db.prepare(`INSERT INTO learning_progress VALUES(?,?,?) ON CONFLICT(user_id,topic) DO UPDATE SET level=excluded.level`)
      .run(userId, row.topic, level);
    const s = db.prepare(`SELECT SUM(correct) AS "right", COUNT(*) total, SUM(xp) xp FROM answers WHERE attempt_id=?`).get(attemptId);
    summary = { ...s, ...progress, oldLevel, level };
  }
  const d = JSON.parse(row.data);
  const c = byCode[d.country];
  const explain = d.explain ?? ({
    locate: `${c?.name} در ${geo.continents[c?.continent]} قرار دارد.`,
    capital: `پایتخت ${c?.name}، ${c?.capital} است.`,
    flag: `این پرچم ${c?.name} است.`,
    border: `همسایه‌های زمینی ${c?.name}: ${c?.neighborNames.join("، ")}.`,
  })[row.type];
  return { correct, correctValue: row.correct_value, xp, explain, summary };
}

export function profile(db, user) {
  const s = db.prepare(`SELECT COALESCE(SUM(a.xp),0) xp, COUNT(a.given) answered, COALESCE(SUM(a.correct),0) AS "right"
    FROM answers a JOIN attempts t ON t.id=a.attempt_id WHERE t.user_id=?`).get(user.id);
  const missions = db.prepare("SELECT COUNT(*) n FROM attempts WHERE user_id=? AND finished=1").get(user.id).n;
  const weekly = db.prepare(`SELECT date(t.created_at) day, COUNT(a.given) answered, SUM(a.correct) AS "right"
    FROM answers a JOIN attempts t ON t.id=a.attempt_id WHERE t.user_id=? AND a.given IS NOT NULL
    AND t.created_at >= date('now','-6 days') GROUP BY day ORDER BY day`).all(user.id);
  const continents = db.prepare(`SELECT q.continent, COUNT(*) answered, SUM(a.correct) AS "right" FROM answers a
    JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id
    WHERE t.user_id=? AND a.given IS NOT NULL GROUP BY q.continent`).all(user.id)
    .map((r) => ({ ...r, name: geo.continents[r.continent] }));
  const list = topics(db, user.id);
  return { displayName: user.display_name, grade: user.grade, ...s, level: Math.floor(s.xp / 100) + 1, missions,
    weekly, continents, topics: list, recommendations: recommendations(list) };
}

export function leaderboard(db, userId) {
  return db.prepare(`SELECT u.id, u.display_name name, COALESCE(SUM(a.xp),0) xp FROM users u
    LEFT JOIN attempts t ON t.user_id=u.id LEFT JOIN answers a ON a.attempt_id=t.id
    GROUP BY u.id ORDER BY xp DESC, u.id LIMIT 20`).all()
    .map(({ id, ...r }, i) => ({ rank: i + 1, ...r, me: id === userId }));
}
