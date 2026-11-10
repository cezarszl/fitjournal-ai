import "server-only";
import { prisma } from "@/lib/db/prisma";
import { createFoodLibraryService } from "./service";
export const foodLibrary = createFoodLibraryService(prisma);
