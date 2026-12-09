// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { LocaleProvider } from "@/i18n/locale-provider";

const mocks = vi.hoisted(() => ({ signInEmail: vi.fn(), replace: vi.fn(), refresh: vi.fn(), push: vi.fn(), setLocale: vi.fn().mockResolvedValue(undefined) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh, push: mocks.push }) }));
vi.mock("@/i18n/actions", () => ({ setLocaleAction: mocks.setLocale }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signIn: { email: mocks.signInEmail } } }));

import { LoginForm } from "./login-form";

afterEach(() => cleanup());

describe("owner login form", () => {
  it.each([
    ["en", "Welcome back", "Password", "Email or password is incorrect. Try again."],
    ["pl", "Witaj ponownie", "Hasło", "Nieprawidłowy adres e-mail lub hasło. Spróbuj ponownie."],
    ["de", "Willkommen zurück", "Passwort", "E-Mail-Adresse oder Passwort ist falsch. Bitte versuche es erneut."],
  ] as const)("renders localized fields and generic credential errors (%s)", async (locale, heading, passwordLabel, genericError) => {
    mocks.signInEmail.mockResolvedValue({ error: { message: "email exists" } });
    render(<NextIntlClientProvider locale={locale} messages={{}}><LocaleProvider locale={locale}><LoginForm /></LocaleProvider></NextIntlClientProvider>);
    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByLabelText(passwordLabel)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(locale === "pl" ? "Adres e-mail" : locale === "de" ? "E-Mail" : "Email"), { target: { value: "owner@example.test" } });
    fireEvent.change(screen.getByLabelText(passwordLabel), { target: { value: "not-the-password" } });
    fireEvent.click(screen.getByRole("button", { name: locale === "pl" ? "Zaloguj się" : locale === "de" ? "Anmelden" : "Sign in" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(genericError));
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("offers anonymous demo access and selects German first", async () => {
    mocks.setLocale.mockClear();
    render(<NextIntlClientProvider locale="pl" messages={{}}><LocaleProvider locale="pl"><LoginForm /></LocaleProvider></NextIntlClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Wypróbuj demo|Try the demo|Demo ausprobieren/ }));
    await waitFor(() => expect(mocks.setLocale).toHaveBeenCalledWith("de"));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/demo"));
  });
});
