import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { LOCAL_USER_ID } from "@/lib/db/local-user";

type User = { id: string };
type ResolveUser = (db: PrismaClient) => Promise<User | null>;
export type GoalsView = { dailyCalories: string | null; dailyProteinG: string | null; dailyCarbsG: string | null; dailyFatG: string | null; targetWeightKg: string | null; weeklyRunningDistanceKm: string | null };
export type GoalsResult<T> = { ok: true; value: T } | { ok: false; error: { message: string } };
const fields = { dailyCalories: true, dailyProteinG: true, dailyCarbsG: true, dailyFatG: true, targetWeightKg: true, weeklyRunningDistanceKm: true } as const;
function view(row: Record<keyof GoalsView, unknown>): GoalsView {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === null ? null : String(value)])) as GoalsView;
}

export function createGoalsService(db: PrismaClient, resolveUser: ResolveUser = (client) => process.env.NODE_ENV === "production" ? Promise.resolve(null) : client.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true } })) {
  return {
    async get(): Promise<GoalsResult<GoalsView | null>> {
      try { const user = await resolveUser(db); if (!user) return { ok: false, error: { message: "Run pnpm db:seed to create the local user." } }; const row = await db.userGoals.findUnique({ where: { userId: user.id }, select: fields }); return { ok: true, value: row ? view(row) : null }; }
      catch { return { ok: false, error: { message: "Goals could not be loaded. Please try again." } }; }
    },
    async save(input: GoalsView): Promise<GoalsResult<GoalsView | null>> {
      try {
        const user = await resolveUser(db); if (!user) return { ok: false, error: { message: "Run pnpm db:seed to create the local user." } };
        if (Object.values(input).every((v) => v === null)) { await db.userGoals.deleteMany({ where: { userId: user.id } }); return { ok: true, value: null }; }
        const row = await db.userGoals.upsert({ where: { userId: user.id }, create: { userId: user.id, ...input }, update: input, select: fields }); return { ok: true, value: view(row) };
      } catch { return { ok: false, error: { message: "Goals could not be saved. Please try again." } }; }
    },
  };
}
