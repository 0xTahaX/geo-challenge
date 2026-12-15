export type AppLocale = "fa" | "en";
export type TextDirection = "rtl" | "ltr";

const rightToLeftLocales: ReadonlySet<AppLocale> = new Set(["fa"]);

/** A pure locale value rule; it has no framework or browser dependencies. */
export function directionForLocale(locale: AppLocale): TextDirection {
  return rightToLeftLocales.has(locale) ? "rtl" : "ltr";
}
