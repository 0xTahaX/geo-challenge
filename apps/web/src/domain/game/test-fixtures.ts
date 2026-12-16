import type { GameEntity } from "./model";

/** Fictional entities only; these fixtures deliberately contain no geographic facts. */
export function syntheticEntities(count = 8): GameEntity[] {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    return {
      id: `fixture-entity-${number}`,
      names: {
        fa: `کشور آزمایشی ${number}`,
        aliasesFa: [`نام ساختگی ${number}`],
      },
      capital: {
        fa: `پایتخت آزمایشی ${number}`,
        aliasesFa: [`مرکز ساختگی ${number}`],
      },
      region: number <= 4 ? "منطقهٔ ساختگی الف" : "منطقهٔ ساختگی ب",
      difficulty: (number % 3) + 1,
    };
  });
}
