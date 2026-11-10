import "server-only";
import { prisma } from "@/lib/db/prisma";
import { createGoalsService } from "./service";
export const goals = createGoalsService(prisma);
