import type { FastifyReply, FastifyRequest } from "fastify";
import { ExamStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  bulkAnswerKeySchema,
  createExamSchema,
  examIdParamSchema,
  examQuestionParamsSchema,
  importAnswerKeyTextSchema,
  listExamsQuerySchema,
  updateExamQuestionSchema,
  updateExamStatusSchema,
  uploadExamMetadataSchema,
} from "../schemas/exam.schema.js";
import { recordAuditLog } from "../services/audit-log.js";
import { buildExamValidationReport } from "../services/exam-validation.js";
import {
  extractAnswerKeyFromPdfBuffer,
  extractAnswerKeyFromText,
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

async function readMultipartPdf(request: FastifyRequest): Promise<{
  fields: Record<string, string>;
  fileBuffer: Buffer | null;
  fileName: string | null;
  isValidPdf: boolean;
}> {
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

  const isPdfMime = fileMimeType === "application/pdf";
  const isPdfExt = Boolean(fileName?.toLowerCase().endsWith(".pdf"));
  const isValidPdf = Boolean(
    fileBuffer && (isPdfMime || isPdfExt) && isValidPdfBuffer(fileBuffer),
  );

  return { fields, fileBuffer, fileName, isValidPdf };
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

export async function getPublishedExamByIdHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = examIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    sendValidationError(reply, "ID de prova inválido.", parsed.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: parsed.data.id, deletedAt: null, status: ExamStatus.PUBLISHED },
    include: examDetailInclude,
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova publicada não encontrada." });
    return;
  }

  reply.send({ data: toExamDetail(exam) });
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

export async function previewExamPdfHandler(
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

  const { fields, fileBuffer, fileName, isValidPdf } = await readMultipartPdf(request);
  if (!isValidPdf || !fileBuffer) {
    reply.status(400).send({
      error: "ValidationError",
      message: "Arquivo ausente ou inválido. Envie um arquivo PDF válido (.pdf).",
    });
    return;
  }

  const defaultArea = fields.course?.trim() || fields.area?.trim() || "Conhecimentos Gerais";
  const extraction = await extractQuestionsFromPdfBuffer(fileBuffer, defaultArea);

  reply.send({
    data: {
      fileName,
      totalPages: extraction.totalPages,
      questions: extraction.questions,
    },
    warnings: extraction.warnings,
  });
}

export async function createExamHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const parsed = createExamSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(reply, "Dados inválidos para criação da prova.", parsed.error.flatten());
    return;
  }

  const data = parsed.data;
  const createdExam = await prisma.$transaction(async (tx) => {
    const exam = await tx.exam.create({
      data: {
        title: data.title,
        year: data.year,
        course: data.course,
        description: data.description || null,
        status: ExamStatus.DRAFT,
      },
    });

    for (const q of data.questions) {
      await tx.question.create({
        data: {
          examId: exam.id,
          number: q.number,
          area: q.area,
          difficulty: q.difficulty,
          contextText: q.contextText,
          supportText: q.supportText?.trim() ? q.supportText.trim() : null,
          prompt: q.prompt,
          correctLetter: q.correctLetter,
          explanation: q.explanation ?? "",
          alternatives: {
            create: q.alternatives.map((alt) => ({
              letter: alt.letter,
              text: alt.text,
            })),
          },
        },
      });
    }

    await recordAuditLog(
      {
        actorId: request.user.sub,
        actorRole: request.user.role,
        action: "EXAM_CREATED",
        entityType: "Exam",
        entityId: exam.id,
        metadata: { title: exam.title, questionsCount: data.questions.length },
      },
      tx,
    );

    return tx.exam.findUniqueOrThrow({
      where: { id: exam.id },
      include: examDetailInclude,
    });
  });

  reply.status(201).send({ data: toExamDetail(createdExam) });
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

  const { fields, fileBuffer, fileName, isValidPdf } = await readMultipartPdf(request);

  const parsedMeta = uploadExamMetadataSchema.safeParse(fields);
  if (!parsedMeta.success) {
    sendValidationError(
      reply,
      "Dados da prova inválidos para importação.",
      parsedMeta.error.flatten(),
    );
    return;
  }

  if (!isValidPdf || !fileBuffer) {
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

    await recordAuditLog(
      {
        actorId: request.user.sub,
        actorRole: request.user.role,
        action: "EXAM_UPLOADED",
        entityType: "Exam",
        entityId: exam.id,
        metadata: {
          title: exam.title,
          sourceFileName: fileName,
          extractedCount: extraction.questions.length,
        },
      },
      tx,
    );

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

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "EXAM_STATUS_UPDATED",
    entityType: "Exam",
    entityId: exam.id,
    metadata: { from: exam.status, to: targetStatus, notes: body.data.notes ?? null },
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

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "EXAM_PUBLISHED",
    entityType: "Exam",
    entityId: exam.id,
    metadata: { title: exam.title, questionsCount: exam.questions.length },
  });

  reply.send({ data: toExamSummary(published) });
}

export async function addExamQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examIdParamSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "ID de prova inválido.", params.error.flatten());
    return;
  }

  const body = updateExamQuestionSchema.safeParse(request.body);
  if (!body.success) {
    sendValidationError(reply, "Dados inválidos para questão.", body.error.flatten());
    return;
  }

  const exam = await prisma.exam.findFirst({
    where: { id: params.data.id, deletedAt: null },
    select: { id: true },
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const data = body.data;
  const created = await prisma.question.create({
    data: {
      examId: exam.id,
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
    include: { alternatives: { orderBy: { letter: "asc" } } },
  });

  reply.status(201).send({
    data: {
      id: created.id,
      examId: created.examId ?? exam.id,
      number: created.number,
      area: created.area,
      areaSlug: created.areaSlug,
      difficulty: created.difficulty,
      contextText: created.contextText,
      supportText: created.supportText,
      prompt: created.prompt,
      correctLetter: created.correctLetter,
      explanation: created.explanation,
      alternatives: created.alternatives.map((alt) => ({
        id: alt.id,
        letter: alt.letter,
        text: alt.text,
      })),
      updatedAt: created.updatedAt.toISOString(),
      deletedAt: null,
    },
  });
}

export async function deleteExamQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const params = examQuestionParamsSchema.safeParse(request.params);
  if (!params.success) {
    sendValidationError(reply, "Parâmetros inválidos.", params.error.flatten());
    return;
  }

  const { id: examId, questionId } = params.data;
  const existing = await prisma.question.findFirst({
    where: { id: questionId, examId, deletedAt: null, exam: { deletedAt: null } },
    select: { id: true },
  });

  if (!existing) {
    reply.status(404).send({ error: "NotFound", message: "Questão não encontrada nesta prova." });
    return;
  }

  const now = new Date();
  await prisma.question.update({
    where: { id: questionId },
    data: { deletedAt: now },
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "EXAM_QUESTION_DELETED",
    entityType: "Question",
    entityId: questionId,
    metadata: { examId },
  });

  reply.send({ message: "Questão removida logicamente da prova.", id: questionId });
}

export async function importAnswerKeyHandler(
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

  let answerKeyMap: Map<number, "A" | "B" | "C" | "D" | "E">;
  if (request.isMultipart()) {
    const { fileBuffer, isValidPdf } = await readMultipartPdf(request);
    if (!isValidPdf || !fileBuffer) {
      reply.status(400).send({
        error: "ValidationError",
        message: "Envie um arquivo PDF válido contendo o gabarito.",
      });
      return;
    }
    answerKeyMap = await extractAnswerKeyFromPdfBuffer(fileBuffer);
  } else {
    const parsed = importAnswerKeyTextSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(reply, "Texto de gabarito inválido.", parsed.error.flatten());
      return;
    }
    answerKeyMap = extractAnswerKeyFromText(parsed.data.text);
  }

  if (answerKeyMap.size === 0) {
    reply.status(422).send({
      error: "AnswerKeyExtractionFailed",
      message: "Nenhuma resposta no formato '1 - A' foi identificada no gabarito.",
    });
    return;
  }

  const updates = exam.questions
    .filter((q) => answerKeyMap.has(q.number))
    .map((q) =>
      prisma.question.update({
        where: { id: q.id },
        data: { correctLetter: answerKeyMap.get(q.number)! },
      }),
    );

  if (updates.length > 0) {
    await prisma.$transaction(updates);
  }

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "EXAM_ANSWER_KEY_IMPORTED",
    entityType: "Exam",
    entityId: exam.id,
    metadata: { matchedCount: updates.length, parsedPairs: answerKeyMap.size },
  });

  const refreshed = await prisma.exam.findUniqueOrThrow({
    where: { id: exam.id },
    include: examDetailInclude,
  });

  reply.send({
    data: toExamDetail(refreshed),
    matchedCount: updates.length,
    parsedPairs: answerKeyMap.size,
  });
}

export async function deleteExamHandler(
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
    select: { id: true, title: true },
  });

  if (!exam) {
    reply.status(404).send({ error: "NotFound", message: "Prova não encontrada." });
    return;
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.exam.update({
      where: { id: exam.id },
      data: { deletedAt: now, status: ExamStatus.ARCHIVED },
    }),
    prisma.question.updateMany({
      where: { examId: exam.id, deletedAt: null },
      data: { deletedAt: now },
    }),
  ]);

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "EXAM_DELETED",
    entityType: "Exam",
    entityId: exam.id,
    metadata: { title: exam.title },
  });

  reply.send({ message: "Prova removida logicamente preservando o histórico de respostas.", id: exam.id });
}
