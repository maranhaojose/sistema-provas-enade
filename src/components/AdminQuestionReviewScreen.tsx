import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Tag,
  User,
  X,
  XCircle,
} from "lucide-react";
import { questionService } from "../services/question.service";
import type { AppUser } from "../types/user";
import {
  DIFFICULTY_LABELS,
  EDITORIAL_STATUS_META,
  EDITORIAL_STATUS_ORDER,
  type EditorialStatus,
  type EditorialStatusFilter,
  type ProfessorQuestion,
} from "../types/professorQuestion";
import { cn } from "../lib/utils";
import {
  EditorialStatusBadge,
  RejectionReasonAlert,
  getEditorialStatusDescription,
} from "./EditorialStatusBadge";
import { MyQuestionDetailModal } from "./MyQuestionDetailModal";

interface AdminQuestionReviewScreenProps {
  readonly user: AppUser;
  readonly onNavigateHome: () => void;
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

export function AdminQuestionReviewScreen({
  user,
  onNavigateHome,
}: AdminQuestionReviewScreenProps) {
  const [questions, setQuestions] = useState<ProfessorQuestion[]>([]);
  const [statusFilter, setStatusFilter] = useState<EditorialStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    readonly tone: "success" | "error";
    readonly message: string;
  } | null>(null);

  const [selectedQuestion, setSelectedQuestion] = useState<ProfessorQuestion | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingQuestion, setRejectingQuestion] = useState<ProfessorQuestion | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionFormError, setRejectionFormError] = useState<string | null>(null);
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);

  const isAdmin = user.role === "ADMIN";

  const loadQuestions = useCallback(async () => {
    if (!isAdmin) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const data = await questionService.listForReview();
      const sorted = [...data].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setQuestions(sorted);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar as questões para revisão editorial.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const syncQuestionInList = useCallback((updated: ProfessorQuestion) => {
    setQuestions((previous) =>
      previous.map((item) => (item.id === updated.id ? updated : item)),
    );
  }, []);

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

  const filteredQuestions = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    return questions.filter((question) => {
      if (question.deletedAt !== null) {
        return false;
      }

      if (statusFilter !== "ALL" && question.status !== statusFilter) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      return (
        question.prompt.toLowerCase().includes(normalizedSearch) ||
        question.contextText.toLowerCase().includes(normalizedSearch) ||
        question.area.toLowerCase().includes(normalizedSearch) ||
        (question.authorName?.toLowerCase().includes(normalizedSearch) ?? false) ||
        (question.rejectionReason?.toLowerCase().includes(normalizedSearch) ?? false)
      );
    });
  }, [questions, searchQuery, statusFilter]);

  const handleApprove = async (target: ProfessorQuestion) => {
    if (approvingId !== null) return;

    setApprovingId(target.id);
    setActionFeedback(null);

    try {
      const updated = await questionService.approve(target.id);
      syncQuestionInList(updated);
      if (selectedQuestion?.id === updated.id) {
        setSelectedQuestion(updated);
      }
      const nextStatusLabel = updated.status
        ? `${EDITORIAL_STATUS_META[updated.status].label} (${updated.status})`
        : updated.rawStatus ?? "atualizado";
      setActionFeedback({
        tone: "success",
        message: `Revisão concluída. Novo estado retornado pelo servidor: ${nextStatusLabel}.`,
      });
    } catch (approveError: unknown) {
      setActionFeedback({
        tone: "error",
        message:
          approveError instanceof Error
            ? approveError.message
            : "Não foi possível aprovar a questão.",
      });
    } finally {
      setApprovingId(null);
    }
  };

  const openRejectModal = (target: ProfessorQuestion) => {
    setRejectingQuestion(target);
    setRejectionReason(target.rejectionReason ?? "");
    setRejectionFormError(null);
  };

  const handleConfirmReject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectingQuestion || isSubmittingRejection) return;

    const trimmedReason = rejectionReason.trim();
    if (trimmedReason.length < 5) {
      setRejectionFormError("Informe um motivo claro para a rejeição (mínimo de 5 caracteres).");
      return;
    }

    setIsSubmittingRejection(true);
    setRejectionFormError(null);
    setActionFeedback(null);

    try {
      const updated = await questionService.reject(rejectingQuestion.id, trimmedReason);
      syncQuestionInList(updated);
      if (selectedQuestion?.id === updated.id) {
        setSelectedQuestion(updated);
      }
      setRejectingQuestion(null);
      setRejectionReason("");
      const nextStatusLabel = updated.status
        ? `${EDITORIAL_STATUS_META[updated.status].label} (${updated.status})`
        : updated.rawStatus ?? "atualizado";
      setActionFeedback({
        tone: "success",
        message: `Questão devolvida na revisão. Novo estado retornado pelo servidor: ${nextStatusLabel}.`,
      });
    } catch (rejectError: unknown) {
      setRejectionFormError(
        rejectError instanceof Error
          ? rejectError.message
          : "Não foi possível registrar a rejeição da questão.",
      );
    } finally {
      setIsSubmittingRejection(false);
    }
  };

  if (!isAdmin) {
    return (
      <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 sm:px-6">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Acesso restrito à Administração
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            A revisão editorial de questões é exclusiva para administradores autorizados.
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
      {/* Cabeçalho */}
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
                Revisão editorial de questões
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                {statusCounts.PENDING}{" "}
                {statusCounts.PENDING === 1 ? "aguardando revisão" : "aguardando revisão"}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Acompanhe todos os estados editoriais, aprove questões pendentes ou registre o motivo
              de rejeição · {user.sector}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadQuestions()}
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

      {/* Feedback de aprovação / rejeição */}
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

      {/* Filtros por estado editorial e busca */}
      <section
        aria-label="Filtros da revisão editorial"
        className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar questões por estado editorial"
          >
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Estado:
            </span>

            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              aria-pressed={statusFilter === "ALL"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition",
                statusFilter === "ALL"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
              )}
            >
              <span>Todos</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  statusFilter === "ALL"
                    ? "bg-white/20 text-white"
                    : "bg-white text-slate-600",
                )}
              >
                {statusCounts.ALL}
              </span>
            </button>

            {EDITORIAL_STATUS_ORDER.map((status: EditorialStatus) => {
              const meta = EDITORIAL_STATUS_META[status];
              const isSelected = statusFilter === status;

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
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

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Buscar por enunciado, disciplina ou autor..."
              aria-label="Buscar questões em revisão"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Estados de carregamento, erro, lista vazia ou listagem */}
      {isLoading ? (
        <section
          aria-busy="true"
          aria-label="Carregando questões para revisão"
          className="space-y-3"
        >
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-5 w-32 rounded-full bg-slate-200" />
                <div className="h-5 w-28 rounded-full bg-slate-100" />
                <div className="ml-auto h-4 w-28 rounded bg-slate-100" />
              </div>
              <div className="mt-3 h-4 w-4/5 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-3/5 rounded bg-slate-100" />
            </div>
          ))}
        </section>
      ) : error ? (
        <section
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-card"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Não foi possível carregar a fila de revisão
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            {error}
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => void loadQuestions()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar novamente
            </button>
          </div>
        </section>
      ) : questions.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
            <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Nenhuma questão cadastrada para revisão
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Quando docentes cadastrarem ou enviarem questões para análise, elas aparecerão aqui com
            seus respectivos estados editoriais.
          </p>
        </section>
      ) : filteredQuestions.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Filter className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Nenhuma questão encontrada para o filtro selecionado
          </h2>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setSearchQuery("");
              }}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              Limpar filtros
            </button>
          </div>
        </section>
      ) : (
        <section aria-label="Questões para revisão editorial" className="space-y-3">
          {filteredQuestions.map((question) => {
            const isApprovingThis = approvingId === question.id;
            const canReview = question.status === "PENDING";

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
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {DIFFICULTY_LABELS[question.difficulty]}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500">
                    {question.authorName && (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {question.authorName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {formatDate(question.createdAt)}
                    </span>
                  </div>
                </div>

                <p className="mt-3 line-clamp-3 text-sm font-medium leading-relaxed text-slate-800">
                  {getStatementPreview(question)}
                </p>

                {question.status === "REJECTED" && (
                  <RejectionReasonAlert reason={question.rejectionReason} className="mt-3" />
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <p className="text-[11px] font-medium text-slate-400">
                    {getEditorialStatusDescription(question.status, question.rawStatus)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedQuestion(question)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Analisar detalhes
                    </button>

                    {canReview && (
                      <>
                        <button
                          type="button"
                          disabled={isApprovingThis}
                          onClick={() => void handleApprove(question)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isApprovingThis ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              Aprovando...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Aprovar
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isApprovingThis}
                          onClick={() => openRejectModal(question)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Rejeitar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Modal de detalhes com ações de revisão para ADMIN */}
      <MyQuestionDetailModal
        question={selectedQuestion}
        onClose={() => setSelectedQuestion(null)}
        onQuestionSynced={syncQuestionInList}
        customFooterActions={(detail) =>
          detail.status === "PENDING" ? (
            <>
              <button
                type="button"
                disabled={approvingId === detail.id}
                onClick={() => void handleApprove(detail)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {approvingId === detail.id ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Aprovando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Aprovar
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={approvingId === detail.id}
                onClick={() => openRejectModal(detail)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Rejeitar
              </button>
            </>
          ) : null
        }
      />

      {/* Modal para informar o motivo da rejeição */}
      {rejectingQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!isSubmittingRejection) setRejectingQuestion(null);
          }}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-question-title"
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="reject-question-title" className="text-base font-bold text-slate-900">
                  Rejeitar questão
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Informe o motivo da rejeição para orientar o professor autor sobre os ajustes
                  necessários.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingRejection}
                onClick={() => setRejectingQuestion(null)}
                aria-label="Fechar modal de rejeição"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
              {rejectionFormError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{rejectionFormError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="rejection-reason-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  Motivo da rejeição <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="rejection-reason-input"
                  rows={4}
                  required
                  value={rejectionReason}
                  onChange={(event) => {
                    setRejectionReason(event.target.value);
                    if (rejectionFormError) setRejectionFormError(null);
                  }}
                  placeholder="Ex.: O enunciado apresenta ambiguidade na alternativa C; revise o comando..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={isSubmittingRejection}
                  onClick={() => setRejectingQuestion(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRejection}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmittingRejection ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Registrando...
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirmar rejeição
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
