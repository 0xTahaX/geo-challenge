// PRD v1.1 §4.4 — rule-based mastery, no language model.
export const WEIGHT = { 1: 1, 2: 1.5, 3: 2 };
/** answers: newest first, [{correct, level}] */
export function mastery(answers) {
  const last = answers.slice(0, 20);
  let num = 0, den = 0;
  last.forEach((a, i) => { const w = WEIGHT[a.level] * 0.9 ** i; num += (a.correct ? w : 0); den += w; });
  const m = den ? num / den : 0;
  const state = last.length < 5 ? "insufficient" : m < 0.5 ? "weak" : m < 0.8 ? "developing" : "mastered";
  return { m, n: last.length, state };
}
export function nextLevel(level, state) {
  if (state === "weak") return Math.max(1, level - 1);
  if (state === "mastered") return Math.min(3, level + 1);
  return level;
}
