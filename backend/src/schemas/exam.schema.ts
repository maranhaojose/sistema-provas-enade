import { ExamStatus } from "@prisma/client";
import { z } from "zod";

const CURRENT_MAX_YEAR = new Date().getFullYear() + 1;

export const alternativeLetterSchema = z.enum(["A", "B", "C", "D", "E"]);
export const questionDifficultySchema = z.enum(["easy", "medium", "hard"]);
export const examStatusSchema = z.nativeEnum(ExamStatus);

export const listExamsQuerySchema = z.object({
  status: examStatusSchema.optional(),
  year: z.coerce.number().int().min(2004).max(CURRENT_MAX_YEAR).optional(),
  search: z.string().trim().optional(),
});

export const examIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const examQuestionParamsSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid(),
});

export const uploadExamMetadataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, "Informe um título com pelo menos 4 caracteres.")
    .max(120, "O título deve ter no máximo 120 caracteres."),
  year: z.coerce
    .number()
    .int("O ano deve ser um número inteiro.")
    .min(2004, "O ENADE começou em 2004.")
    .max(CURRENT_MAX_YEAR, `O ano não pode ser superior a ${CURRENT_MAX_YEAR}.`),
  course: z
    .string()
    .trim()
    .min(3, "Informe o curso ou área da prova.")
    .max(100, "O nome do curso deve ter no máximo 100 caracteres."),
  description: z
    .string()
    .trim()
    .max(400, "A descrição deve ter no máximo 400 caracteres.")
    .optional(),
});

export const updateExamQuestionSchema = z.object({
  number: z
    .number()
    .int("O número da questão deve ser inteiro.")
    .min(1, "O número da questão deve ser maior que zero."),
  area: z.string().trim().min(2, "Informe a disciplina ou área."),
  difficulty: questionDifficultySchema,
  contextText: z
    .string()
    .trim()
    .min(10, "O enunciado/contexto deve ter pelo menos 10 caracteres."),
  supportText: z.string().trim().nullable().optional(),
  prompt: z.string().trim().min(5, "Informe o comando da questão."),
  correctLetter: alternativeLetterSchema.nullable(),
  explanation: z.string().trim().optional().default(""),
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

export const bulkAnswerKeySchema = z.object({
  items: z
    .array(
      z.object({
        questionId: z.string().uuid("ID de questão inválido."),
        correctLetter: alternativeLetterSchema,
      }),
    )
    .min(1, "Informe ao menos uma resposta para o gabarito."),
});

export const updateExamStatusSchema = z.object({
  status: examStatusSchema,
  notes: z.string().trim().max(300).optional(),
});

export const createExamSchema = uploadExamMetadataSchema.extend({
  questions: z.array(updateExamQuestionSchema).optional().default([]),
});

export const importAnswerKeyTextSchema = z.object({
  text: z.string().trim().min(2, "Informe o texto do gabarito para importação."),
});
