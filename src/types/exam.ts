import type { AlternativeLetter } from "./question";
import type { QuestionDifficultyApi } from "./professorQuestion";

/**
 * Estados do ciclo de vida administrativo de uma prova (PB10 / PB11).
 */
export type ExamStatus =
  | "DRAFT"
  | "IN_REVIEW"
  | "VALIDATED"
  | "PUBLISHED"
  | "ARCHIVED";

export type ExamStatusFilter = "ALL" | ExamStatus;

export type ExamWorkspaceTab =
  | "questions"
  | "answer-key"
  | "validation"
  | "publication";

export interface ExamAlternative {
  readonly id?: string;
  readonly letter: AlternativeLetter;
  readonly text: string;
}

export interface ExamQuestion {
  readonly id: string;
  readonly examId: string;
  readonly number: number;
  readonly area: string;
  readonly areaSlug?: string | null;
  readonly difficulty: QuestionDifficultyApi;
  readonly contextText: string;
  readonly supportText: string | null;
  readonly prompt: string;
  /** Pode ser nulo logo após a extração do PDF antes da definição do gabarito (PB08). */
  readonly correctLetter: AlternativeLetter | null;
  readonly explanation: string;
  readonly alternatives: readonly ExamAlternative[];
  readonly isReviewed?: boolean;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface ExamSummary {
  readonly id: string;
  readonly title: string;
  readonly year: number;
  readonly course: string;
  readonly description: string | null;
  readonly status: ExamStatus;
  readonly sourceFileName: string | null;
  readonly questionsCount: number;
  readonly answeredKeyCount: number;
  readonly reviewedCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly publishedAt: string | null;
  readonly deletedAt: string | null;
}

export interface ExamDetail extends ExamSummary {
  readonly questions: readonly ExamQuestion[];
}

export interface ExamValidationIssue {
  readonly questionId?: string;
  readonly questionNumber?: number;
  readonly field: string;
  readonly message: string;
  readonly severity: "error" | "warning";
}

export interface ExamValidationReport {
  readonly examId: string;
  readonly isValid: boolean;
  readonly totalQuestions: number;
  readonly validQuestions: number;
  readonly missingAnswerKeyCount: number;
  readonly issues: readonly ExamValidationIssue[];
  readonly checkedAt: string;
}

export const EXAM_STATUS_ORDER: readonly ExamStatus[] = [
  "DRAFT",
  "IN_REVIEW",
  "VALIDATED",
  "PUBLISHED",
  "ARCHIVED",
];

export const EXAM_STATUS_META: Record<
  ExamStatus,
  {
    readonly label: string;
    readonly description: string;
    readonly badgeClassName: string;
    readonly dotClassName: string;
  }
> = {
  DRAFT: {
    label: "Extraída (Rascunho)",
    description: "PDF importado. Questões aguardando conferência e definição de gabarito.",
    badgeClassName: "bg-slate-100 text-slate-700 ring-slate-200",
    dotClassName: "bg-slate-500",
  },
  IN_REVIEW: {
    label: "Em revisão",
    description: "Questões e gabarito em análise pela coordenação acadêmica.",
    badgeClassName: "bg-amber-50 text-amber-800 ring-amber-200",
    dotClassName: "bg-amber-500",
  },
  VALIDATED: {
    label: "Validada",
    description: "Checklist aprovado. Prova pronta para publicação como simulado.",
    badgeClassName: "bg-sky-50 text-sky-700 ring-sky-200",
    dotClassName: "bg-sky-500",
  },
  PUBLISHED: {
    label: "Publicada",
    description: "Simulado ativo e visível para resolução pelos estudantes.",
    badgeClassName: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dotClassName: "bg-emerald-500",
  },
  ARCHIVED: {
    label: "Arquivada",
    description: "Prova retirada do catálogo ativo, preservando histórico de tentativas.",
    badgeClassName: "bg-rose-50 text-rose-700 ring-rose-200",
    dotClassName: "bg-rose-500",
  },
};
