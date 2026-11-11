import "server-only";
import { prisma } from "@/lib/db/prisma";
import { createFoodLibraryService } from "./service";
import { resolveAuthenticatedOwner } from "@/lib/auth-owner";
export const foodLibrary = createFoodLibraryService(prisma, resolveAuthenticatedOwner);
