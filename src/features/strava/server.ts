import "server-only";
import { prisma } from "@/lib/db/prisma";
import { createStravaService } from "./service";
export const strava = createStravaService(prisma);
