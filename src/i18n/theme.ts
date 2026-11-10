export const themeCookieName = "FITJOURNAL_THEME";
export type Theme = "light" | "dark";

export function parseTheme(value?: string): Theme {
  return value === "dark" ? "dark" : "light";
}
