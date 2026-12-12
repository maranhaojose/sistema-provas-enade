import { QuestionStatus, ReportReason, ReportStatus } from "@prisma/client";
import { z } from "zod";

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

export const createQuestionReportSchema = z.object({
  reason: z.nativeEnum(ReportReason),
  description: z
    .string()
    .trim()
    .min(10, "Descreva o problema encontrado com pelo menos 10 caracteres.")
    .max(1000, "A descrição deve ter no máximo 1000 caracteres."),
});

export const listModerationQuestionsQuerySchema = z.object({
  status: z.nativeEnum(QuestionStatus).optional(),
  flaggedOnly: z.enum(["true", "false"]).optional(),
  area: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const moderateQuestionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "ARCHIVED"]),
  moderationNotes: z.string().trim().max(500).optional(),
  clearFlag: z.boolean().optional().default(false),
});

export const listReportsQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  reason: z.nativeEnum(ReportReason).optional(),
  questionId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const resolveReportSchema = z.object({
  status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().max(500).optional(),
});
