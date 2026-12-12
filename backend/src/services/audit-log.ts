import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export interface AuditLogInput {
  actorId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Registra uma ação administrativa ou de moderação na trilha de auditoria.
 */
export async function recordAuditLog(
  input: AuditLogInput,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata,
    },
  });
}
