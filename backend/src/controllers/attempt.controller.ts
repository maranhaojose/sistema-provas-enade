import type { FastifyReply, FastifyRequest } from "fastify";
import { QuestionStatus, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  attemptIdParamSchema,
  createAttemptSchema,
  submitAnswerSchema,
} from "../schemas/attempt.schema.js";

function toAreaSlug(area: string): string {
  return area
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function getMyStudySummaryHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (request.user.role !== UserRole.STUDENT || !request.user.profileId) {
    reply.send({
      data: {
        totalAnswered: 0,
        totalCorrect: 0,
        accuracyPercent: 0,
        completedExams: 0,
        weeklyAnswered: 0,
        weeklyGoalTarget: 20,
        byArea: [],
      },
    });
    return;
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [studentProfile, completedExams, answers] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: request.user.profileId },
      select: { weeklyGoalTarget: true },
    }),
    prisma.attempt.count({
      where: {
        studentId: request.user.profileId,
        finishedAt: { not: null },
      },
    }),
    prisma.studentAnswer.findMany({
      where: {
        attempt: { studentId: request.user.profileId },
      },
      select: {
        questionId: true,
        isCorrect: true,
        answeredAt: true,
        question: {
          select: {
            area: true,
            areaSlug: true,
          },
        },
      },
      orderBy: { answeredAt: "asc" },
    }),
  ]);

  const totalAnswered = answers.length;
  const totalCorrect = answers.filter((item) => item.isCorrect).length;
  const accuracyPercent =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const weeklyAnswered = answers.filter((item) => item.answeredAt >= sevenDaysAgo).length;

  const areaBuckets = new Map<
    string,
    {
      areaSlug: string;
      area: string;
      uniqueQuestionIds: Set<string>;
      totalAnswers: number;
      correctAnswers: number;
    }
  >();

  for (const item of answers) {
    const areaName = item.question.area.trim() || "Geral";
    const slug = item.question.areaSlug?.trim() || toAreaSlug(areaName) || "geral";
    let bucket = areaBuckets.get(slug);
    if (!bucket) {
      bucket = {
        areaSlug: slug,
        area: areaName,
        uniqueQuestionIds: new Set<string>(),
        totalAnswers: 0,
        correctAnswers: 0,
      };
      areaBuckets.set(slug, bucket);
    }
    bucket.uniqueQuestionIds.add(item.questionId);
    bucket.totalAnswers += 1;
    if (item.isCorrect) {
      bucket.correctAnswers += 1;
    }
  }

  const byArea = Array.from(areaBuckets.values()).map((bucket) => ({
    areaSlug: bucket.areaSlug,
    area: bucket.area,
    answeredQuestions: bucket.uniqueQuestionIds.size,
    totalAnswers: bucket.totalAnswers,
    correctAnswers: bucket.correctAnswers,
    accuracyPercent:
      bucket.totalAnswers > 0
        ? Math.round((bucket.correctAnswers / bucket.totalAnswers) * 100)
        : 0,
  }));

  reply.send({
    data: {
      totalAnswered,
      totalCorrect,
      accuracyPercent,
      completedExams,
      weeklyAnswered,
      weeklyGoalTarget: studentProfile?.weeklyGoalTarget ?? 20,
      byArea,
    },
  });
}

export async function createAttemptHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = createAttemptSchema.safeParse(request.body);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados inválidos para iniciar tentativa.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const attempt = await prisma.attempt.create({
    data: {
      studentId: request.user.profileId,
      title: parsed.data.title,
    },
  });

  reply.status(201).send({ data: attempt });
}

export async function listMyAttemptsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const attempts = await prisma.attempt.findMany({
    where: { studentId: request.user.profileId },
    include: {
      answers: {
        select: { id: true, questionId: true, selectedLetter: true, isCorrect: true, answeredAt: true },
      },
    },
    orderBy: { startedAt: "desc" },
  });

  const formatted = attempts.map((attempt) => {
    const totalAnswered = attempt.answers.length;
    const correctCount = attempt.answers.filter((a) => a.isCorrect).length;
    return {
      id: attempt.id,
      title: attempt.title,
      startedAt: attempt.startedAt.toISOString(),
      finishedAt: attempt.finishedAt ? attempt.finishedAt.toISOString() : null,
      totalAnswered,
      correctCount,
      accuracy: totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0,
    };
  });

  reply.send({ data: formatted });
}

export async function getAttemptByIdHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = attemptIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de tentativa inválido.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const attempt = await prisma.attempt.findFirst({
    where: { id: parsed.data.id, studentId: request.user.profileId },
    include: {
      answers: {
        orderBy: { answeredAt: "asc" },
        include: {
          question: {
            select: {
              id: true,
              number: true,
              area: true,
              difficulty: true,
              prompt: true,
              correctLetter: true,
              explanation: true,
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    reply.status(404).send({ error: "NotFound", message: "Tentativa não encontrada." });
    return;
  }

  reply.send({ data: attempt });
}

export async function submitAnswerHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = attemptIdParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de tentativa inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const body = submitAnswerSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Dados de resposta inválidos.",
      details: body.error.flatten(),
    });
    return;
  }

  const attempt = await prisma.attempt.findFirst({
    where: { id: params.data.id, studentId: request.user.profileId },
    select: { id: true, finishedAt: true },
  });

  if (!attempt) {
    reply.status(404).send({ error: "NotFound", message: "Tentativa não encontrada." });
    return;
  }

  if (attempt.finishedAt) {
    reply.status(409).send({
      error: "AttemptAlreadyFinished",
      message: "Esta tentativa já foi finalizada.",
    });
    return;
  }

  const question = await prisma.question.findFirst({
    where: {
      id: body.data.questionId,
      deletedAt: null,
      status: QuestionStatus.APPROVED,
    },
    select: { id: true, correctLetter: true, explanation: true },
  });

  if (!question) {
    reply.status(404).send({ error: "NotFound", message: "Questão não encontrada." });
    return;
  }

  const isCorrect =
    question.correctLetter !== null &&
    question.correctLetter.toUpperCase() === body.data.selectedLetter;

  const answer = await prisma.studentAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId: attempt.id,
        questionId: question.id,
      },
    },
    create: {
      attemptId: attempt.id,
      questionId: question.id,
      selectedLetter: body.data.selectedLetter,
      isCorrect,
    },
    update: {
      selectedLetter: body.data.selectedLetter,
      isCorrect,
      answeredAt: new Date(),
    },
  });

  reply.send({
    data: answer,
    feedback: {
      isCorrect,
      correctLetter: question.correctLetter,
      explanation: question.explanation,
    },
  });
}

export async function finishAttemptHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = attemptIdParamSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({
      error: "ValidationError",
      message: "ID de tentativa inválido.",
      details: params.error.flatten(),
    });
    return;
  }

  const attempt = await prisma.attempt.findFirst({
    where: { id: params.data.id, studentId: request.user.profileId },
    include: { answers: true },
  });

  if (!attempt) {
    reply.status(404).send({ error: "NotFound", message: "Tentativa não encontrada." });
    return;
  }

  const finished = attempt.finishedAt
    ? attempt
    : await prisma.attempt.update({
        where: { id: attempt.id },
        data: { finishedAt: new Date() },
        include: { answers: true },
      });

  const totalAnswered = finished.answers.length;
  const correctCount = finished.answers.filter((a) => a.isCorrect).length;

  reply.send({
    data: {
      id: finished.id,
      title: finished.title,
      startedAt: finished.startedAt.toISOString(),
      finishedAt: finished.finishedAt?.toISOString() ?? null,
      totalAnswered,
      correctCount,
      accuracy: totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0,
    },
  });
}
