import type { FastifyReply, FastifyRequest } from "fastify";
import { ExamStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  bulkAnswerKeySchema,
  examIdParamSchema,
  examQuestionParamsSchema,
  listExamsQuerySchema,
  updateExamQuestionSchema,
  updateExamStatusSchema,
  uploadExamMetadataSchema,
} from "../schemas/exam.schema.js";
import { buildExamValidationReport } from "../services/exam-validation.js";
import {
  extractQuestionsFromPdfBuffer,
  isValidPdfBuffer,
} from "../services/pdf-extractor.js";

const examDetailInclude = {
  questions: {
    where: { deletedAt: null },
    orderBy: { number: "asc" as const },
    include: {
      alternatives: {
        orderBy: { letter: "asc" as const },
      },
    },
  },
} as const;

type ExamWithQuestions = Prisma.ExamGetPayload<{
  include: typeof examDetailInclude;
}>;

function toExamSummary(exam: ExamWithQuestions) {
  const questions = exam.questions;
  return {
    id: exam.id,
    title: exam.title,
    year: exam.year,
    course: exam.course,
    description: exam.description,
    status: exam.status,
    sourceFileName: exam.sourceFileName,
    questionsCount: questions.length,
    answeredKeyCount: questions.filter((q) => q.correctLetter !== null).length,
    reviewedCount: questions.filter((q) => q.explanation.trim().length > 0).length,
    createdAt: exam.createdAt.toISOString(),
    updatedAt: exam.updatedAt.toISOString(),
    publishedAt: exam.publishedAt ? exam.publishedAt.toISOString() : null,
    deletedAt: exam.deletedAt ? exam.deletedAt.toISOString() : null,
  };
}

function toExamDetail(exam: ExamWithQuestions) {
  return {
    ...toExamSummary(exam),
    questions: exam.questions.map((question) => ({
      id: question.id,
      examId: question.examId ?? exam.id,
      number: question.number,
      area: question.area,
      areaSlug: question.areaSlug,
      difficulty: question.difficulty,
      contextText: question.contextText,
      supportText: question.supportText,
      prompt: question.prompt,
      correctLetter: question.correctLetter,
      explanation: question.explanation,
      alternatives: question.alternatives.map((alt) => ({
        id: alt.id,
        letter: alt.letter,
        text: alt.text,
      })),
      updatedAt: question.updatedAt.toISOString(),
      deletedAt: question.deletedAt ? question.deletedAt.toISOString() : null,
    })),
  };
}

function sendValidationError(
  reply: FastifyReply,
  message: string,
  details: unknown,
): void {
  reply.status(400).send({
    error: "ValidationError",
    message,
    details,
  });
}

export async function listExamsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = listExamsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(reply, "Parâmetros de listagem inválidos.", parsed.error.flatten());
    return;
  }

  const { status, year, search } = parsed.data;
  const where: Prisma.ExamWhereInput = { deletedAt: null };
  if (status) where.status = status;
  if (typeof year === "number") where.year = year;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { course: { contains: search, mode: "insensitive" } },
    ];
  }

  const exams = await prisma.exam.findMany({
    where,
    include: examDetailInclude,
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
  });

  reply.send({ data: exams.map(toExamSummary) });
}

export async function listPublishedExamsHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const exams = await prisma.exam.findMany({
    where: { deletedAt: null, status: ExamStatus.PUBLISHED },
    include: examDetailInclude,
    orderBy: [{ year: "desc" }, { publishedAt: "desc" }],
  });

  reply.send({ data: exams.map(toExamSummary) });
}

export async function getExamByIdHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = examIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    sendValidationError(reply, "ID de prova inválido.", parsed.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: parsed.data.id, deletedAt: null },
    include: examDetailInclude,
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  reply.send({ data: toExamDetail(exam) });
}

export async function uploadExamPdfHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.isMultipart()) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Envie os dados em formato multipart/form-data com o arquivo PDF.",
    });
    return;
  }

  const fields: Record<string, string> = {};
  let fileBuffer: Buffer | null = null;
  let fileName: string | null = null;
  let fileMimeType: string | null = null;

  for await (const part of request.parts()) {
    if (part.type === "file") {
      if (part.fieldname === "file" && !fileBuffer) {
        fileName = part.filename || "prova.pdf";
        fileMimeType = part.mimetype;
        fileBuffer = await part.toBuffer();
      } else {
        await part.toBuffer();
      }
    } else {
      fields[part.fieldname] = String(part.value ?? "");
    }
  }

  const parsedMeta = uploadExamMetadataSchema.safeParse(fields);
  if (!parsedMeta.success) {
    sendValidationError(
      reply,
      "Dados da prova inválidos para importação.",
      parsedMeta.error.flatten(),
    );
    return;
  }

  const isPdfMime = fileMimeType === "application/pdf";
  const isPdfExt = Boolean(fileName?.toLowerCase().endsWith(".pdf"));
  if (!fileBuffer || (!isPdfMime && !isPdfExt) || !isValidPdfBuffer(fileBuffer)) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Arquivo ausente ou inválido. Envie um arquivo PDF válido (.pdf).",
    });
    return;
  }

  const metadata = parsedMeta.data;
  const extraction = await extractQuestionsFromPdfBuffer(fileBuffer, metadata.course);

  const createdExam = await prisma.$transaction(async (tx) => {
    const exam = await tx.exam.create({
      data: {
        title: metadata.title,
        year: metadata.year,
        course: metadata.course,
        description: metadata.description || null,
        status: ExamStatus.DRAFT,
        sourceFileName: fileName,
      },
    });

    for (const q of extraction.questions) {
      await tx.question.create({
        data: {
          examId: exam.id,
          number: q.number,
          area: q.area,
          difficulty: q.difficulty,
          contextText: q.contextText,
          supportText: q.supportText,
          prompt: q.prompt,
          correctLetter: q.correctLetter,
          explanation: q.explanation,
          alternatives: {
            create: q.alternatives.map((alt) => ({
              letter: alt.letter,
              text: alt.text,
            })),
          },
        },
      });
    }

    return tx.exam.findUniqueOrThrow({
      where: { id: exam.id },
      include: examDetailInclude,
    });
  });

  reply.status(201).send({
    data: toExamDetail(createdExam),
    warnings: extraction.warnings,
  });
}

export async function updateExamQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examQuestionParamsSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "Parâmetros inválidos.", params.error.flatten());
    return;
  }

  const body = updateExamQuestionSchema.safeParse(request.body);
  if (!body.success) {
    sendValidationError(
      reply,
      "Dados inválidos ao atualizar questão.",
      body.error.flatten(),
    );
    return;
  }

  const { id: examId, questionId } = params.data;
  const existing = await prisma.question.findFirst({
    where: { id: questionId, examId, deletedAt: null, exam: { deletedAt: null } },
    select: { id: true },
  });

  if (!existing) {
    reply.status(404).send({
      error: "NotFound",
      message: "Questão não encontrada na prova informada.",
    });
    return;
  }

  const data = body.data;
  const updated = await prisma.$transaction(async (tx) => {
    await tx.alternative.deleteMany({ where: { questionId } });

    return tx.question.update({
      where: { id: questionId },
      data: {
        number: data.number,
        area: data.area,
        difficulty: data.difficulty,
        contextText: data.contextText,
        supportText: data.supportText?.trim() ? data.supportText.trim() : null,
        prompt: data.prompt,
        correctLetter: data.correctLetter,
        explanation: data.explanation ?? "",
        alternatives: {
          create: data.alternatives.map((alt) => ({
            letter: alt.letter,
            text: alt.text,
          })),
        },
      },
      include: {
        alternatives: { orderBy: { letter: "asc" } },
      },
    });
  });

  reply.send({
    data: {
      id: updated.id,
      examId: updated.examId ?? examId,
      number: updated.number,
      area: updated.area,
      areaSlug: updated.areaSlug,
      difficulty: updated.difficulty,
      contextText: updated.contextText,
      supportText: updated.supportText,
      prompt: updated.prompt,
      correctLetter: updated.correctLetter,
      explanation: updated.explanation,
      alternatives: updated.alternatives.map((alt) => ({
        id: alt.id,
        letter: alt.letter,
        text: alt.text,
      })),
      updatedAt: updated.updatedAt.toISOString(),
      deletedAt: updated.deletedAt ? updated.deletedAt.toISOString() : null,
    },
  });
}

export async function updateAnswerKeyHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examIdParamSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "ID de prova inválido.", params.error.flatten());
    return;
  }

  const body = bulkAnswerKeySchema.safeParse(request.body);
  if (!body.success) {
    sendValidationError(reply, "Gabarito inválido.", body.error.flatten());
    return;
  }

  const examId = params.data.id;
  const exam = await prisma.exam.findFirst({
    where: { id: examId, deletedAt: null },
    select: { id: true },
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const questionIds = body.data.items.map((item) => item.questionId);
  const ownedQuestions = await prisma.question.findMany({
    where: { id: { in: questionIds }, examId, deletedAt: null },
    select: { id: true },
  });

  if (ownedQuestions.length !== new Set(questionIds).size) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Uma ou mais questões informadas não pertencem a esta prova.",
    });
    return;
  }

  await prisma.$transaction(
    body.data.items.map((item) =>
      prisma.question.update({
        where: { id: item.questionId },
        data: { correctLetter: item.correctLetter },
      }),
    ),
  );

  const refreshed = await prisma.exam.findUniqueOrThrow({
    where: { id: examId },
    include: examDetailInclude,
  });

  reply.send({ data: toExamDetail(refreshed) });
}

export async function validateExamHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examIdParamSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "ID de prova inválido.", params.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: params.data.id, deletedAt: null },
    include: examDetailInclude,
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const report = buildExamValidationReport(exam.id, exam.questions);
  reply.send({ data: report });
}

export async function updateExamStatusHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examIdParamSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "ID de prova inválido.", params.error.flatten());
    return;
  }

  const body = updateExamStatusSchema.safeParse(request.body);
  if (!body.success) {
    sendValidationError(reply, "Status inválido.", body.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: params.data.id, deletedAt: null },
    include: examDetailInclude,
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const targetStatus = body.data.status;
  if (targetStatus === ExamStatus.VALIDATED || targetStatus === ExamStatus.PUBLISHED) {
    const report = buildExamValidationReport(exam.id, exam.questions);
    if (!report.isValid) {
      reply.status(422).send({
        error: "ExamValidationFailed",
        message: "A prova possui pendências e não pode avançar para este status.",
        validation: report,
      });
      return;
    }
  }

  const updated = await prisma.exam.update({
    where: { id: exam.id },
    data: {
      status: targetStatus,
      ...(targetStatus === ExamStatus.PUBLISHED && !exam.publishedAt
        ? { publishedAt: new Date() }
        : {}),
    },
    include: examDetailInclude,
  });

  reply.send({ data: toExamSummary(updated) });
}

export async function publishExamHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examIdParamSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "ID de prova inválido.", params.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: params.data.id, deletedAt: null },
    include: examDetailInclude,
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const report = buildExamValidationReport(exam.id, exam.questions);
  if (!report.isValid) {
    reply.status(422).send({
      error: "ExamValidationFailed",
      message: "Resolva todas as pendências da validação antes de publicar o simulado.",
      validation: report,
    });
    return;
  }

  const published = await prisma.exam.update({
    where: { id: exam.id },
    data: {
      status: ExamStatus.PUBLISHED,
      publishedAt: exam.publishedAt ?? new Date(),
    },
    include: examDetailInclude,
  });

  reply.send({ data: toExamSummary(published) });
}
