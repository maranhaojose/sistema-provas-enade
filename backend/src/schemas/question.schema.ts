import { QuestionStatus } from "@prisma/client";
import { z } from "zod";
import { alternativeLetterSchema, questionDifficultySchema } from "./exam.schema.js";

export const listQuestionsQuerySchema = z.object({
  area: z.string().trim().optional(),
  areaSlug: z.string().trim().optional(),
  difficulty: questionDifficultySchema.optional(),
  examId: z.string().uuid().optional(),
  search: z.string().trim().optional(),
  limit: z.coerce.number().min(1).max(500).default(100),
  offset: z.coerce.number().min(0).default(0),
});

export const listMyQuestionsQuerySchema = z.object({
  status: z.nativeEnum(QuestionStatus).optional(),
  area: z.string().trim().optional(),
  difficulty: questionDifficultySchema.optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const getQuestionParamsSchema = z.object({
  id: z.string().uuid(),
});

export const upsertQuestionSchema = z.object({
  examId: z.string().uuid().nullable().optional(),
  number: z.number().int().min(1).optional().default(1),
  area: z.string().trim().min(2, "Informe a disciplina ou área."),
  areaSlug: z.string().trim().optional(),
  difficulty: questionDifficultySchema.default("medium"),
  contextText: z
    .string()
    .trim()
    .min(10, "O enunciado/contexto deve ter pelo menos 10 caracteres."),
  supportText: z.string().trim().nullable().optional(),
  prompt: z.string().trim().min(5, "Informe o comando da questão."),
  correctLetter: alternativeLetterSchema.nullable().optional(),
  explanation: z.string().trim().optional().default(""),
  submitForReview: z.boolean().optional().default(false),
  alternatives: z
    .array(
      z.object({
        letter: alternativeLetterSchema,
        text: z.string().trim().min(1, "Preencha o texto da alternativa."),
      }),
    )
    .length(5, "A questão deve conter exatamente 5 alternativas (A–E).")
    .refine(
      (items) => new Set(items.map((item) => item.letter)).size === 5,
      "As alternativas devem cobrir as letras A, B, C, D e E sem repetições.",
    ),
});
