import { FastifyReply, FastifyRequest } from "fastify";
import { Prisma, QuestionStatus, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  getQuestionParamsSchema,
  listMyQuestionsQuerySchema,
  listQuestionsQuerySchema,
  upsertQuestionSchema,
} from "../schemas/question.schema.js";
import { recordAuditLog } from "../services/audit-log.js";

function toAreaSlug(area: string): string {
  return area
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const questionInclude = {
  alternatives: {
    orderBy: { letter: "asc" as const },
  },
  exam: {
    select: {
      id: true,
      title: true,
      year: true,
      course: true,
    },
  },
} as const;

export async function listQuestionsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const parseResult = listQuestionsQuerySchema.safeParse(request.query);
  if (!parseResult.success) {
    return reply.status(400).send({
      error: "Invalid query parameters",
      details: parseResult.error.format(),
    });
  }

  const { area, areaSlug, difficulty, examId, search, limit, offset } = parseResult.data;

  // Questões removidas logicamente, pendentes de moderação ou de provas não publicadas
  // não aparecem no catálogo público.
  const whereClause: Prisma.QuestionWhereInput = {
    deletedAt: null,
    status: QuestionStatus.APPROVED,
    OR: [{ examId: null }, { exam: { status: "PUBLISHED", deletedAt: null } }],
  };
  if (area) whereClause.area = area;
  if (areaSlug) whereClause.areaSlug = areaSlug;
  if (difficulty) whereClause.difficulty = difficulty;
  if (examId) whereClause.examId = examId;
  if (search) {
    whereClause.AND = [
      {
        OR: [
          { contextText: { contains: search, mode: "insensitive" } },
          { prompt: { contains: search, mode: "insensitive" } },
          { area: { contains: search, mode: "insensitive" } },
        ],
      },
    ];
  }

  const [questions, total] = await Promise.all([
    prisma.question.findMany({
      where: whereClause,
      include: questionInclude,
      orderBy: [{ number: "asc" }, { createdAt: "desc" }],
      take: limit,
      skip: offset,
    }),
    prisma.question.count({ where: whereClause }),
  ]);

  return reply.send({
    data: questions,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + questions.length < total,
    },
  });
}

export async function getQuestionByIdHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const parseResult = getQuestionParamsSchema.safeParse(request.params);
  if (!parseResult.success) {
    return reply.status(400).send({
      error: "Invalid question ID format",
      details: parseResult.error.format(),
    });
  }

  const { id } = parseResult.data;

  const question = await prisma.question.findFirst({
    where: {
      id,
      deletedAt: null,
      status: QuestionStatus.APPROVED,
      OR: [{ examId: null }, { exam: { status: "PUBLISHED", deletedAt: null } }],
    },
    include: {
      ...questionInclude,
      exam: true,
    },
  });

  if (!question) {
    return reply.status(404).send({ error: "Question not found" });
  }

  return reply.send({ data: question });
}

export async function listMyQuestionsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const parsed = listMyQuestionsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Parâmetros de listagem inválidos.",
      details: parsed.error.flatten(),
    });
  }

  const { status, area, difficulty, limit, offset } = parsed.data;
  const where: Prisma.QuestionWhereInput = {
    deletedAt: null,
  };

  if (request.user.role === UserRole.PROFESSOR) {
    where.authorId = request.user.profileId;
  }
  if (status) where.status = status;
  if (area) where.area = area;
  if (difficulty) where.difficulty = difficulty;

  const [questions, total] = await Promise.all([
    prisma.question.findMany({
      where,
      include: questionInclude,
      orderBy: { updatedAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.question.count({ where }),
  ]);

  return reply.send({
    data: questions,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + questions.length < total,
    },
  });
}

export async function createQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const parsed = upsertQuestionSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Dados da questão inválidos.",
      details: parsed.error.flatten(),
    });
  }

  const data = parsed.data;
  if (data.submitForReview && !data.correctLetter) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Defina o gabarito antes de enviar a questão para revisão.",
    });
  }

  const isAdmin = request.user.role === UserRole.ADMIN;
  const initialStatus = isAdmin
    ? data.submitForReview
      ? QuestionStatus.PENDING_REVIEW
      : QuestionStatus.APPROVED
    : data.submitForReview
      ? QuestionStatus.PENDING_REVIEW
      : QuestionStatus.DRAFT;

  const created = await prisma.question.create({
    data: {
      examId: data.examId ?? null,
      authorId: request.user.role === UserRole.PROFESSOR ? request.user.profileId : null,
      number: data.number,
      area: data.area,
      areaSlug: data.areaSlug?.trim() || toAreaSlug(data.area),
      difficulty: data.difficulty,
      contextText: data.contextText,
      supportText: data.supportText?.trim() ? data.supportText.trim() : null,
      prompt: data.prompt,
      correctLetter: data.correctLetter ?? null,
      explanation: data.explanation ?? "",
      status: initialStatus,
      alternatives: {
        create: data.alternatives.map((alt) => ({
          letter: alt.letter,
          text: alt.text,
        })),
      },
    },
    include: questionInclude,
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "QUESTION_CREATED",
    entityType: "Question",
    entityId: created.id,
    metadata: { status: created.status, area: created.area },
  });

  return reply.status(201).send({ data: created });
}

export async function updateQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const params = getQuestionParamsSchema.safeParse(request.params);
  if (!params.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "ID de questão inválido.",
      details: params.error.flatten(),
    });
  }

  const parsed = upsertQuestionSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Dados da questão inválidos.",
      details: parsed.error.flatten(),
    });
  }

  const existing = await prisma.question.findFirst({
    where: { id: params.data.id, deletedAt: null },
    select: { id: true, authorId: true, status: true },
  });

  if (!existing) {
    return reply.status(404).send({
      error: "NotFound",
      message: "Questão não encontrada.",
    });
  }

  const isAdmin = request.user.role === UserRole.ADMIN;
  if (!isAdmin && existing.authorId !== request.user.profileId) {
    return reply.status(403).send({
      error: "Forbidden",
      message: "Você só pode editar questões de sua própria autoria.",
    });
  }

  const data = parsed.data;
  if (data.submitForReview && !data.correctLetter) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Defina o gabarito antes de enviar a questão para revisão.",
    });
  }

  const nextStatus = isAdmin
    ? existing.status
    : data.submitForReview
      ? QuestionStatus.PENDING_REVIEW
      : QuestionStatus.DRAFT;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.alternative.deleteMany({ where: { questionId: existing.id } });

    return tx.question.update({
      where: { id: existing.id },
      data: {
        number: data.number,
        area: data.area,
        areaSlug: data.areaSlug?.trim() || toAreaSlug(data.area),
        difficulty: data.difficulty,
        contextText: data.contextText,
        supportText: data.supportText?.trim() ? data.supportText.trim() : null,
        prompt: data.prompt,
        correctLetter: data.correctLetter ?? null,
        explanation: data.explanation ?? "",
        status: nextStatus,
        moderationNotes: isAdmin ? undefined : null,
        alternatives: {
          create: data.alternatives.map((alt) => ({
            letter: alt.letter,
            text: alt.text,
          })),
        },
      },
      include: questionInclude,
    });
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "QUESTION_UPDATED",
    entityType: "Question",
    entityId: updated.id,
    metadata: { status: updated.status },
  });

  return reply.send({ data: updated });
}

export async function submitQuestionForReviewHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const params = getQuestionParamsSchema.safeParse(request.params);
  if (!params.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "ID de questão inválido.",
      details: params.error.flatten(),
    });
  }

  const existing = await prisma.question.findFirst({
    where: { id: params.data.id, deletedAt: null },
    include: questionInclude,
  });

  if (!existing) {
    return reply.status(404).send({
      error: "NotFound",
      message: "Questão não encontrada.",
    });
  }

  if (
    request.user.role !== UserRole.ADMIN &&
    existing.authorId !== request.user.profileId
  ) {
    return reply.status(403).send({
      error: "Forbidden",
      message: "Você só pode submeter questões de sua própria autoria.",
    });
  }

  if (!existing.correctLetter || existing.alternatives.length < 5) {
    return reply.status(422).send({
      error: "ValidationError",
      message: "A questão precisa ter 5 alternativas e gabarito definido antes da submissão.",
    });
  }

  const updated = await prisma.question.update({
    where: { id: existing.id },
    data: { status: QuestionStatus.PENDING_REVIEW },
    include: questionInclude,
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "QUESTION_SUBMITTED",
    entityType: "Question",
    entityId: updated.id,
  });

  return reply.send({ data: updated });
}

export async function deleteQuestionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const params = getQuestionParamsSchema.safeParse(request.params);
  if (!params.success) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "ID de questão inválido.",
      details: params.error.flatten(),
    });
  }

  const existing = await prisma.question.findFirst({
    where: { id: params.data.id, deletedAt: null },
    select: { id: true, authorId: true },
  });

  if (!existing) {
    return reply.status(404).send({
      error: "NotFound",
      message: "Questão não encontrada.",
    });
  }

  if (
    request.user.role !== UserRole.ADMIN &&
    existing.authorId !== request.user.profileId
  ) {
    return reply.status(403).send({
      error: "Forbidden",
      message: "Você só pode excluir questões de sua própria autoria.",
    });
  }

  await prisma.question.update({
    where: { id: existing.id },
    data: {
      deletedAt: new Date(),
      status: QuestionStatus.ARCHIVED,
    },
  });

  await recordAuditLog({
    actorId: request.user.sub,
    actorRole: request.user.role,
    action: "QUESTION_DELETED",
    entityType: "Question",
    entityId: existing.id,
  });

  return reply.send({
    message: "Questão removida logicamente preservando histórico de respostas.",
    id: existing.id,
  });
}

export async function seedInitialQuestionsHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
) {
  const existingCount = await prisma.question.count({ where: { deletedAt: null } });
  if (existingCount > 0) {
    return reply.send({
      message: "Database already contains questions. Skipping seed.",
      count: existingCount,
    });
  }

  const exam = await prisma.exam.create({
    data: {
      title: "Simulado Geral ENADE - Computação",
      year: 2023,
      course: "Ciência da Computação / Engenharia de Software",
      description: "Banco de questões selecionadas dos exames ENADE.",
      status: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  const sampleQuestions = [
    {
      number: 1,
      area: "Algoritmos e Estruturas de Dados",
      areaSlug: "algoritmos-e-estruturas-de-dados",
      difficulty: "easy",
      contextText: "A busca binária é um algoritmo eficiente para encontrar um elemento em uma lista ordenada.",
      prompt: "Qual é a complexidade de tempo de pior caso do algoritmo de busca binária?",
      correctLetter: "B",
      explanation: "A busca binária divide o espaço de busca pela metade a cada passo, resultando em complexidade O(log n).",
      alternatives: [
        { letter: "A", text: "O(1)" },
        { letter: "B", text: "O(log n)" },
        { letter: "C", text: "O(n)" },
        { letter: "D", text: "O(n log n)" },
        { letter: "E", text: "O(n²)" },
      ],
    },
    {
      number: 2,
      area: "Banco de Dados",
      areaSlug: "banco-de-dados",
      difficulty: "medium",
      contextText: "A normalização de dados visa reduzir a redundância e eliminar anomalias de atualização.",
      prompt: "Uma tabela está na Terceira Forma Normal (3FN) se e somente se:",
      correctLetter: "C",
      explanation: "Para estar na 3FN, a relação deve estar na 2FN e nenhum atributo não-chave deve depender transitivamente da chave primária.",
      alternatives: [
        { letter: "A", text: "Todos os atributos possuem valores atômicos." },
        { letter: "B", text: "Não possui dependências parciais da chave primária composta." },
        { letter: "C", text: "Está na 2FN e não possui dependências transitivas." },
        { letter: "D", text: "Está na Forma Normal de Boyce-Codd." },
        { letter: "E", text: "Não existem chaves estrangeiras nulas." },
      ],
    },
  ];

  for (const q of sampleQuestions) {
    await prisma.question.create({
      data: {
        examId: exam.id,
        number: q.number,
        area: q.area,
        areaSlug: q.areaSlug,
        difficulty: q.difficulty,
        contextText: q.contextText,
        prompt: q.prompt,
        correctLetter: q.correctLetter,
        explanation: q.explanation,
        status: QuestionStatus.APPROVED,
        alternatives: {
          create: q.alternatives,
        },
      },
    });
  }

  return reply.status(201).send({
    message: "Initial sample questions created successfully",
    examId: exam.id,
    questionsInserted: sampleQuestions.length,
  });
}
