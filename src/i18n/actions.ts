"use server";

import { cookies } from "next/headers";
import { localeCookieName, parseLocale } from "./request";

export async function setLocaleAction(value: unknown) {
  if (value !== "pl" && value !== "en" && value !== "de") return;
  (await cookies()).set(localeCookieName, parseLocale(value), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
