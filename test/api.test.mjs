import { test, after } from "node:test";
import assert from "node:assert/strict";
import { openDb, geo } from "../server/db.mjs";
import { createApp } from "../server/app.mjs";
import { mastery, nextLevel } from "../server/mastery.mjs";

const db = openDb(":memory:");
const server = createApp(db).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());
let cookie = "";
async function call(path, body) {
  const res = await fetch(base + "/api/" + path, { method: body ? "POST" : "GET",
    headers: { cookie, ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) });
  const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
  return { status: res.status, data: await res.json() };
}
const key = (id, i) => db.prepare("SELECT correct_value v FROM answers WHERE attempt_id=? AND position=?").get(id, i).v;

test("mastery formula and level bounds", () => {
  const a = (correct, level = 1) => ({ correct, level });
  assert.equal(mastery([a(1), a(1), a(1), a(1)]).state, "insufficient");
  assert.equal(mastery(Array(5).fill(a(0))).state, "weak");
  assert.equal(mastery(Array(5).fill(a(1))).state, "mastered");
  // newest first: (0*2 + 1*1*0.9) / (2 + 0.9)
  assert.ok(Math.abs(mastery([a(0, 3), a(1, 1)]).m - 0.9 / 2.9) < 1e-12);
  assert.equal(nextLevel(1, "weak"), 1); assert.equal(nextLevel(3, "mastered"), 3); assert.equal(nextLevel(2, "developing"), 2);
});

test("register, play, grade on server, XP, leaderboard, logout", async () => {
  assert.equal((await call("me")).status, 401);
  assert.equal((await call("register", { username: "sara", password: "short", displayName: "سارا", grade: 7 })).status, 400);
  assert.equal((await call("register", { username: "sara", password: "password123", displayName: "سارا", grade: 7 })).status, 200);
  assert.equal((await call("register", { username: "SARA", password: "password123", displayName: "x2", grade: 7 })).status, 409);

  const m = (await call("missions", { topic: "capital:asia" })).data;
  assert.equal(m.questions.length, 8);
  assert.ok(!JSON.stringify(m).includes("correct"));
  let last;
  for (const q of m.questions) {
    assert.equal(new Set(q.options).size, 4);
    last = (await call("answers", { attemptId: m.attemptId, position: q.position, given: key(m.attemptId, q.position) })).data;
    assert.equal(last.correct, true);
  }
  assert.equal(last.summary.state, "mastered");
  assert.equal(last.summary.level, 2);
  assert.equal((await call("answers", { attemptId: m.attemptId, position: 0, given: "x" })).status, 409);

  const me = (await call("me")).data;
  assert.equal(me.right, 8); assert.equal(me.missions, 1); assert.ok(me.xp >= 80);
  assert.equal(me.weekly[0].right, 8);
  const board = (await call("leaderboard")).data;
  assert.deepEqual({ ...board[0], xp: 0 }, { rank: 1, name: "سارا", xp: 0, me: true });

  const saved = cookie;
  cookie = ""; await call("register", { username: "ali", password: "password123", displayName: "علی", grade: 8 });
  const m2 = (await call("missions", { topic: "flag:europe" })).data;
  const aliCookie = cookie; cookie = saved;
  assert.equal((await call("answers", { attemptId: m2.attemptId, position: 0, given: "x" })).status, 404, "cannot answer another user's mission");
  await call("logout", {}); assert.equal((await call("me")).status, 401);
  cookie = aliCookie; assert.equal((await call("me")).status, 200);
  assert.equal((await call("login", { username: "sara", password: "wrong-pass" })).status, 401);
  assert.equal((await call("login", { username: "sara", password: "password123" })).status, 200);
});

test("every topic builds valid questions", async () => {
  const { topics } = (await call("me")).data;
  for (const t of topics) for (let run = 0; run < 15; run++) {
    const r = await call("missions", { topic: t.topic });
    assert.equal(r.status, 200, t.topic);
    for (const q of r.data.questions) {
      const v = key(r.data.attemptId, q.position);
      if (q.type === "locate") assert.ok(geo.countries.some((c) => Number(c.num) === Number(v)));
      else { assert.ok(q.options.includes(v)); assert.equal(new Set(q.options).size, 4, q.prompt); }
    }
  }
});

test("static files cannot escape public/", async () => {
  assert.equal((await fetch(base + "/..%2fdata%2fgeo.json")).status, 404);
  assert.equal((await fetch(base + "/")).status, 200);
});
