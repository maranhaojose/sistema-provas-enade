import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  FileEdit,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { filterProfessorQuestions, questionService } from "../services/question.service";
import type { AppUser } from "../types/user";
import {
  DIFFICULTY_LABELS,
  EDITORIAL_STATUS_META,
  EDITORIAL_STATUS_ORDER,
  EMPTY_PROFESSOR_QUESTION_FILTERS,
  type EditorialStatus,
  type EditorialStatusFilter,
  type ProfessorQuestion,
  type ProfessorQuestionFilters,
} from "../types/professorQuestion";
import { cn } from "../lib/utils";
import {
  EditorialStatusBadge,
  RejectionReasonAlert,
  getEditorialStatusDescription,
} from "./EditorialStatusBadge";
import { ImportQuestionsCsvModal } from "./ImportQuestionsCsvModal";
import { MyQuestionDetailModal } from "./MyQuestionDetailModal";
import { MyQuestionEditModal } from "./MyQuestionEditModal";

interface MyQuestionsScreenProps {
  readonly user: AppUser;
  readonly onNavigateHome: () => void;
  readonly onNavigateCreateQuestion: () => void;
  readonly onQuestionsChanged?: () => void;
}

function formatDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Data indisponível";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function getStatementPreview(question: ProfessorQuestion): string {
  const prompt = question.prompt.trim();
  const context = question.contextText.trim();
  if (prompt && context && prompt !== context) {
    return `${context} — ${prompt}`;
  }
  return prompt || context || "Enunciado não informado.";
}

export function MyQuestionsScreen({
  user,
  onNavigateHome,
  onNavigateCreateQuestion,
  onQuestionsChanged,
}: MyQuestionsScreenProps) {
  const [questions, setQuestions] = useState<ProfessorQuestion[]>([]);
  const [filters, setFilters] = useState<ProfessorQuestionFilters>(
    EMPTY_PROFESSOR_QUESTION_FILTERS,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    readonly tone: "success" | "error";
    readonly message: string;
  } | null>(null);

  const [selectedQuestion, setSelectedQuestion] = useState<ProfessorQuestion | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<ProfessorQuestion | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState<ProfessorQuestion | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [submittingReviewId, setSubmittingReviewId] = useState<string | null>(null);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);

  const isProfessor = user.role === "PROFESSOR";
  const expectedAuthorIds = useMemo(
    () => [user.profileId, user.id].filter(Boolean),
    [user.id, user.profileId],
  );

  const loadMyQuestions = useCallback(async () => {
    if (!isProfessor) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const data = await questionService.listMine({ expectedAuthorIds });
      // Ordena das mais recentes para as mais antigas
      const sorted = [...data].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setQuestions(sorted);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar suas questões.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [expectedAuthorIds, isProfessor]);

  useEffect(() => {
    void loadMyQuestions();
  }, [loadMyQuestions]);

  const statusCounts = useMemo(() => {
    const counts: Record<EditorialStatusFilter, number> = {
      ALL: questions.length,
      DRAFT: 0,
      PENDING: 0,
      PUBLISHED: 0,
      REJECTED: 0,
    };

    for (const item of questions) {
      if (item.status) {
        counts[item.status] += 1;
      }
    }

    return counts;
  }, [questions]);

  const availableAreas = useMemo(() => {
    const unique = new Set<string>();
    for (const item of questions) {
      if (item.deletedAt === null && item.area.trim().length > 0) {
        unique.add(item.area.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [questions]);

  const availableSubjects = useMemo(() => {
    const unique = new Set<string>();
    const normalizedArea = filters.area.trim().toLowerCase();
    for (const item of questions) {
      if (item.deletedAt !== null || !item.subject) {
        continue;
      }
      if (normalizedArea && item.area.trim().toLowerCase() !== normalizedArea) {
        continue;
      }
      unique.add(item.subject.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [filters.area, questions]);

  const hasAnySubjects = useMemo(
    () => questions.some((item) => item.deletedAt === null && Boolean(item.subject)),
    [questions],
  );

  const hasActiveFilters =
    filters.status !== "ALL" ||
    filters.area.trim().length > 0 ||
    filters.subject.trim().length > 0 ||
    filters.searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setFilters(EMPTY_PROFESSOR_QUESTION_FILTERS);
  };

  const handleAreaFilterChange = (nextArea: string) => {
    setFilters((previous) => {
      const subjectStillMatches =
        !previous.subject ||
        questions.some(
          (item) =>
            item.deletedAt === null &&
            (!nextArea || item.area.trim().toLowerCase() === nextArea.trim().toLowerCase()) &&
            item.subject?.trim().toLowerCase() === previous.subject.trim().toLowerCase(),
        );

      return {
        ...previous,
        area: nextArea,
        subject: subjectStillMatches ? previous.subject : "",
      };
    });
  };

  const filteredQuestions = useMemo(
    () => filterProfessorQuestions(questions, filters, expectedAuthorIds),
    [expectedAuthorIds, filters, questions],
  );

  const syncQuestionInList = useCallback((updated: ProfessorQuestion) => {
    setQuestions((previous) =>
      previous.map((item) => (item.id === updated.id ? updated : item)),
    );
  }, []);

  const handleSavedEdit = (updated: ProfessorQuestion) => {
    syncQuestionInList(updated);
    setEditingQuestion(null);
    if (selectedQuestion?.id === updated.id) {
      setSelectedQuestion(updated);
    }
    setActionFeedback({
      tone: "success",
      message: "Alterações do rascunho salvas com sucesso.",
    });
  };

  const handleSubmitForReview = async (target: ProfessorQuestion) => {
    if (!target.permissions.canSubmit || submittingReviewId !== null) {
      return;
    }

    setSubmittingReviewId(target.id);
    setActionFeedback(null);

    try {
      const updated = await questionService.submitForReview(target.id);
      syncQuestionInList(updated);
      if (selectedQuestion?.id === updated.id) {
        setSelectedQuestion(updated);
      }
      const nextStatusLabel = updated.status
        ? `${EDITORIAL_STATUS_META[updated.status].label} (${updated.status})`
        : updated.rawStatus ?? "atualizado";
      setActionFeedback({
        tone: "success",
        message: `Questão enviada para revisão. Estado atual retornado pelo servidor: ${nextStatusLabel}.`,
      });
    } catch (submitError: unknown) {
      setActionFeedback({
        tone: "error",
        message:
          submitError instanceof Error
            ? submitError.message
            : "Não foi possível enviar a questão para revisão.",
      });
    } finally {
      setSubmittingReviewId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingQuestion) return;

    if (!deletingQuestion.permissions.canDelete) {
      setActionFeedback({
        tone: "error",
        message: "Você não tem permissão para remover esta questão no status atual.",
      });
      setDeletingQuestion(null);
      return;
    }

    setIsDeleting(true);
    setActionFeedback(null);

    try {
      await questionService.softDelete(deletingQuestion.id);
      setQuestions((previous) => previous.filter((item) => item.id !== deletingQuestion.id));
      if (selectedQuestion?.id === deletingQuestion.id) {
        setSelectedQuestion(null);
      }
      setDeletingQuestion(null);
      setActionFeedback({
        tone: "success",
        message: "Questão removida da sua listagem com sucesso.",
      });
      onQuestionsChanged?.();
    } catch (deleteError: unknown) {
      setActionFeedback({
        tone: "error",
        message:
          deleteError instanceof Error
            ? deleteError.message
            : "Não foi possível remover a questão.",
      });
      setDeletingQuestion(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleImportCsv = async (file: File, publishImmediately: boolean) => {
    const summary = await questionService.importCsv(file, publishImmediately);
    setActionFeedback({
      tone: "success",
      message: `CSV importado (${summary.sourceFileName}): ${summary.questionsImported} questão(ões) adicionada(s), ${summary.questionsSkipped} duplicada(s) ignorada(s) e ${summary.areasSynced} disciplina(s) sincronizada(s).`,
    });
    await loadMyQuestions();
    onQuestionsChanged?.();
    return summary;
  };

  if (!isProfessor) {
    return (
      <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 sm:px-6">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Acesso exclusivo para professores
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            A tela &ldquo;Minhas questões&rdquo; exibe apenas as questões criadas pelo docente
            autenticado.
          </p>
          <button
            type="button"
            onClick={onNavigateHome}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao início
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-5 sm:px-6">
      {/* Cabeçalho da tela */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-start gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao início
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Minhas questões
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                <FileText className="h-3 w-3" aria-hidden="true" />
                {questions.length} {questions.length === 1 ? "questão" : "questões"}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Acompanhe o status editorial, revise feedbacks de rejeição e gerencie suas questões
              criadas · {user.department}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCsvModalOpen(true)}
            disabled={!user.isVerified}
            title={
              user.isVerified
                ? "Importar questões em lote via arquivo CSV"
                : "Aguarde aprovação da Administração para enviar questões via CSV"
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Importar CSV
          </button>
          <button
            type="button"
            onClick={onNavigateCreateQuestion}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Nova questão
          </button>
          <button
            type="button"
            onClick={() => void loadMyQuestions()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isLoading && "animate-spin")}
              aria-hidden="true"
            />
            Atualizar
          </button>
        </div>
      </div>

      {/* Aviso de docente pendente de validação */}
      {!user.isVerified && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs font-semibold text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Seu cadastro docente ainda aguarda validação pela Administração. Você pode acompanhar
            suas questões normalmente; ações restritas a docentes verificados seguem as permissões
            definidas pela API.
          </p>
        </div>
      )}

      {/* Feedback de ação (edição / remoção) */}
      {actionFeedback && (
        <div
          role={actionFeedback.tone === "error" ? "alert" : "status"}
          className={cn(
            "mb-5 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-semibold ring-1 ring-inset",
            actionFeedback.tone === "success"
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
              : "bg-rose-50 text-rose-700 ring-rose-200",
          )}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Fechar aviso"
            className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Barra de filtros combinados: estado editorial, disciplina, assunto e busca no enunciado */}
      <section
        aria-label="Filtros das minhas questões"
        className="mb-5 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
      >
        {/* Linha 1: Filtro por estado editorial */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar por estado editorial"
        >
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Estado:
          </span>

          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, status: "ALL" }))}
            aria-pressed={filters.status === "ALL"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition",
              filters.status === "ALL"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
            )}
          >
            <span>Todos</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                filters.status === "ALL"
                  ? "bg-white/20 text-white"
                  : "bg-white text-slate-600",
              )}
            >
              {statusCounts.ALL}
            </span>
          </button>

          {EDITORIAL_STATUS_ORDER.map((status: EditorialStatus) => {
            const meta = EDITORIAL_STATUS_META[status];
            const isSelected = filters.status === status;

            return (
              <button
                key={status}
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, status }))}
                aria-pressed={isSelected}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition",
                  isSelected
                    ? "bg-brand-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    isSelected ? "bg-white" : meta.dotClassName,
                  )}
                  aria-hidden="true"
                />
                <span>{meta.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                    isSelected ? "bg-white/20 text-white" : "bg-white text-slate-600",
                  )}
                >
                  {statusCounts[status]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Linha 2: Disciplina, Assunto (quando disponível), Busca no enunciado e Limpar */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.searchQuery}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, searchQuery: event.target.value }))
              }
              placeholder="Pesquisar pelo texto do enunciado..."
              aria-label="Pesquisar questões pelo texto do enunciado"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, searchQuery: "" }))}
                aria-label="Limpar pesquisa por enunciado"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              aria-label="Filtrar por disciplina"
              value={filters.area}
              onChange={(event) => handleAreaFilterChange(event.target.value)}
              disabled={availableAreas.length === 0}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 transition focus:border-brand-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">Todas as disciplinas</option>
              {availableAreas.map((areaName) => (
                <option key={areaName} value={areaName}>
                  {areaName}
                </option>
              ))}
            </select>

            {hasAnySubjects && (
              <select
                aria-label="Filtrar por assunto"
                value={filters.subject}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, subject: event.target.value }))
                }
                disabled={availableSubjects.length === 0}
                className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 transition focus:border-brand-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Todos os assuntos</option>
                {availableSubjects.map((subjectName) => (
                  <option key={subjectName} value={subjectName}>
                    {subjectName}
                  </option>
                ))}
              </select>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        {/* Resumo dos filtros ativos combinados */}
        {hasActiveFilters && !isLoading && !error && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px]">
            <span className="font-semibold text-slate-500">
              Exibindo <strong className="text-slate-800">{filteredQuestions.length}</strong> de{" "}
              <strong className="text-slate-800">{questions.length}</strong>{" "}
              {questions.length === 1 ? "questão" : "questões"}:
            </span>

            {filters.status !== "ALL" && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, status: "ALL" }))}
                className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 font-bold text-brand-700 ring-1 ring-inset ring-brand-100 transition hover:bg-brand-100"
              >
                Estado: {EDITORIAL_STATUS_META[filters.status].label}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {filters.area && (
              <button
                type="button"
                onClick={() => handleAreaFilterChange("")}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700 transition hover:bg-slate-200"
              >
                Disciplina: {filters.area}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {filters.subject && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, subject: "" }))}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700 transition hover:bg-slate-200"
              >
                Assunto: {filters.subject}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {filters.searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, searchQuery: "" }))}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700 transition hover:bg-slate-200"
              >
                Enunciado: &ldquo;{filters.searchQuery.trim()}&rdquo;
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Estado de carregamento */}
      {isLoading ? (
        <section
          aria-busy="true"
          aria-label="Carregando suas questões"
          className="space-y-3"
        >
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-5 w-24 rounded-full bg-slate-200" />
                <div className="h-5 w-32 rounded-full bg-slate-100" />
                <div className="ml-auto h-4 w-28 rounded bg-slate-100" />
              </div>
              <div className="mt-3 h-4 w-4/5 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-3/5 rounded bg-slate-100" />
              <div className="mt-4 flex justify-end gap-2">
                <div className="h-8 w-24 rounded-xl bg-slate-100" />
                <div className="h-8 w-20 rounded-xl bg-slate-100" />
              </div>
            </div>
          ))}
        </section>
      ) : error ? (
        /* Estado de erro */
        <section
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-card"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Não foi possível carregar suas questões
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            {error}
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => void loadMyQuestions()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar novamente
            </button>
          </div>
        </section>
      ) : questions.length === 0 ? (
        /* Estado de lista vazia (sem nenhuma questão criada) */
        <section className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Você ainda não possui questões cadastradas
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Assim que você criar questões como rascunho ou enviá-las para revisão, todas aparecerão
            aqui com seus respectivos status editoriais.
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={onNavigateCreateQuestion}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              Cadastrar primeira questão
            </button>
          </div>
        </section>
      ) : filteredQuestions.length === 0 ? (
        /* Estado de lista vazia após aplicar filtros combinados */
        <section className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Filter className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Nenhuma questão encontrada para os filtros aplicados
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Não encontramos questões com a combinação atual de{" "}
            {[
              filters.status !== "ALL"
                ? `estado "${EDITORIAL_STATUS_META[filters.status].label}"`
                : null,
              filters.area ? `disciplina "${filters.area}"` : null,
              filters.subject ? `assunto "${filters.subject}"` : null,
              filters.searchQuery.trim()
                ? `enunciado contendo "${filters.searchQuery.trim()}"`
                : null,
            ]
              .filter(Boolean)
              .join(", ") || "filtros selecionados"}
            .
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Limpar todos os filtros
            </button>
          </div>
        </section>
      ) : (
        /* Listagem de questões do professor */
        <section aria-label="Lista das minhas questões" className="space-y-3">
          {filteredQuestions.map((question) => {
            const statusDescription = getEditorialStatusDescription(
              question.status,
              question.rawStatus,
            );
            const statementPreview = getStatementPreview(question);
            const isSubmittingThis = submittingReviewId === question.id;

            return (
              <article
                key={question.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:border-slate-300/90"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <EditorialStatusBadge
                      status={question.status}
                      rawStatus={question.rawStatus}
                    />

                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                      <Tag className="h-3 w-3" aria-hidden="true" />
                      {question.area}
                    </span>

                    {question.subject && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        {question.subject}
                      </span>
                    )}

                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {DIFFICULTY_LABELS[question.difficulty]}
                    </span>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Criada em {formatDate(question.createdAt)}
                  </span>
                </div>

                {/* Enunciado */}
                <p className="mt-3 line-clamp-3 text-sm font-medium leading-relaxed text-slate-800">
                  {statementPreview}
                </p>

                {/* Motivo da rejeição quando REJECTED */}
                {question.status === "REJECTED" && (
                  <RejectionReasonAlert reason={question.rejectionReason} className="mt-3" />
                )}

                {/* Rodapé do card com ações respeitando regras editoriais/permissões */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <p className="text-[11px] font-medium text-slate-400">
                    {question.permissions.canEdit
                      ? "Disponível para edição em rascunho"
                      : statusDescription}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedQuestion(question)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Ver detalhes
                    </button>

                    {question.permissions.canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(question)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 transition hover:bg-brand-100"
                      >
                        <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                        Editar
                      </button>
                    )}

                    {question.permissions.canSubmit && (
                      <button
                        type="button"
                        disabled={isSubmittingThis}
                        onClick={() => void handleSubmitForReview(question)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSubmittingThis ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            Enviando...
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            Enviar para revisão
                          </>
                        )}
                      </button>
                    )}

                    {question.permissions.canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeletingQuestion(question)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Modal de Detalhes */}
      <MyQuestionDetailModal
        question={selectedQuestion}
        onClose={() => setSelectedQuestion(null)}
        onEdit={(target) => {
          setSelectedQuestion(null);
          setEditingQuestion(target);
        }}
        onRequestDelete={(target) => {
          setDeletingQuestion(target);
        }}
        onSubmitForReview={(target) => {
          void handleSubmitForReview(target);
        }}
        isSubmittingReview={
          selectedQuestion !== null && submittingReviewId === selectedQuestion.id
        }
        onQuestionSynced={syncQuestionInList}
      />

      {/* Modal de Edição (Rascunho) */}
      <MyQuestionEditModal
        question={editingQuestion}
        onClose={() => setEditingQuestion(null)}
        onSaved={handleSavedEdit}
      />

      {/* Modal de Confirmação de Remoção Lógica */}
      {deletingQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!isDeleting) setDeletingQuestion(null);
          }}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-question-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="delete-question-title" className="text-base font-bold text-slate-900">
                  Remover questão?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  A questão será removida logicamente e deixará de aparecer na sua listagem padrão.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs text-slate-700">
              <p className="line-clamp-2 font-semibold">{getStatementPreview(deletingQuestion)}</p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingQuestion(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Removendo...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirmar remoção
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <ImportQuestionsCsvModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onImport={handleImportCsv}
      />
    </main>
  );
}
