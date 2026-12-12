import type { FastifyReply, FastifyRequest } from "fastify";
import { Prisma, QuestionStatus, ReportStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  createQuestionReportSchema,
  listModerationQuestionsQuerySchema,
  listReportsQuerySchema,
  moderateQuestionSchema,
  resolveReportSchema,
  uuidParamSchema,
} from "../schemas/moderation.schema.js";
import { recordAuditLog } from "../services/audit-log.js";

export async function createQuestionReportHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = uuidParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de questão inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const body = createQuestionReportSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados da denúncia inválidos.",
      details: body.error.flatten(),
    });
    return;
  }

  const question = await prisma.question.findFirst({
    where: { id: params.data.id, deletedAt: null },
    select: { id: true },
  });

  if (!question) {
    reply.status(404).send({
      error: "NotFound",
      message: "Questão não encontrada.",
    });
    return;
  }

  const report = await prisma.$transaction(async (tx) => {
    const created = await tx.questionReport.create({
      data: {
        questionId: question.id,
        reporterId: request.user.sub,
        reason: body.data.reason,
        description: body.data.description,
      },
    });

    await tx.question.update({
      where: { id: question.id },
      data: { isFlagged: true },
    });

    await recordAuditLog(
      {
        actorId: request.user.sub,
        actorRole: request.user.role,
        action: "QUESTION_REPORTED",
        entityType: "QuestionReport",
        entityId: created.id,
        metadata: { questionId: question.id, reason: created.reason },
      },
      tx,
    );

    return created;
  });

  reply.status(201).send({ data: report });
}

export async function listModerationQuestionsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listModerationQuestionsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Parâmetros inválidos.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const { status, flaggedOnly, area, limit, offset } = parsed.data;
  const where: Prisma.QuestionWhereInput = { deletedAt: null };

  if (status) {
    where.status = status;
  } else if (flaggedOnly === "true") {
    where.isFlagged = true;
  } else {
    where.OR = [{ status: QuestionStatus.PENDING_REVIEW }, { isFlagged: true }];
  }

  if (area) where.area = area;

  const [questions, total] = await Promise.all([
    prisma.question.findMany({
      where,
      include: {
        alternatives: { orderBy: { letter: "asc" } },
        author: {
          include: { user: { select: { name: true, email: true } } },
        },
        reports: {
          where: { status: { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] } },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ isFlagged: "desc" }, { updatedAt: "asc" }],
      take: limit,
      skip: offset,
    }),
    prisma.question.count({ where }),
  ]);

  reply.send({
    data: questions,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + questions.length < total,
    },
  });
}

export async function moderateQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = uuidParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de questão inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const body = moderateQuestionSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados de moderação inválidos.",
      details: body.error.flatten(),
    });
    return;
  }

  const existing = await prisma.question.findFirst({
    where: { id: params.data.id, deletedAt: null },
    include: { alternatives: true },
  });

  if (!existing) {
    reply.status(404).send({ error: "NotFound", message: "Questão não encontrada." });
    return;
  }

  if (body.data.decision === "APPROVED") {
    if (!existing.correctLetter || existing.alternatives.length < 5) {
      reply.status(422).send({
        error: "ValidationError",
        message: "Não é possível aprovar questão sem 5 alternativas e gabarito definido.",
      });
      return;
    }
  }

  if (body.data.decision === "REJECTED" && !body.data.moderationNotes?.trim()) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Informe o motivo da rejeição em moderationNotes.",
    });
    return;
  }

  const updated = await prisma.question.update({
    where: { id: existing.id },
    data: {
      status: body.data.decision,
      moderationNotes: body.data.moderationNotes ?? null,
      moderatedById: request.user.profileId,
      moderatedAt: new Date(),
      ...(body.data.clearFlag ? { isFlagged: false } : {}),
      ...(body.data.decision === "ARCHIVED" ? { deletedAt: new Date() } : {}),
    },
    include: {
      alternatives: { orderBy: { letter: "asc" } },
    },
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: `QUESTION_${body.data.decision}`,
    entityType: "Question",
    entityId: updated.id,
    metadata: {
      moderationNotes: body.data.moderationNotes ?? null,
      clearFlag: body.data.clearFlag,
    },
  });

  reply.send({ data: updated });
}

export async function listReportsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listReportsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Parâmetros inválidos.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const { status, reason, questionId, limit, offset } = parsed.data;
  const where: Prisma.QuestionReportWhereInput = {};
  if (status) where.status = status;
  if (reason) where.reason = reason;
  if (questionId) where.questionId = questionId;

  const [reports, total] = await Promise.all([
    prisma.questionReport.findMany({
      where,
      include: {
        reporter: { select: { id: true, name: true, email: true, role: true } },
        question: {
          select: {
            id: true,
            number: true,
            area: true,
            prompt: true,
            status: true,
            isFlagged: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: limit,
      skip: offset,
    }),
    prisma.questionReport.count({ where }),
  ]);

  reply.send({
    data: reports,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + reports.length < total,
    },
  });
}

export async function resolveReportHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = uuidParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de denúncia inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const body = resolveReportSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para atualização da denúncia.",
      details: body.error.flatten(),
    });
    return;
  }

  const existing = await prisma.questionReport.findUnique({
    where: { id: params.data.id },
    select: { id: true, questionId: true },
  });

  if (!existing) {
    reply.status(404).send({ error: "NotFound", message: "Denúncia não encontrada." });
    return;
  }

  const isFinal =
    body.data.status === ReportStatus.RESOLVED ||
    body.data.status === ReportStatus.DISMISSED;

  const updated = await prisma.$transaction(async (tx) => {
    const report = await tx.questionReport.update({
      where: { id: existing.id },
      data: {
        status: body.data.status,
        resolutionNotes: body.data.resolutionNotes ?? null,
        ...(isFinal
          ? { resolvedById: request.user.profileId, resolvedAt: new Date() }
          : {}),
      },
    });

    if (isFinal) {
      const remainingOpen = await tx.questionReport.count({
        where: {
          questionId: existing.questionId,
          status: { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] },
        },
      });
      if (remainingOpen === 0) {
        await tx.question.update({
          where: { id: existing.questionId },
          data: { isFlagged: false },
        });
      }
    }

    await recordAuditLog(
      {
        actorId: request.user.sub,
        actorRole: request.user.role,
        action: `REPORT_${body.data.status}`,
        entityType: "QuestionReport",
        entityId: report.id,
        metadata: {
          questionId: existing.questionId,
          resolutionNotes: body.data.resolutionNotes ?? null,
        },
      },
      tx,
    );

    return report;
  });

  reply.send({ data: updated });
}
