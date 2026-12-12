import { z } from "zod";

export const MAX_PDF_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const CURRENT_MAX_YEAR = new Date().getFullYear() + 1;

export const alternativeLetterSchema = z.enum(["A", "B", "C", "D", "E"]);
export const questionDifficultySchema = z.enum(["easy", "medium", "hard"]);
export const examStatusSchema = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "VALIDATED",
  "PUBLISHED",
  "ARCHIVED",
]);

/**
 * Validação do envio de arquivo PDF e metadados da prova (PB03).
 */
export const uploadExamPdfSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, "Informe um título com pelo menos 4 caracteres.")
    .max(120, "O título deve ter no máximo 120 caracteres."),
  year: z
    .number({ error: "Informe o ano da edição." })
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
    .optional()
    .or(z.literal("")),
  file: z
    .custom<File | undefined>((value) => value instanceof File, {
      message: "Selecione o arquivo PDF oficial da prova.",
    })
    .refine(
      (file) =>
        !file ||
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf"),
      "O arquivo deve estar no formato PDF (.pdf).",
    )
    .refine(
      (file) => !file || file.size > 0,
      "O arquivo PDF selecionado está vazio.",
    )
    .refine(
      (file) => !file || file.size <= MAX_PDF_FILE_SIZE_BYTES,
      "O arquivo PDF deve ter no máximo 25 MB.",
    ),
});

export type UploadExamPdfFormValues = z.infer<typeof uploadExamPdfSchema>;

/**
 * Validação da edição e revisão de uma questão extraída (PB07).
 */
export const editExamQuestionSchema = z.object({
  number: z
    .number({ error: "Informe o número da questão." })
    .int("O número deve ser inteiro.")
    .min(1, "O número da questão deve ser maior que zero."),
  area: z
    .string()
    .trim()
    .min(2, "Informe a disciplina ou área da questão."),
  difficulty: questionDifficultySchema,
  contextText: z
    .string()
    .trim()
    .min(10, "O enunciado/contexto deve ter pelo menos 10 caracteres."),
  supportText: z.string().trim().optional().or(z.literal("")),
  prompt: z
    .string()
    .trim()
    .min(5, "Informe o comando da questão."),
  correctLetter: alternativeLetterSchema.nullable(),
  explanation: z.string().trim().optional().or(z.literal("")),
  alternatives: z
    .array(
      z.object({
        letter: alternativeLetterSchema,
        text: z
          .string()
          .trim()
          .min(1, "Preencha o texto da alternativa."),
      }),
    )
    .length(5, "A questão deve conter exatamente 5 alternativas (A–E)."),
});

export type EditExamQuestionFormValues = z.infer<typeof editExamQuestionSchema>;

/**
 * Validação para definição do gabarito em lote (PB08).
 */
export const bulkAnswerKeySchema = z.object({
  items: z
    .array(
      z.object({
        questionId: z.string().min(1),
        correctLetter: alternativeLetterSchema,
      }),
    )
    .min(1, "Defina ao menos uma resposta no gabarito."),
});

export type BulkAnswerKeyFormValues = z.infer<typeof bulkAnswerKeySchema>;

/**
 * Validação para alteração de status da prova (PB10 / PB11).
 */
export const updateExamStatusSchema = z.object({
  status: examStatusSchema,
  notes: z
    .string()
    .trim()
    .max(300, "As observações devem ter no máximo 300 caracteres.")
    .optional(),
});

export type UpdateExamStatusFormValues = z.infer<typeof updateExamStatusSchema>;
