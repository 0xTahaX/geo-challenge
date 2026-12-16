import {
  gameContentSchema,
  type GameContent,
} from "@/domain/ports/game-content-source";

const entity = (number: number, region: string) => ({
  id: `fixture-entity-${number}`,
  names: { fa: `کشور آزمایشی ${number}`, aliasesFa: [`نام ساختگی ${number}`] },
  capital: {
    fa: `پایتخت آزمایشی ${number}`,
    aliasesFa: [`مرکز ساختگی ${number}`],
  },
  region,
  difficulty: ((number - 1) % 3) + 1,
  funFactFa: `در داستان ساختگی ${number}، فانوس‌های آبی در جشن بادبادک‌ها روشن می‌شوند.`,
});

const content = {
  entities: [
    ...Array.from({ length: 6 }, (_, index) =>
      entity(index + 1, "region-cloud"),
    ),
    ...Array.from({ length: 6 }, (_, index) =>
      entity(index + 7, "region-lantern"),
    ),
  ],
  worlds: [
    {
      id: "world-storybook",
      titleFa: "جهان داستان‌های خیالی",
      descriptionFa: "یک مسیر ساختگی برای آشنایی با چالش‌های بازی.",
    },
  ],
  regions: [
    {
      id: "region-cloud",
      worldId: "world-storybook",
      nameFa: "منطقهٔ خیالی ابرهای آبی",
    },
    {
      id: "region-lantern",
      worldId: "world-storybook",
      nameFa: "منطقهٔ خیالی فانوس‌ها",
    },
    {
      id: "region-paper",
      worldId: "world-storybook",
      nameFa: "منطقهٔ خیالی باغ‌های کاغذی",
    },
  ],
  levels: [
    {
      id: "level-clouds",
      regionId: "region-cloud",
      titleFa: "درهٔ ابرهای آبی",
      descriptionFa: "شش چالش از سرزمین‌های کاملاً ساختگی.",
      entityIds: Array.from(
        { length: 6 },
        (_, index) => `fixture-entity-${index + 1}`,
      ),
    },
    {
      id: "level-lanterns",
      regionId: "region-lantern",
      titleFa: "جشن فانوس‌ها",
      descriptionFa: "شش چالش دیگر در یک ماجرای خیالی.",
      entityIds: Array.from(
        { length: 6 },
        (_, index) => `fixture-entity-${index + 7}`,
      ),
    },
  ],
} satisfies GameContent;

export const fixtureContent = gameContentSchema.parse(content);
export const emptyVerifiedContent = gameContentSchema.parse({
  entities: [],
  worlds: [],
  regions: [],
  levels: [],
});
