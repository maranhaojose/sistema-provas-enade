import type { FastifyReply, FastifyRequest } from "fastify";
import { Prisma, QuestionStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  createAreaSchema,
  createCourseSchema,
  listAreasQuerySchema,
  updateAreaSchema,
  updateCourseSchema,
  uuidParamSchema,
} from "../schemas/academic.schema.js";
import { recordAuditLog } from "../services/audit-log.js";

function toSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function listCoursesHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const courses = await prisma.course.findMany({
    where: { isActive: true },
    include: {
      areas: {
        where: { isActive: true },
        orderBy: { name: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  reply.send({ data: courses });
}

export async function createCourseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = createCourseSchema.safeParse(request.body);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para criação do curso.",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const course = await prisma.course.create({
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
      },
    });

    await recordAuditLog({
      actorId: request.user.sub,
      actorRole: request.user.role,
      action: "COURSE_CREATED",
      entityType: "Course",
      entityId: course.id,
      metadata: { code: course.code, name: course.name },
    });

    reply.status(201).send({ data: course });
  } catch (error) {
    if (isUniqueViolation(error)) {
      reply.status(409).send({
        error: "Conflict",
        message: "Já existe um curso com este código ou nome.",
      });
      return;
    }
    throw error;
  }
}

export async function updateCourseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = uuidParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de curso inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const parsed = updateCourseSchema.safeParse(request.body);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para atualização do curso.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const existing = await prisma.course.findUnique({
    where: { id: params.data.id },
    select: { id: true },
  });
  if (!existing) {
    reply.status(404).send({ error: "NotFound", message: "Curso não encontrado." });
    return;
  }

  try {
    const updated = await prisma.course.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description || null }
          : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      },
    });

    await recordAuditLog({
      actorId: request.user.sub,
      actorRole: request.user.role,
      action: "COURSE_UPDATED",
      entityType: "Course",
      entityId: updated.id,
      metadata: { isActive: updated.isActive },
    });

    reply.send({ data: updated });
  } catch (error) {
    if (isUniqueViolation(error)) {
      reply.status(409).send({
        error: "Conflict",
        message: "Código ou nome já utilizado por outro curso.",
      });
      return;
    }
    throw error;
  }
}

export async function listAreasHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listAreasQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Parâmetros inválidos.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const where: Prisma.AcademicAreaWhereInput = {};
  if (parsed.data.includeInactive !== "true") {
    where.isActive = true;
  }
  if (parsed.data.courseId) {
    where.courseId = parsed.data.courseId;
  }

  const areas = await prisma.academicArea.findMany({
    where,
    include: { course: { select: { id: true, code: true, name: true } } },
    orderBy: { name: "asc" },
  });

  reply.send({ data: areas });
}

export async function createAreaHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = createAreaSchema.safeParse(request.body);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para criação da área acadêmica.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const slug = parsed.data.slug ? toSlug(parsed.data.slug) : toSlug(parsed.data.name);

  try {
    const area = await prisma.academicArea.create({
      data: {
        name: parsed.data.name,
        slug,
        courseId: parsed.data.courseId ?? null,
        description: parsed.data.description || null,
      },
    });

    await recordAuditLog({
      actorId: request.user.sub,
      actorRole: request.user.role,
      action: "ACADEMIC_AREA_CREATED",
      entityType: "AcademicArea",
      entityId: area.id,
      metadata: { slug: area.slug, name: area.name },
    });

    reply.status(201).send({ data: area });
  } catch (error) {
    if (isUniqueViolation(error)) {
      reply.status(409).send({
        error: "Conflict",
        message: "Já existe uma área acadêmica com este slug.",
      });
      return;
    }
    throw error;
  }
}

export async function updateAreaHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = uuidParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de área inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const parsed = updateAreaSchema.safeParse(request.body);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para atualização da área acadêmica.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const existing = await prisma.academicArea.findUnique({
    where: { id: params.data.id },
    select: { id: true },
  });
  if (!existing) {
    reply.status(404).send({ error: "NotFound", message: "Área acadêmica não encontrada." });
    return;
  }

  try {
    const updated = await prisma.academicArea.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.slug ? { slug: toSlug(parsed.data.slug) } : {}),
        ...(parsed.data.courseId !== undefined ? { courseId: parsed.data.courseId } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description || null }
          : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      },
    });

    await recordAuditLog({
      actorId: request.user.sub,
      actorRole: request.user.role,
      action: "ACADEMIC_AREA_UPDATED",
      entityType: "AcademicArea",
      entityId: updated.id,
      metadata: { isActive: updated.isActive },
    });

    reply.send({ data: updated });
  } catch (error) {
    if (isUniqueViolation(error)) {
      reply.status(409).send({
        error: "Conflict",
        message: "Slug já utilizado por outra área acadêmica.",
      });
      return;
    }
    throw error;
  }
}

export async function getAcademicOverviewHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const [questions, answers, professorProfiles] = await Promise.all([
    prisma.question.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        area: true,
        difficulty: true,
        status: true,
        explanation: true,
        correctLetter: true,
      },
    }),
    prisma.studentAnswer.findMany({
      select: {
        isCorrect: true,
        question: { select: { area: true } },
      },
    }),
    prisma.professorProfile.findMany({
      include: {
        user: { select: { name: true, email: true, isActive: true } },
        _count: { select: { authoredQuestions: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const areaCoverageMap = new Map<
    string,
    {
      area: string;
      total: number;
      approved: number;
      pendingReview: number;
      missingAnswerKey: number;
      missingExplanation: number;
    }
  >();

  for (const q of questions) {
    const current = areaCoverageMap.get(q.area) ?? {
      area: q.area,
      total: 0,
      approved: 0,
      pendingReview: 0,
      missingAnswerKey: 0,
      missingExplanation: 0,
    };
    current.total += 1;
    if (q.status === QuestionStatus.APPROVED) current.approved += 1;
    if (q.status === QuestionStatus.PENDING_REVIEW) current.pendingReview += 1;
    if (!q.correctLetter) current.missingAnswerKey += 1;
    if (!q.explanation.trim()) current.missingExplanation += 1;
    areaCoverageMap.set(q.area, current);
  }

  const performanceMap = new Map<
    string,
    { area: string; totalAnswers: number; correctAnswers: number }
  >();

  for (const ans of answers) {
    const area = ans.question.area;
    const current = performanceMap.get(area) ?? {
      area,
      totalAnswers: 0,
      correctAnswers: 0,
    };
    current.totalAnswers += 1;
    if (ans.isCorrect) current.correctAnswers += 1;
    performanceMap.set(area, current);
  }

  reply.send({
    data: {
      bankCoverageByArea: Array.from(areaCoverageMap.values()).sort((a, b) =>
        a.area.localeCompare(b.area),
      ),
      studentPerformanceByArea: Array.from(performanceMap.values()).map((row) => ({
        ...row,
        accuracy:
          row.totalAnswers > 0 ? Math.round((row.correctAnswers / row.totalAnswers) * 100) : 0,
      })),
      professorsSummary: professorProfiles.map((p) => ({
        profileId: p.id,
        name: p.user.name,
        email: p.user.email,
        department: p.department,
        isVerified: p.isVerified,
        isActive: p.user.isActive,
        authoredQuestionsCount: p._count.authoredQuestions,
      })),
    },
  });
}
