import type { AlternativeLetter } from "./question";

export type EditorialStatus = "DRAFT" | "PENDING" | "PUBLISHED" | "REJECTED";

/** Status permitidos ao professor no cadastro (nunca PUBLISHED). */
export type CreateQuestionStatus = "DRAFT" | "PENDING";

export type EditorialStatusFilter = "ALL" | EditorialStatus;

export type QuestionDifficultyApi = "easy" | "medium" | "hard";

export interface ProfessorQuestionAlternative {
  readonly id?: string;
  readonly letter: AlternativeLetter;
  readonly text: string;
}

export interface ProfessorQuestionPermissions {
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canSubmit: boolean;
}

export interface ProfessorQuestion {
  readonly id: string;
  readonly authorId: string | null;
  readonly authorName: string | null;
  readonly number?: number;
  readonly area: string;
  readonly areaSlug?: string | null;
  /** Assunto/tópico complementar quando informado no cadastro. */
  readonly subject: string | null;
  readonly difficulty: QuestionDifficultyApi;
  readonly contextText: string;
  readonly supportText: string | null;
  readonly prompt: string;
  readonly correctLetter: AlternativeLetter;
  readonly explanation: string;
  readonly alternatives: readonly ProfessorQuestionAlternative[];
  /** Estado editorial retornado diretamente pelo backend (nunca inferido no cliente). */
  readonly status: EditorialStatus | null;
  /** Valor bruto enviado pela API quando não corresponde a um estado conhecido. */
  readonly rawStatus: string | null;
  readonly rejectionReason: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly permissions: ProfessorQuestionPermissions;
}

export interface UpdateProfessorQuestionPayload {
  readonly area: string;
  readonly areaSlug?: string | null;
  readonly subject?: string | null;
  readonly difficulty: QuestionDifficultyApi;
  readonly contextText: string;
  readonly supportText?: string | null;
  readonly prompt: string;
  readonly correctLetter: AlternativeLetter;
  readonly explanation: string;
  readonly alternatives: readonly {
    readonly letter: AlternativeLetter;
    readonly text: string;
  }[];
}

export interface CreateProfessorQuestionPayload extends UpdateProfessorQuestionPayload {
  /** Apenas rascunho (DRAFT) ou envio para revisão (PENDING); jamais PUBLISHED. */
  readonly status: CreateQuestionStatus;
}

export const EDITORIAL_STATUS_ORDER: readonly EditorialStatus[] = [
  "DRAFT",
  "PENDING",
  "PUBLISHED",
  "REJECTED",
];

export const EDITORIAL_STATUS_META: Record<
  EditorialStatus,
  {
    readonly label: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly badgeClassName: string;
    readonly dotClassName: string;
  }
> = {
  DRAFT: {
    label: "Rascunho",
    shortLabel: "Rascunho",
    description: "Em elaboração. Pode ser editada antes do envio para revisão.",
    badgeClassName: "bg-slate-100 text-slate-700 ring-slate-200",
    dotClassName: "bg-slate-500",
  },
  PENDING: {
    label: "Aguardando revisão",
    shortLabel: "Aguardando revisão",
    description: "Enviada para análise editorial da coordenação.",
    badgeClassName: "bg-amber-50 text-amber-800 ring-amber-200",
    dotClassName: "bg-amber-500",
  },
  PUBLISHED: {
    label: "Publicada",
    shortLabel: "Publicada",
    description: "Aprovada e disponível no banco de questões da plataforma.",
    badgeClassName: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dotClassName: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rejeitada",
    shortLabel: "Rejeitada",
    description: "Devolvida na revisão editorial. Confira o motivo informado.",
    badgeClassName: "bg-rose-50 text-rose-700 ring-rose-200",
    dotClassName: "bg-rose-500",
  },
};

export interface ProfessorQuestionFilters {
  readonly status: EditorialStatusFilter;
  readonly area: string;
  readonly subject: string;
  readonly searchQuery: string;
}

export const EMPTY_PROFESSOR_QUESTION_FILTERS: ProfessorQuestionFilters = {
  status: "ALL",
  area: "",
  subject: "",
  searchQuery: "",
};

export const DIFFICULTY_LABELS: Record<QuestionDifficultyApi, string> = {
  easy: "Fácil",
  medium: "Média",
  hard: "Difícil",
};
