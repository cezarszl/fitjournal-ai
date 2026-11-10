"use server";

import { cookies } from "next/headers";
import { themeCookieName } from "./theme";

export async function setThemeAction(value: unknown) {
  if (value !== "light" && value !== "dark") return;
  (await cookies()).set(themeCookieName, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
