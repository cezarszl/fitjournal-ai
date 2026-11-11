import "server-only";

import { createJournalService } from "./service";
import { prisma } from "@/lib/db/prisma";
import { resolveAuthenticatedOwner } from "@/lib/auth-owner";

// This is the entry point for future Server Actions and route handlers.
// It resolves the fixed local user on the server; callers never supply userId.
export const journal = createJournalService(prisma, resolveAuthenticatedOwner);
