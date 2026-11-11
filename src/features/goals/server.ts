import "server-only";
import { prisma } from "@/lib/db/prisma";
import { createGoalsService } from "./service";
import { resolveAuthenticatedOwner } from "@/lib/auth-owner";
export const goals = createGoalsService(prisma, resolveAuthenticatedOwner);
