import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError, fa, LEVELS, STATES, type Geo, type Mission, type Profile, type Result, type Topic } from "./api";
import { WorldMap } from "./map";

function Auth({ onDone }: { onDone: () => void }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    try { await api(register ? "register" : "login", Object.fromEntries(new FormData(e.currentTarget))); onDone(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return <main className="auth">
    <section><h1>Geo Challenge</h1><p>جهان را کشف کن: کشورها را روی نقشه پیدا کن، مأموریت انجام بده و امتیاز بگیر.</p></section>
    <form className="card" onSubmit={submit}>
      <h2>{register ? "ثبت‌نام دانش‌آموز" : "ورود"}</h2>
      <label>نام کاربری (انگلیسی)<input name="username" dir="ltr" required autoComplete="username" /></label>
      <label>رمز عبور<input name="password" type="password" dir="ltr" required minLength={8} autoComplete={register ? "new-password" : "current-password"} /></label>
      {register && <>
        <label>نام نمایشی (نام کامل واقعی لازم نیست)<input name="displayName" required maxLength={30} /></label>
        <label>پایهٔ تحصیلی<select name="grade" defaultValue="7">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{fa(i + 1)}</option>)}</select></label>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{register ? "ساخت حساب" : "ورود"}</button>
      <button type="button" className="link" onClick={() => { setRegister(!register); setError(""); }}>{register ? "حساب دارم؛ ورود" : "حساب ندارم؛ ثبت‌نام"}</button>
    </form>
  </main>;
}

function MissionCard({ t, onStart }: { t: Topic; onStart: (topic: string) => void }) {
  return <button className="card mission" onClick={() => onStart(t.topic)}>
    <strong>{t.typeName}</strong><span>{t.continentName}</span>
    <span className={"badge " + t.state}>{STATES[t.state]}</span>
    <small>سطح {LEVELS[t.level]}{t.n >= 5 && ` · تسلط ${fa(Math.round(t.m * 100))}٪`}</small>
  </button>;
}

function Dashboard({ p, onStart }: { p: Profile; onStart: (t: string) => void }) {
  return <>
    <h1>سلام {p.displayName}!</h1>
    <div className="stats">
      <div className="card"><b>{fa(p.level)}</b>سطح</div>
      <div className="card"><b>{fa(p.xp)}</b>امتیاز XP</div>
      <div className="card"><b>{fa(p.missions)}</b>مأموریت کامل‌شده</div>
      <div className="card"><b>{p.answered ? fa(Math.round((p.right / p.answered) * 100)) + "٪" : "—"}</b>پاسخ درست</div>
    </div>
    <label className="xpbar">تا سطح {fa(p.level + 1)}<progress max={100} value={p.xp % 100} /></label>
    <h2>پیشنهاد برای تو</h2>
    <div className="grid">{p.recommendations.map((t) => <MissionCard key={t.topic} t={t} onStart={onStart} />)}</div>
  </>;
}

function Explorer({ geo, topics, onStart }: { geo: Geo; topics: Topic[]; onStart: (t: string) => void }) {
  const [continent, setContinent] = useState("");
  const [code, setCode] = useState("");
  const c = geo.countries.find((x) => x.code === code);
  const list = geo.countries.filter((x) => !continent || x.continent === continent).sort((a, b) => a.name.localeCompare(b.name, "fa"));
  return <>
    <h1>کاوشگر جهان</h1>
    <div className="chips">{[["", "همهٔ جهان"], ...Object.entries(geo.continents)].map(([k, v]) =>
      <button key={k} aria-pressed={continent === k} onClick={() => { setContinent(k); setCode(""); }}>{v}</button>)}</div>
    <div className="explorer">
      <div>
        <WorldMap continent={continent} marks={c ? { [Number(c.num)]: "picked" } : {}}
          onPick={(num) => setCode(geo.countries.find((x) => Number(x.num) === num)?.code ?? "?")} />
        <label>انتخاب از فهرست<select value={c ? code : ""} onChange={(e) => setCode(e.target.value)}>
          <option value="">—</option>{list.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
      </div>
      <aside className="card">
        {c ? <>
          <img className="flag" src={`/flags/${c.code.toLowerCase()}.svg`} alt={`پرچم ${c.name}`} />
          <h2>{c.name}</h2>
          <dl><dt>پایتخت</dt><dd>{c.capital}</dd><dt>قاره</dt><dd>{geo.continents[c.continent]}</dd>
            <dt>همسایه‌های زمینی</dt><dd>{c.neighborNames.join("، ") || "—"}</dd></dl>
          <h3>مأموریت‌های این منطقه</h3>
          {topics.filter((t) => t.continent === c.continent).map((t) => <button key={t.topic} onClick={() => onStart(t.topic)}>{t.typeName}</button>)}
        </> : <p>{code === "?" ? "اطلاعات این کشور هنوز در بانک داده نیست." : "روی یک کشور بزن تا اطلاعاتش را ببینی."}</p>}
      </aside>
    </div>
  </>;
}

function Play({ mission, geo, onExit }: { mission: Mission; geo: Geo; onExit: () => void }) {
  const [i, setI] = useState(0);
  const [given, setGiven] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const q = mission.questions[i];
  const s = result?.summary;
  const [done, setDone] = useState(false);

  async function send(value: string) {
    if (busy || result) return;
    setBusy(true); setGiven(value); setError("");
    try { setResult(await api<Result>("answers", { attemptId: mission.attemptId, position: q.position, given: value })); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  if (done && s) return <div className="card summary">
    <h1>مأموریت تمام شد</h1>
    <p className="big">{fa(s.right)} از {fa(s.total)}</p>
    <p>{fa(s.xp)} امتیاز XP گرفتی.</p>
    <p>وضعیت موضوع: <span className={"badge " + s.state}>{STATES[s.state]}</span></p>
    <p>{s.level > s.oldLevel ? `سطح بعدی سخت‌تر شد: ${LEVELS[s.level]}` : s.level < s.oldLevel ? `برای تمرین بهتر، سطح بعدی: ${LEVELS[s.level]}` : `سطح بعدی: ${LEVELS[s.level]}`}</p>
    <button className="primary" onClick={onExit}>بازگشت</button>
  </div>;

  const marks: Record<number, string> = {};
  if (result && q.type === "locate") { marks[Number(given)] = "wrong"; marks[Number(result.correctValue)] = "right"; }
  return <>
    <div className="playhead"><span>سؤال {fa(i + 1)} از {fa(mission.questions.length)} · {LEVELS[q.level]}</span><button className="link" onClick={onExit}>خروج</button></div>
    <progress max={mission.questions.length} value={i + (result ? 1 : 0)} />
    <h2>{q.prompt}</h2>
    {q.image && <img className="flag large" src={q.image} alt="پرچمی که باید تشخیص دهی" />}
    {q.type === "locate"
      ? <WorldMap key={q.position} continent={q.continent} marks={marks} onPick={(n) => send(String(n))} />
      : <div className="options">{q.options!.map((o) => <button key={o} disabled={busy || !!result}
          className={result ? (o === result.correctValue ? "right" : o === given ? "wrong" : "") : ""} onClick={() => send(o)}>{o}</button>)}</div>}
    {error && <p className="error" role="alert">{error}</p>}
    {result && <div className={"card feedback " + (result.correct ? "right" : "wrong")} role="status">
      <strong>{result.correct ? `درست! ${fa(result.xp)}+ امتیاز` : "این بار نشد."}</strong>
      {q.type === "locate" && !result.correct && <p>{geo.countries.some((c) => Number(c.num) === Number(given)) ? `انتخاب تو: ${geo.countries.find((c) => Number(c.num) === Number(given))!.name}. ` : ""}جای درست با رنگ سبز مشخص شد.</p>}
      <p>{result.explain}</p>
      <button className="primary" onClick={() => { if (s) setDone(true); else { setI(i + 1); setResult(null); setGiven(""); } }}>{s ? "دیدن نتیجه" : "سؤال بعد"}</button>
    </div>}
  </>;
}

function Leaderboard() {
  const [rows, setRows] = useState<{ rank: number; name: string; xp: number; me: boolean }[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<NonNullable<typeof rows>>("leaderboard").then(setRows, (e) => setError(e.message)); }, []);
  return <><h1>جدول رتبه‌بندی</h1>
    {error && <p className="error">{error}</p>}
    <table className="card"><thead><tr><th>رتبه</th><th>نام</th><th>XP</th></tr></thead>
      <tbody>{rows?.map((r) => <tr key={r.rank} className={r.me ? "me" : ""}><td>{fa(r.rank)}</td><td>{r.name}{r.me && " (تو)"}</td><td>{fa(r.xp)}</td></tr>)}</tbody></table>
  </>;
}

function Report({ p }: { p: Profile }) {
  const tried = p.topics.filter((t) => t.n > 0).sort((a, b) => a.m - b.m);
  const pct = (a: number, b: number) => Math.round((a / b) * 100);
  const Bar = ({ label, value, note }: { label: string; value: number; note: string }) =>
    <div className="row"><span>{label}</span><progress max={100} value={value} /><small>{note}</small></div>;
  return <>
    <h1>کارنامهٔ {p.displayName}</h1>
    <p>پایهٔ {fa(p.grade)} · سطح {fa(p.level)} · {fa(p.answered)} پاسخ</p>
    <section className="card"><h2>قاره‌ها (درصد پاسخ درست)</h2>
      {p.continents.length ? p.continents.map((c) => <Bar key={c.continent} label={c.name} value={pct(c.right, c.answered)} note={`${fa(pct(c.right, c.answered))}٪ از ${fa(c.answered)}`} />) : <p>هنوز پاسخی ثبت نشده است.</p>}</section>
    <section className="card"><h2>موضوع‌ها (از ضعیف به قوی)</h2>
      {tried.length ? tried.map((t) => <Bar key={t.topic} label={`${t.typeName} – ${t.continentName}`} value={pct(t.m, 1)} note={t.state === "insufficient" ? STATES[t.state] : `${STATES[t.state]} (${fa(pct(t.m, 1))}٪)`} />) : <p>یک مأموریت انجام بده تا اینجا پر شود.</p>}</section>
    <section className="card"><h2>هفت روز اخیر</h2>
      {p.weekly.length ? p.weekly.map((d) => <Bar key={d.day} label={new Date(d.day).toLocaleDateString("fa-IR", { weekday: "long", month: "short", day: "numeric" })} value={pct(d.right, d.answered)} note={`${fa(d.right)} درست از ${fa(d.answered)}`} />) : <p>فعالیتی ثبت نشده است.</p>}</section>
  </>;
}

const PAGES = { home: "داشبورد", explore: "نقشه", missions: "مأموریت‌ها", board: "رتبه‌بندی", report: "کارنامه" } as const;

function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [page, setPage] = useState<keyof typeof PAGES>("home");
  const [mission, setMission] = useState<Mission | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const fail = useCallback((e: ApiError) => { if (e.status === 401) { setSignedOut(true); setProfile(null); } else setError(e.message); }, []);
  const refresh = useCallback(() => api<Profile>("me").then((p) => { setProfile(p); setSignedOut(false); setError(""); }, fail), [fail]);
  useEffect(() => { refresh(); api<Geo>("geo").then(setGeo, fail); }, [refresh, fail]);
  const start = (topic: string) => api<Mission>("missions", { topic }).then((m) => { setMission(m); window.scrollTo(0, 0); }, fail);

  if (signedOut) return <Auth onDone={() => { setPage("home"); setMission(null); refresh(); }} />;
  if (!profile || !geo) return <main><p>{error || "در حال بارگذاری…"}</p></main>;
  const types = [...new Set(profile.topics.map((t) => t.typeName))];
  return <>
    <nav><strong>Geo Challenge</strong>
      {Object.entries(PAGES).map(([k, v]) => <button key={k} aria-current={!mission && page === k ? "page" : undefined}
        onClick={() => { setMission(null); setPage(k as keyof typeof PAGES); refresh(); }}>{v}</button>)}
      <button className="link" onClick={() => api("logout", {}).then(() => { setProfile(null); setSignedOut(true); }, fail)}>خروج از حساب</button></nav>
    <main>
      {error && <p className="error" role="alert">{error}</p>}
      {mission ? <Play key={mission.attemptId} mission={mission} geo={geo} onExit={() => { setMission(null); refresh(); }} />
        : page === "home" ? <Dashboard p={profile} onStart={start} />
        : page === "explore" ? <Explorer geo={geo} topics={profile.topics} onStart={start} />
        : page === "missions" ? <><h1>مرکز مأموریت‌ها</h1>{types.map((name) => <section key={name}><h2>{name}</h2>
            <div className="grid">{profile.topics.filter((t) => t.typeName === name).map((t) => <MissionCard key={t.topic} t={t} onStart={start} />)}</div></section>)}</>
        : page === "board" ? <Leaderboard /> : <Report p={profile} />}
    </main>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
