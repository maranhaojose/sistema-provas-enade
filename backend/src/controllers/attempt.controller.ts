import type { FastifyReply, FastifyRequest } from "fastify";
import { QuestionStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  attemptIdParamSchema,
  createAttemptSchema,
  submitAnswerSchema,
} from "../schemas/attempt.schema.js";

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
