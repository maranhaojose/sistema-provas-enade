import { useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileEdit,
  Loader2,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";
import { questionService } from "../services/question.service";
import {
  DIFFICULTY_LABELS,
  type ProfessorQuestion,
} from "../types/professorQuestion";
import { cn } from "../lib/utils";
import {
  EditorialStatusBadge,
  RejectionReasonAlert,
  getEditorialStatusDescription,
} from "./EditorialStatusBadge";

interface MyQuestionDetailModalProps {
  readonly question: ProfessorQuestion | null;
  readonly onClose: () => void;
  readonly onEdit?: (question: ProfessorQuestion) => void;
  readonly onRequestDelete?: (question: ProfessorQuestion) => void;
  readonly onSubmitForReview?: (question: ProfessorQuestion) => void;
  readonly isSubmittingReview?: boolean;
  readonly onQuestionSynced?: (question: ProfessorQuestion) => void;
  readonly customFooterActions?: (question: ProfessorQuestion) => ReactNode;
}

function formatDateTime(isoDate: string): string {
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

export function MyQuestionDetailModal({
  question,
  onClose,
  onEdit,
  onRequestDelete,
  onSubmitForReview,
  isSubmittingReview = false,
  onQuestionSynced,
  customFooterActions,
}: MyQuestionDetailModalProps) {
  const [detailedQuestion, setDetailedQuestion] = useState<ProfessorQuestion | null>(question);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setDetailedQuestion(question);
    setDetailError(null);
  }, [question]);

  useEffect(() => {
    if (!question) return;

    let isCancelled = false;
    setIsLoadingDetails(true);
    setDetailError(null);

    void questionService
      .getById(question.id)
      .then((fresh) => {
        if (!isCancelled) {
          setDetailedQuestion(fresh);
          onQuestionSynced?.(fresh);
        }
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          setDetailError(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar os detalhes completos da questão.",
          );
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingDetails(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [question, reloadNonce]);

  useEffect(() => {
    if (!question) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [question, onClose]);

  if (!question || !detailedQuestion) {
    return null;
  }

  const statusDescription = getEditorialStatusDescription(
    detailedQuestion.status,
    detailedQuestion.rawStatus,
  );
  const canEdit = Boolean(onEdit) && detailedQuestion.permissions.canEdit;
  const canDelete = Boolean(onRequestDelete) && detailedQuestion.permissions.canDelete;
  const canSubmit = Boolean(onSubmitForReview) && detailedQuestion.permissions.canSubmit;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-detail-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <EditorialStatusBadge
                status={detailedQuestion.status}
                rawStatus={detailedQuestion.rawStatus}
              />
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                <Tag className="h-3 w-3" aria-hidden="true" />
                {detailedQuestion.area}
              </span>
              {detailedQuestion.subject && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  <BookOpen className="h-3 w-3" aria-hidden="true" />
                  {detailedQuestion.subject}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                {DIFFICULTY_LABELS[detailedQuestion.difficulty]}
              </span>
            </div>

            <h2
              id="question-detail-title"
              className="mt-2 text-base font-bold tracking-tight text-slate-900"
            >
              Detalhes da questão
              {typeof detailedQuestion.number === "number" ? ` #${detailedQuestion.number}` : ""}
            </h2>

            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500">
              {detailedQuestion.authorName && (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Autor: {detailedQuestion.authorName}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Criada em {formatDateTime(detailedQuestion.createdAt)}
              </span>
              {detailedQuestion.updatedAt !== detailedQuestion.createdAt && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Atualizada em {formatDateTime(detailedQuestion.updatedAt)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da questão"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {isLoadingDetails && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-500 ring-1 ring-inset ring-slate-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" aria-hidden="true" />
              Sincronizando detalhes atualizados da questão...
            </div>
          )}

          {detailError && (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {detailError} Exibindo os dados carregados na listagem.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce((value) => value + 1)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 shadow-sm ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100/60"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Tentar novamente
              </button>
            </div>
          )}

          {/* Motivo da rejeição */}
          {detailedQuestion.status === "REJECTED" && (
            <RejectionReasonAlert
              reason={detailedQuestion.rejectionReason}
              variant="detailed"
            />
          )}

          {/* Texto-base */}
          {detailedQuestion.contextText && (
            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Texto-base / Contextualização
              </h3>
              <div className="mt-1.5 space-y-2 whitespace-pre-line rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 text-sm leading-relaxed text-slate-700">
                {detailedQuestion.contextText}
              </div>
            </section>
          )}

          {/* Texto de apoio */}
          {detailedQuestion.supportText && (
            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Material de apoio
              </h3>
              <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {detailedQuestion.supportText}
              </pre>
            </section>
          )}

          {/* Enunciado / Comando */}
          <section>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Enunciado / Comando
            </h3>
            <p className="mt-1.5 whitespace-pre-line text-sm font-semibold leading-relaxed text-slate-900">
              {detailedQuestion.prompt || "Enunciado não informado."}
            </p>
          </section>

          {/* Alternativas */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Alternativas
              </h3>
              <span className="text-[11px] font-bold text-emerald-700">
                Gabarito: {detailedQuestion.correctLetter}
              </span>
            </div>

            {detailedQuestion.alternatives.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {detailedQuestion.alternatives.map((alternative) => {
                  const isCorrect = alternative.letter === detailedQuestion.correctLetter;
                  return (
                    <li
                      key={alternative.letter}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm",
                        isCorrect
                          ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                          : "border-slate-200/80 bg-white text-slate-700",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {alternative.letter}
                      </span>
                      <span className="flex-1 leading-relaxed">{alternative.text}</span>
                      {isCorrect && (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                          aria-label="Alternativa correta"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                Nenhuma alternativa detalhada disponível para esta questão.
              </p>
            )}
          </section>

          {/* Resolução comentada */}
          {detailedQuestion.explanation && (
            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Resolução comentada
              </h3>
              <div className="mt-1.5 whitespace-pre-line rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4 text-sm leading-relaxed text-slate-700">
                {detailedQuestion.explanation}
              </div>
            </section>
          )}
        </div>

        {/* Rodapé com ações respeitando permissões */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <p className="text-xs font-medium text-slate-500">{statusDescription}</p>

          <div className="flex flex-wrap items-center gap-2">
            {customFooterActions?.(detailedQuestion)}

            {canDelete && onRequestDelete && (
              <button
                type="button"
                onClick={() => onRequestDelete(detailedQuestion)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remover
              </button>
            )}

            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(detailedQuestion)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-100"
              >
                <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                Editar rascunho
              </button>
            )}

            {canSubmit && onSubmitForReview && (
              <button
                type="button"
                disabled={isSubmittingReview}
                onClick={() => onSubmitForReview(detailedQuestion)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmittingReview ? (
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

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
