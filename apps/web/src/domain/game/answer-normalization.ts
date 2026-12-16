import { z } from "zod";

const answerSchema = z.string().max(160);
const acceptedAnswersSchema = z.array(answerSchema).max(32);

/** Canonical comparison form shared by typed answers, aliases, and option de-duplication. */
export function normalizePersianAnswer(value: string): string {
  const parsed = answerSchema.parse(value);
  return parsed
    .replace(/\u200c/gu, " ")
    .replace(/\u0640/gu, "")
    .normalize("NFC")
    .replace(/[\u064b-\u0652\u0654-\u065f\u0670\u06d6-\u06ed]/gu, "")
    .replace(/[يى]/gu, "ی")
    .replace(/ك/gu, "ک")
    .replace(/[٠-٩]/gu, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/gu, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/** No edits for 1–4 characters; then one edit per five answer characters, capped at three. */
export function fuzzyEditThreshold(answerLength: number): number {
  const length = z.number().int().nonnegative().max(160).parse(answerLength);
  return Math.min(3, Math.floor(length / 5));
}

function editDistance(left: string, right: string): number {
  const leftChars = Array.from(left);
  const rightChars = Array.from(right);
  let previous = Array.from(
    { length: rightChars.length + 1 },
    (_, index) => index,
  );

  for (let leftIndex = 0; leftIndex < leftChars.length; leftIndex += 1) {
    const current = [leftIndex + 1];
    for (let rightIndex = 0; rightIndex < rightChars.length; rightIndex += 1) {
      const substitutionCost =
        leftChars[leftIndex] === rightChars[rightIndex] ? 0 : 1;
      current.push(
        Math.min(
          current[rightIndex] + 1,
          previous[rightIndex + 1] + 1,
          previous[rightIndex] + substitutionCost,
        ),
      );
    }
    previous = current;
  }

  return previous[rightChars.length];
}

/** Accepts a canonical answer or any alias using the documented length-scaled tolerance. */
export function matchesPersianAnswer(
  input: string,
  acceptedAnswers: readonly string[],
): boolean {
  const parsedAnswers = acceptedAnswersSchema.parse(acceptedAnswers);
  const normalizedInput = normalizePersianAnswer(input);
  if (normalizedInput.length === 0) return false;

  return parsedAnswers.some((candidate) => {
    const normalizedCandidate = normalizePersianAnswer(candidate);
    if (normalizedCandidate === normalizedInput) return true;
    const threshold = fuzzyEditThreshold(
      Array.from(normalizedCandidate).length,
    );
    return (
      threshold > 0 &&
      editDistance(normalizedInput, normalizedCandidate) <= threshold
    );
  });
}
