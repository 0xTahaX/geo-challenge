export type Country = { code: string; num: string; name: string; capital: string; continent: string; level: number; neighborNames: string[] };
export type Geo = { continents: Record<string, string>; countries: Country[] };
export type Topic = { topic: string; type: string; typeName: string; continent: string; continentName: string; total: number; level: number; m: number; n: number; state: State };
export type State = "insufficient" | "weak" | "developing" | "mastered";
export type Profile = { displayName: string; grade: number; xp: number; level: number; answered: number; right: number; missions: number;
  weekly: { day: string; answered: number; right: number }[]; continents: { continent: string; name: string; answered: number; right: number }[];
  topics: Topic[]; recommendations: Topic[] };
export type Question = { position: number; type: string; level: number; continent: string; prompt: string; image: string | null; options: string[] | null };
export type Mission = { attemptId: number; topic: string; level: number; questions: Question[] };
export type Result = { correct: boolean; correctValue: string; xp: number; explain: string;
  summary: null | { right: number; total: number; xp: number; m: number; state: State; oldLevel: number; level: number } };

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new ApiError(0, "ارتباط با سرور برقرار نشد."); });
  const data = await res.json();
  if (!res.ok) throw new ApiError(res.status, data.error);
  return data as T;
}
export const fa = (n: number) => n.toLocaleString("fa-IR", { useGrouping: false });
export const LEVELS = ["", "آسان", "متوسط", "سخت"];
export const STATES: Record<State, string> = { insufficient: "داده ناکافی", weak: "نیاز به تمرین", developing: "در حال پیشرفت", mastered: "مسلط" };
