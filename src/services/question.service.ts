import type { AlternativeLetter } from "../types/question";
import type {
  CreateProfessorQuestionPayload,
  EditorialStatus,
  ProfessorQuestion,
  ProfessorQuestionAlternative,
  ProfessorQuestionFilters,
  ProfessorQuestionPermissions,
  QuestionDifficultyApi,
  UpdateProfessorQuestionPayload,
} from "../types/professorQuestion";
import { apiRequest } from "./auth.service";

const VALID_LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];
const VALID_STATUSES: readonly EditorialStatus[] = ["DRAFT", "PENDING", "PUBLISHED", "REJECTED"];

interface RawAlternative {
  readonly id?: string;
  readonly letter?: string;
  readonly text?: string;
}

interface RawPermissions {
  readonly canEdit?: boolean;
  readonly canDelete?: boolean;
  readonly canSubmit?: boolean;
}

export interface RawProfessorQuestion {
  readonly id: string;
  readonly authorId?: string | null;
  readonly authorName?: string | null;
  readonly author?: {
    readonly id?: string;
    readonly userId?: string;
    readonly name?: string;
    readonly user?: { readonly name?: string } | null;
  } | null;
  readonly number?: number;
  readonly area?: string;
  readonly subject?: string | null;
  readonly topic?: string | null;
  readonly areaSlug?: string | null;
  readonly difficulty?: string;
  readonly contextText?: string;
  readonly statement?: string | readonly string[];
  readonly supportText?: string | null;
  readonly prompt?: string;
  readonly command?: string;
  readonly correctLetter?: string;
  readonly explanation?: string;
  readonly alternatives?: readonly RawAlternative[];
  readonly status?: string | null;
  readonly editorialStatus?: string | null;
  readonly rejectionReason?: string | null;
  readonly rejectedReason?: string | null;
  readonly reviewComment?: string | null;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly deletedAt?: string | null;
  readonly canEdit?: boolean;
  readonly canDelete?: boolean;
  readonly canSubmit?: boolean;
  readonly permissions?: RawPermissions;
}

/**
 * Lê o estado editorial estritamente a partir do valor retornado pelo backend,
 * sem inferir ou assumir um estado padrão no cliente.
 */
function parseBackendStatus(rawStatus?: string | null): {
  readonly status: EditorialStatus | null;
  readonly rawStatus: string | null;
} {
  if (typeof rawStatus !== "string" || rawStatus.trim().length === 0) {
    return { status: null, rawStatus: null };
  }

  const upper = rawStatus.trim().toUpperCase();
  if (upper === "APPROVED") {
    return { status: "PUBLISHED", rawStatus: upper };
  }
  if (upper === "PENDING_REVIEW") {
    return { status: "PENDING", rawStatus: upper };
  }
  if (VALID_STATUSES.includes(upper as EditorialStatus)) {
    return { status: upper as EditorialStatus, rawStatus: upper };
  }

  return { status: null, rawStatus: rawStatus.trim() };
}

function normalizeDifficulty(rawDifficulty?: string): QuestionDifficultyApi {
  const normalized = rawDifficulty?.trim().toLowerCase();
  if (normalized === "easy" || normalized === "fácil" || normalized === "facil") {
    return "easy";
  }
  if (normalized === "hard" || normalized === "difícil" || normalized === "dificil") {
    return "hard";
  }
  return "medium";
}

function normalizeLetter(rawLetter?: string): AlternativeLetter {
  const upper = rawLetter?.trim().toUpperCase();
  if (upper && VALID_LETTERS.includes(upper as AlternativeLetter)) {
    return upper as AlternativeLetter;
  }
  return "A";
}

function normalizeContextText(raw: RawProfessorQuestion): string {
  if (typeof raw.contextText === "string") {
    return raw.contextText;
  }
  if (typeof raw.statement === "string") {
    return raw.statement;
  }
  if (Array.isArray(raw.statement)) {
    return raw.statement.join("\n\n");
  }
  return "";
}

function normalizeAlternatives(
  rawAlternatives?: readonly RawAlternative[],
): ProfessorQuestionAlternative[] {
  if (!Array.isArray(rawAlternatives)) {
    return [];
  }

  return rawAlternatives
    .map((alt) => ({
      ...(alt.id ? { id: alt.id } : {}),
      letter: normalizeLetter(alt.letter),
      text: typeof alt.text === "string" ? alt.text : "",
    }))
    .sort((a, b) => a.letter.localeCompare(b.letter));
}

function resolvePermissions(
  raw: RawProfessorQuestion,
  status: EditorialStatus | null,
): ProfessorQuestionPermissions {
  const backendCanEdit = raw.permissions?.canEdit ?? raw.canEdit;
  const backendCanDelete = raw.permissions?.canDelete ?? raw.canDelete;
  const backendCanSubmit = raw.permissions?.canSubmit ?? raw.canSubmit;

  return {
    // Regras de negócio: questões em rascunho permitem edição; respeita explicitamente
    // o valor retornado pelo backend quando presente.
    canEdit: typeof backendCanEdit === "boolean" ? backendCanEdit : status === "DRAFT",
    // Quando o backend não envia flag explícita, evita sugerir remoção em publicadas/aguardando revisão.
    canDelete:
      typeof backendCanDelete === "boolean"
        ? backendCanDelete
        : status === "DRAFT" || status === "REJECTED",
    // Rascunhos podem ser enviados para revisão editorial.
    canSubmit: typeof backendCanSubmit === "boolean" ? backendCanSubmit : status === "DRAFT",
  };
}

export function normalizeProfessorQuestion(raw: RawProfessorQuestion): ProfessorQuestion {
  const parsedStatus = parseBackendStatus(raw.status ?? raw.editorialStatus);
  const rawReason = raw.rejectionReason ?? raw.rejectedReason ?? raw.reviewComment ?? null;
  const rejectionReason =
    typeof rawReason === "string" && rawReason.trim().length > 0 ? rawReason.trim() : null;
  const authorName =
    raw.authorName?.trim() ||
    raw.author?.name?.trim() ||
    raw.author?.user?.name?.trim() ||
    null;

  const normalizedArea = raw.area?.trim() || raw.subject?.trim() || "Sem disciplina";
  const rawSubject = raw.topic?.trim() || raw.subject?.trim() || null;
  const subject =
    rawSubject && rawSubject.toLowerCase() !== normalizedArea.toLowerCase()
      ? rawSubject
      : null;

  return {
    id: raw.id,
    authorId: raw.authorId ?? raw.author?.id ?? null,
    authorName,
    number: raw.number,
    area: normalizedArea,
    areaSlug: raw.areaSlug ?? null,
    subject,
    difficulty: normalizeDifficulty(raw.difficulty),
    contextText: normalizeContextText(raw),
    supportText:
      typeof raw.supportText === "string" && raw.supportText.trim().length > 0
        ? raw.supportText
        : null,
    prompt: raw.prompt ?? raw.command ?? "",
    correctLetter: normalizeLetter(raw.correctLetter),
    explanation: raw.explanation ?? "",
    alternatives: normalizeAlternatives(raw.alternatives),
    status: parsedStatus.status,
    rawStatus: parsedStatus.rawStatus,
    rejectionReason,
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? raw.createdAt ?? new Date().toISOString(),
    deletedAt: raw.deletedAt ?? null,
    permissions: resolvePermissions(raw, parsedStatus.status),
  };
}

function extractQuestionList(payload: unknown): RawProfessorQuestion[] {
  if (Array.isArray(payload)) {
    return payload as RawProfessorQuestion[];
  }
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.data)) {
      return record.data as RawProfessorQuestion[];
    }
    if (Array.isArray(record.questions)) {
      return record.questions as RawProfessorQuestion[];
    }
    if (Array.isArray(record.items)) {
      return record.items as RawProfessorQuestion[];
    }
  }
  return [];
}

function extractSingleQuestion(payload: unknown): RawProfessorQuestion | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (record.data && typeof record.data === "object" && "id" in record.data) {
    return record.data as RawProfessorQuestion;
  }
  if (record.question && typeof record.question === "object" && "id" in record.question) {
    return record.question as RawProfessorQuestion;
  }
  if ("id" in record && typeof record.id === "string") {
    return record as unknown as RawProfessorQuestion;
  }
  return null;
}

export interface ListMyQuestionsOptions {
  readonly status?: EditorialStatus;
  readonly area?: string;
  readonly subject?: string;
  readonly search?: string;
  readonly expectedAuthorIds?: readonly string[];
}

/**
 * Aplica filtros combinados sobre o acervo do professor autenticado,
 * preservando sempre o isolamento por autor e excluindo questões
 * removidas logicamente (`deletedAt !== null`).
 */
export function filterProfessorQuestions(
  questions: readonly ProfessorQuestion[],
  filters: ProfessorQuestionFilters,
  expectedAuthorIds: readonly string[] = [],
): ProfessorQuestion[] {
  const allowedAuthors = new Set(
    expectedAuthorIds.map((value) => value.trim()).filter((value) => value.length > 0),
  );
  const normalizedArea = filters.area.trim().toLowerCase();
  const normalizedSubject = filters.subject.trim().toLowerCase();
  const normalizedSearch = filters.searchQuery.trim().toLowerCase();

  return questions.filter((question) => {
    if (question.deletedAt !== null) {
      return false;
    }

    if (allowedAuthors.size > 0 && question.authorId && !allowedAuthors.has(question.authorId)) {
      return false;
    }

    if (filters.status !== "ALL" && question.status !== filters.status) {
      return false;
    }

    if (normalizedArea && question.area.trim().toLowerCase() !== normalizedArea) {
      return false;
    }

    if (
      normalizedSubject &&
      (question.subject?.trim().toLowerCase() ?? "") !== normalizedSubject
    ) {
      return false;
    }

    if (!normalizedSearch) {
      return true;
    }

    return (
      question.prompt.toLowerCase().includes(normalizedSearch) ||
      question.contextText.toLowerCase().includes(normalizedSearch) ||
      (question.supportText?.toLowerCase().includes(normalizedSearch) ?? false)
    );
  });
}

export interface QuestionCsvImportSummary {
  readonly examsCreated: number;
  readonly examsUpdated: number;
  readonly questionsImported: number;
  readonly questionsSkipped: number;
  readonly areasSynced: number;
  readonly sourceFileName: string;
}

export const questionService = {
  async listMine(options: ListMyQuestionsOptions = {}): Promise<ProfessorQuestion[]> {
    const params = new URLSearchParams();
    if (options.status) {
      params.set("status", options.status);
    }
    if (options.area?.trim()) {
      params.set("area", options.area.trim());
    }
    if (options.subject?.trim()) {
      params.set("subject", options.subject.trim());
    }
    if (options.search?.trim()) {
      params.set("search", options.search.trim());
    }

    const query = params.toString();
    const response = await apiRequest<unknown>(
      `/questions/mine${query ? `?${query}` : ""}`,
    );

    const allowedAuthors = new Set(
      (options.expectedAuthorIds ?? []).filter((value) => value.trim().length > 0),
    );

    return extractQuestionList(response)
      .map(normalizeProfessorQuestion)
      // Garante que questões removidas logicamente nunca apareçam na listagem padrão.
      .filter((question) => question.deletedAt === null)
      // Proteção adicional de ownership caso o payload inclua authorId.
      .filter((question) => {
        if (allowedAuthors.size === 0 || !question.authorId) {
          return true;
        }
        return allowedAuthors.has(question.authorId);
      });
  },

  async getById(questionId: string): Promise<ProfessorQuestion> {
    const response = await apiRequest<unknown>(
      `/questions/${encodeURIComponent(questionId)}`,
    );
    const raw = extractSingleQuestion(response);
    if (!raw) {
      throw new Error("Resposta inválida ao carregar os detalhes da questão.");
    }
    return normalizeProfessorQuestion(raw);
  },

  async create(payload: CreateProfessorQuestionPayload): Promise<ProfessorQuestion> {
    // Garantia defensiva: o professor nunca pode definir status PUBLISHED diretamente
    // nem forjar authorId (que é identificado automaticamente pelo backend).
    const safeStatus = payload.status === "PENDING" ? "PENDING" : "DRAFT";
    const body = {
      area: payload.area,
      ...(payload.areaSlug ? { areaSlug: payload.areaSlug } : {}),
      ...(payload.subject ? { subject: payload.subject } : {}),
      difficulty: payload.difficulty,
      contextText: payload.contextText,
      ...(payload.supportText ? { supportText: payload.supportText } : {}),
      prompt: payload.prompt,
      correctLetter: payload.correctLetter,
      explanation: payload.explanation,
      alternatives: payload.alternatives,
      status: safeStatus,
    };

    const response = await apiRequest<unknown>("/questions", {
      method: "POST",
      body: JSON.stringify(body),
    });

    const raw = extractSingleQuestion(response);
    if (!raw) {
      throw new Error("Resposta inválida ao cadastrar a questão.");
    }
    return normalizeProfessorQuestion(raw);
  },

  /**
   * Professor aprovado importa um lote de questões a partir de um arquivo CSV.
   */
  async importCsv(
    file: File,
    publishImmediately = true,
  ): Promise<QuestionCsvImportSummary> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("publishImmediately", String(publishImmediately));

    const response = await apiRequest<{ summary?: QuestionCsvImportSummary }>(
      "/questions/import-csv",
      {
        method: "POST",
        body: formData,
      },
    );

    if (!response.summary) {
      throw new Error("Resposta inválida após importação do arquivo CSV.");
    }
    return response.summary;
  },

  async updateDraft(
    questionId: string,
    payload: UpdateProfessorQuestionPayload,
  ): Promise<ProfessorQuestion> {
    const response = await apiRequest<unknown>(
      `/questions/${encodeURIComponent(questionId)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    const raw = extractSingleQuestion(response);
    if (!raw) {
      throw new Error("Resposta inválida ao salvar as alterações da questão.");
    }
    return normalizeProfessorQuestion(raw);
  },

  async softDelete(questionId: string): Promise<void> {
    await apiRequest<unknown>(`/questions/${encodeURIComponent(questionId)}`, {
      method: "DELETE",
    });
  },

  /**
   * Professor envia um rascunho para revisão editorial.
   * Sempre utiliza o estado retornado pelo backend (sem determinar no cliente).
   */
  async submitForReview(questionId: string): Promise<ProfessorQuestion> {
    const response = await apiRequest<unknown>(
      `/questions/${encodeURIComponent(questionId)}/submit`,
      { method: "PATCH" },
    );
    const raw = extractSingleQuestion(response);
    if (raw) {
      return normalizeProfessorQuestion(raw);
    }
    return this.getById(questionId);
  },

  /**
   * Lista questões para revisão editorial da Administração (todos os estados).
   */
  async listForReview(options: { readonly status?: EditorialStatus } = {}): Promise<
    ProfessorQuestion[]
  > {
    const params = new URLSearchParams();
    if (options.status) {
      params.set("status", options.status);
    }

    const query = params.toString();
    const response = await apiRequest<unknown>(
      `/admin/questions${query ? `?${query}` : ""}`,
    );

    return extractQuestionList(response)
      .map(normalizeProfessorQuestion)
      .filter((question) => question.deletedAt === null);
  },

  /**
   * Administrador aprova uma questão em revisão.
   * O novo estado exibido provém exclusivamente da resposta do backend.
   */
  async approve(questionId: string): Promise<ProfessorQuestion> {
    const response = await apiRequest<unknown>(
      `/admin/questions/${encodeURIComponent(questionId)}/approve`,
      { method: "PATCH" },
    );
    const raw = extractSingleQuestion(response);
    if (raw) {
      return normalizeProfessorQuestion(raw);
    }
    return this.getById(questionId);
  },

  /**
   * Administrador rejeita uma questão em revisão informando o motivo.
   * O novo estado e motivo exibidos provêm exclusivamente da resposta do backend.
   */
  async reject(questionId: string, rejectionReason: string): Promise<ProfessorQuestion> {
    const response = await apiRequest<unknown>(
      `/admin/questions/${encodeURIComponent(questionId)}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ rejectionReason: rejectionReason.trim() }),
      },
    );
    const raw = extractSingleQuestion(response);
    if (raw) {
      return normalizeProfessorQuestion(raw);
    }
    return this.getById(questionId);
  },
};
