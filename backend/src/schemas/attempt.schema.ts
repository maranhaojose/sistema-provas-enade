import { z } from "zod";
import { alternativeLetterSchema } from "./exam.schema.js";

export const createAttemptSchema = z.object({
  title: z.string().trim().min(3, "Informe um título para a tentativa.").max(120),
});

export const attemptIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const submitAnswerSchema = z.object({
  questionId: z.string().uuid(),
  selectedLetter: alternativeLetterSchema,
});
