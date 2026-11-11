import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth-owner";
import { themeCookieName, parseTheme } from "@/i18n/theme";
import { LoginForm } from "@/features/auth/login-form";

export default async function LoginPage() {
  if (await getAuthenticatedOwner()) redirect("/");
  const theme = parseTheme((await cookies()).get(themeCookieName)?.value);
  return <main className={`grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground ${theme === "dark" ? "dark" : ""}`}>
    <LoginForm />
  </main>;
}
