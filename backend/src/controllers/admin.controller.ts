import type { FastifyReply, FastifyRequest } from "fastify";
import { ExamStatus, Prisma, QuestionStatus, ReportStatus, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import {
  createAdminUserSchema,
  listAuditLogsQuerySchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
  verifyProfessorBodySchema,
} from "../schemas/admin.schema.js";
import { recordAuditLog } from "../services/audit-log.js";
import { toPublicUser } from "./auth.controller.js";

const BCRYPT_ROUNDS = 10;

const profileIncludes = {
  studentProfile: true,
  professorProfile: true,
  adminProfile: true,
} as const;

function sendValidationError(reply: FastifyReply, error: { flatten: () => unknown }): void {
  reply.status(400).send({
    error: "ValidationError",
    message: "Dados administrativos inválidos.",
    details: error.flatten(),
  });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createAdminUserHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = createAdminUserSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(reply, parsed.error);
    return;
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  const employeeCode = data.employeeCode.trim();

  const [existingEmail, existingEmployeeCode] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.adminProfile.findUnique({ where: { employeeCode }, select: { id: true } }),
  ]);

  if (existingEmail || existingEmployeeCode) {
    reply.status(409).send({
      error: "Conflict",
      message: "E-mail ou código funcional já cadastrados.",
    });
    return;
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: {
        name: data.name.trim(),
        email,
        passwordHash,
        role: UserRole.ADMIN,
        adminProfile: {
          create: {
            employeeCode,
            sector: data.sector.trim(),
            accessLevel: data.accessLevel,
          },
        },
      },
      include: profileIncludes,
    });

    await recordAuditLog({
      actorId: request.user.sub,
      actorRole: request.user.role,
      action: "ADMIN_USER_CREATED",
      entityType: "User",
      entityId: user.id,
      metadata: { email: user.email, accessLevel: data.accessLevel },
    });

    reply.status(201).send({ user: toPublicUser(user) });
  } catch (error) {
    if (isUniqueViolation(error)) {
      reply.status(409).send({
        error: "Conflict",
        message: "E-mail ou código funcional já cadastrados.",
      });
      return;
    }
    throw error;
  }
}

export async function listUsersHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listUsersQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(reply, parsed.error);
    return;
  }

  const { role, isActive, pendingProfessors } = parsed.data;
  const where: Prisma.UserWhereInput = {};

  if (pendingProfessors === "true") {
    where.role = UserRole.PROFESSOR;
    where.professorProfile = { is: { isVerified: false } };
  } else if (role) {
    where.role = role;
  }

  if (isActive) {
    where.isActive = isActive === "true";
  }

  const users = await prisma.user.findMany({
    where,
    include: profileIncludes,
    orderBy: { createdAt: "desc" },
  });

  reply.send({ users: users.map(toPublicUser) });
}

export async function getUserByIdHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { userId } = request.params as { userId: string };
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: profileIncludes,
  });

  if (!user) {
    reply.status(404).send({
      error: "NotFound",
      message: "Usuário não encontrado.",
    });
    return;
  }

  reply.send({ user: toPublicUser(user) });
}

export async function verifyProfessorHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { profileId } = request.params as { profileId: string };
  const parsedBody = verifyProfessorBodySchema.safeParse(request.body);
  if (!parsedBody.success) {
    sendValidationError(reply, parsedBody.error);
    return;
  }

  const profile = await prisma.professorProfile.findUnique({
    where: { id: profileId },
    select: { id: true, userId: true, isVerified: true },
  });

  if (!profile) {
    reply.status(404).send({
      error: "NotFound",
      message: "Perfil docente não encontrado.",
    });
    return;
  }

  const isVerified = parsedBody.data.isVerified;
  const updated = await prisma.professorProfile.update({
    where: { id: profileId },
    data: { isVerified },
    select: { id: true, userId: true, isVerified: true },
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: isVerified ? "PROFESSOR_VERIFIED" : "PROFESSOR_UNVERIFIED",
    entityType: "ProfessorProfile",
    entityId: profileId,
    metadata: { userId: profile.userId, isVerified },
  });

  reply.send({ profile: updated });
}

export async function updateUserStatusHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { userId } = request.params as { userId: string };
  const parsed = updateUserStatusSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(reply, parsed.error);
    return;
  }

  if (userId === request.user.sub) {
    reply.status(400).send({
      error: "BadRequest",
      message: "Não é possível alterar o status da própria conta.",
    });
    return;
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    reply.status(404).send({
      error: "NotFound",
      message: "Usuário não encontrado.",
    });
    return;
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { isActive: parsed.data.isActive },
    select: { id: true, isActive: true },
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "USER_STATUS_UPDATED",
    entityType: "User",
    entityId: userId,
    metadata: { isActive: parsed.data.isActive },
  });

  reply.send({ user: updated });
}

export async function getAdminDashboardHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const [
    totalUsers,
    activeUsers,
    studentsCount,
    professorsCount,
    adminsCount,
    pendingProfessors,
    examsByStatus,
    questionsByStatus,
    flaggedQuestionsCount,
    openReportsCount,
    inReviewReportsCount,
    resolvedReportsCount,
    coursesCount,
    areasCount,
    attemptsCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { role: UserRole.STUDENT } }),
    prisma.user.count({ where: { role: UserRole.PROFESSOR } }),
    prisma.user.count({ where: { role: UserRole.ADMIN } }),
    prisma.professorProfile.count({ where: { isVerified: false } }),
    prisma.exam.groupBy({
      by: ["status"],
      where: { deletedAt: null },
      _count: { id: true },
    }),
    prisma.question.groupBy({
      by: ["status"],
      where: { deletedAt: null },
      _count: { id: true },
    }),
    prisma.question.count({ where: { deletedAt: null, isFlagged: true } }),
    prisma.questionReport.count({ where: { status: ReportStatus.OPEN } }),
    prisma.questionReport.count({ where: { status: ReportStatus.IN_REVIEW } }),
    prisma.questionReport.count({ where: { status: ReportStatus.RESOLVED } }),
    prisma.course.count({ where: { isActive: true } }),
    prisma.academicArea.count({ where: { isActive: true } }),
    prisma.attempt.count(),
  ]);

  const examCounts: Record<ExamStatus, number> = {
    DRAFT: 0,
    IN_REVIEW: 0,
    VALIDATED: 0,
    PUBLISHED: 0,
    ARCHIVED: 0,
  };
  for (const row of examsByStatus) {
    examCounts[row.status] = row._count.id;
  }

  const questionCounts: Record<QuestionStatus, number> = {
    DRAFT: 0,
    PENDING_REVIEW: 0,
    APPROVED: 0,
    REJECTED: 0,
    ARCHIVED: 0,
  };
  for (const row of questionsByStatus) {
    questionCounts[row.status] = row._count.id;
  }

  reply.send({
    data: {
      users: {
        total: totalUsers,
        active: activeUsers,
        students: studentsCount,
        professors: professorsCount,
        admins: adminsCount,
        pendingProfessors,
      },
      exams: {
        total: Object.values(examCounts).reduce((acc, n) => acc + n, 0),
        byStatus: examCounts,
      },
      questions: {
        total: Object.values(questionCounts).reduce((acc, n) => acc + n, 0),
        byStatus: questionCounts,
        flaggedCount: flaggedQuestionsCount,
      },
      reports: {
        openCount: openReportsCount,
        inReviewCount: inReviewReportsCount,
        resolvedCount: resolvedReportsCount,
      },
      academic: {
        coursesCount,
        areasCount,
        attemptsCount,
      },
    },
  });
}

export async function listAuditLogsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listAuditLogsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(reply, parsed.error);
    return;
  }

  const { entityType, entityId, actorId, action, limit, offset } = parsed.data;
  const where: Prisma.AuditLogWhereInput = {};
  if (entityType) where.entityType = entityType;
  if (entityId) where.entityId = entityId;
  if (actorId) where.actorId = actorId;
  if (action) where.action = action;

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.auditLog.count({ where }),
  ]);

  reply.send({
    data: logs,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + logs.length < total,
    },
  });
}
