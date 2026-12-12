import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  KeyRound,
  ListChecks,
  Loader2,
  Pencil,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import type { EditExamQuestionFormValues } from "../../../schemas/exam.schema";
import { validateExamLocally } from "../../../services/exam.service";
import {
  EXAM_STATUS_META,
  EXAM_STATUS_ORDER,
  type ExamDetail,
  type ExamQuestion,
  type ExamStatus,
  type ExamValidationReport,
  type ExamWorkspaceTab,
} from "../../../types/exam";
import type { AlternativeLetter } from "../../../types/question";
import { cn } from "../../../lib/utils";
import { ExamStatusBadge } from "./ExamStatusBadge";
import { ExamQuestionEditModal } from "./ExamQuestionEditModal";

const LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];

interface ExamWorkspacePanelProps {
  readonly exam: ExamDetail;
  readonly isPreviewMode: boolean;
  readonly onBackToList: () => void;
  readonly onUpdateQuestion: (
    questionId: string,
    values: EditExamQuestionFormValues,
  ) => Promise<void>;
  readonly onSaveAnswerKey: (
    items: readonly { readonly questionId: string; readonly correctLetter: AlternativeLetter }[],
  ) => Promise<void>;
  readonly onRunValidation: () => Promise<ExamValidationReport>;
  readonly onChangeStatus: (status: ExamStatus) => Promise<void>;
  readonly onPublishExam: () => Promise<void>;
}

const TABS: readonly {
  readonly id: ExamWorkspaceTab;
  readonly label: string;
  readonly storyTag: string;
  readonly Icon: typeof ListChecks;
}[] = [
  {
    id: "questions",
    label: "Questões extraídas",
    storyTag: "PB06 · PB07",
    Icon: ListChecks,
  },
  {
    id: "answer-key",
    label: "Gabarito",
    storyTag: "PB08",
    Icon: KeyRound,
  },
  {
    id: "validation",
    label: "Validação",
    storyTag: "PB09",
    Icon: ShieldCheck,
  },
  {
    id: "publication",
    label: "Status & Publicação",
    storyTag: "PB10 · PB11",
    Icon: Rocket,
  },
];

export function ExamWorkspacePanel({
  exam,
  isPreviewMode,
  onBackToList,
  onUpdateQuestion,
  onSaveAnswerKey,
  onRunValidation,
  onChangeStatus,
  onPublishExam,
}: ExamWorkspacePanelProps) {
  const [activeTab, setActiveTab] = useState<ExamWorkspaceTab>("questions");
  const [editingQuestion, setEditingQuestion] = useState<ExamQuestion | null>(null);
  const [draftAnswerKey, setDraftAnswerKey] = useState<
    Record<string, AlternativeLetter | null>
  >(() =>
    Object.fromEntries(exam.questions.map((q) => [q.id, q.correctLetter])),
  );
  const [validationReport, setValidationReport] = useState<ExamValidationReport | null>(
    () => validateExamLocally(exam),
  );
  const [isSavingAnswerKey, setIsSavingAnswerKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState<{
    readonly tone: "success" | "error";
    readonly message: string;
  } | null>(null);

  const localValidation = useMemo(() => validateExamLocally(exam), [exam]);
  const activeValidation = validationReport ?? localValidation;

  const handleSelectAnswerKeyLetter = (
    questionId: string,
    letter: AlternativeLetter,
  ) => {
    setDraftAnswerKey((previous) => ({
      ...previous,
      [questionId]: letter,
    }));
  };

  const handlePersistAnswerKey = async () => {
    const items = exam.questions
      .map((question) => {
        const chosen = draftAnswerKey[question.id] ?? question.correctLetter;
        return chosen ? { questionId: question.id, correctLetter: chosen } : null;
      })
      .filter(
        (
          item,
        ): item is { questionId: string; correctLetter: AlternativeLetter } =>
          item !== null,
      );

    if (items.length === 0) {
      setFeedback({
        tone: "error",
        message: "Selecione ao menos uma alternativa antes de salvar o gabarito.",
      });
      return;
    }

    setIsSavingAnswerKey(true);
    setFeedback(null);
    try {
      await onSaveAnswerKey(items);
      setFeedback({
        tone: "success",
        message: `Gabarito atualizado para ${items.length} questão(ões).`,
      });
    } catch (error: unknown) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o gabarito.",
      });
    } finally {
      setIsSavingAnswerKey(false);
    }
  };

  const handleValidateClick = async () => {
    setIsValidating(true);
    setFeedback(null);
    try {
      const report = await onRunValidation();
      setValidationReport(report);
      setFeedback({
        tone: report.isValid ? "success" : "error",
        message: report.isValid
          ? "Prova validada sem pendências bloqueantes."
          : "Foram encontradas pendências que impedem a publicação.",
      });
    } catch (error: unknown) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error ? error.message : "Erro ao validar a prova.",
      });
    } finally {
      setIsValidating(false);
    }
  };

  const handleStatusTransition = async (nextStatus: ExamStatus) => {
    setIsUpdatingStatus(true);
    setFeedback(null);
    try {
      await onChangeStatus(nextStatus);
      setFeedback({
        tone: "success",
        message: `Status da prova atualizado para "${EXAM_STATUS_META[nextStatus].label}".`,
      });
    } catch (error: unknown) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível alterar o status da prova.",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handlePublishClick = async () => {
    setIsUpdatingStatus(true);
    setFeedback(null);
    try {
      await onPublishExam();
      setFeedback({
        tone: "success",
        message: "Simulado publicado com sucesso e liberado para os alunos.",
      });
    } catch (error: unknown) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível publicar o simulado.",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho do workspace da prova */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBackToList}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Voltar para lista de provas
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                {exam.title}
              </h2>
              <ExamStatusBadge status={exam.status} />
              {isPreviewMode && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                  Pré-visualização local
                </span>
              )}
            </div>

            <p className="text-xs font-medium text-slate-500">
              {exam.course} · Edição {exam.year} ·{" "}
              {exam.sourceFileName ? `Arquivo: ${exam.sourceFileName}` : "Importação manual"}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center sm:min-w-[270px]">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Questões
              </p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-slate-900">
                {exam.questions.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Gabarito
              </p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-slate-900">
                {exam.questions.filter((q) => q.correctLetter !== null).length}/
                {exam.questions.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Válidas
              </p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-700">
                {localValidation.validQuestions}/{localValidation.totalQuestions}
              </p>
            </div>
          </div>
        </div>

        {/* Navegação por abas das histórias PB06–PB11 */}
        <div
          className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4"
          role="tablist"
          aria-label="Etapas de gerenciamento da prova"
        >
          {TABS.map(({ id, label, storyTag, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                  isActive
                    ? "bg-brand-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    isActive ? "bg-white/20 text-white" : "bg-white text-slate-500",
                  )}
                >
                  {storyTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold",
            feedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Aba 1: PB06 & PB07 — Listagem e edição das questões extraídas */}
      {activeTab === "questions" && (
        <section className="space-y-3" aria-label="Questões extraídas da prova">
          {exam.questions.length === 0 ? (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
              <FileText className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                Nenhuma questão extraída encontrada nesta prova
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Quando o parser finalizar a leitura do PDF, as questões aparecerão aqui para revisão.
              </p>
            </div>
          ) : (
            exam.questions.map((question) => (
              <article
                key={question.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:border-slate-300 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-white">
                        Q{question.number}
                      </span>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                        {question.area}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                          question.correctLetter
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-amber-50 text-amber-800 ring-amber-200",
                        )}
                      >
                        {question.correctLetter
                          ? `Gabarito: ${question.correctLetter}`
                          : "Sem gabarito"}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-xs font-medium leading-relaxed text-slate-700">
                      {question.contextText || question.prompt}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {question.alternatives.length} alternativa(s) extraída(s)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingQuestion(question)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Editar / Revisar
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Aba 2: PB08 — Definição do gabarito */}
      {activeTab === "answer-key" && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Definição de Gabarito Oficial (PB08)
              </h3>
              <p className="text-xs text-slate-500">
                Marque a alternativa correta (A–E) para cada questão extraída e salve em lote.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePersistAnswerKey}
              disabled={isSavingAnswerKey || exam.questions.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {isSavingAnswerKey ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Salvar gabarito
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {exam.questions.map((question) => {
              const selectedLetter =
                draftAnswerKey[question.id] ?? question.correctLetter;

              return (
                <div
                  key={question.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">
                      Questão {question.number} ·{" "}
                      <span className="font-medium text-slate-500">{question.area}</span>
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {question.prompt || question.contextText}
                    </p>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    role="group"
                    aria-label={`Gabarito da questão ${question.number}`}
                  >
                    {LETTERS.map((letter) => {
                      const active = selectedLetter === letter;
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() =>
                            handleSelectAnswerKeyLetter(question.id, letter)
                          }
                          aria-pressed={active}
                          className={cn(
                            "h-8 w-8 rounded-lg text-xs font-extrabold transition",
                            active
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand-300 hover:bg-brand-50",
                          )}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Aba 3: PB09 — Validação da prova */}
      {activeTab === "validation" && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Checklist de Validação da Prova (PB09)
              </h3>
              <p className="text-xs text-slate-500">
                Verifica enunciados, 5 alternativas (A–E) e gabarito antes da publicação.
              </p>
            </div>
            <button
              type="button"
              onClick={handleValidateClick}
              disabled={isValidating}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {isValidating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Executar validação
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div
              className={cn(
                "rounded-2xl border p-4 text-xs font-semibold",
                activeValidation.isValid
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800",
              )}
            >
              {activeValidation.isValid
                ? `Tudo pronto: ${activeValidation.validQuestions} de ${activeValidation.totalQuestions} questões aprovadas.`
                : `Pendências encontradas: ${activeValidation.missingAnswerKeyCount} questão(ões) sem gabarito e ${activeValidation.issues.filter((i) => i.severity === "error").length} erro(s) bloqueante(s).`}
            </div>

            {activeValidation.issues.length > 0 && (
              <ul className="space-y-2">
                {activeValidation.issues.map((issue, index) => (
                  <li
                    key={`${issue.questionId ?? "exam"}-${issue.field}-${index}`}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
                      issue.severity === "error"
                        ? "border-rose-200 bg-rose-50/70 text-rose-700"
                        : "border-amber-200 bg-amber-50/70 text-amber-800",
                    )}
                  >
                    <span>{issue.message}</span>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase">
                      {issue.severity === "error" ? "Bloqueante" : "Aviso"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Aba 4: PB10 & PB11 — Gerenciamento do status e Publicação */}
      {activeTab === "publication" && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-6">
            <h3 className="text-sm font-extrabold text-slate-900">
              Gerenciamento de Status (PB10)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Controle a etapa editorial da prova no fluxo administrativo.
            </p>

            <div className="mt-4 space-y-2">
              {EXAM_STATUS_ORDER.filter((status) => status !== "PUBLISHED").map(
                (status) => {
                  const meta = EXAM_STATUS_META[status];
                  const isCurrent = exam.status === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      disabled={isCurrent || isUpdatingStatus}
                      onClick={() => handleStatusTransition(status)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition",
                        isCurrent
                          ? "border-brand-300 bg-brand-50/60"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {meta.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {meta.description}
                        </p>
                      </div>
                      {isCurrent && (
                        <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          Atual
                        </span>
                      )}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-6">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Publicação do Simulado (PB11)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Ao publicar, o simulado fica disponível para resolução pelos alunos.
              </p>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="font-bold text-slate-800">Pré-requisitos:</p>
                <ul className="mt-2 space-y-1.5 text-slate-600">
                  <li>
                    • Questões válidas: {localValidation.validQuestions}/
                    {localValidation.totalQuestions}
                  </li>
                  <li>
                    • Gabaritos pendentes: {localValidation.missingAnswerKeyCount}
                  </li>
                  <li>
                    • Status apto para publicação:{" "}
                    {localValidation.isValid ? "Sim" : "Pendente"}
                  </li>
                </ul>
              </div>
            </div>

            <button
              type="button"
              disabled={
                !localValidation.isValid ||
                exam.status === "PUBLISHED" ||
                isUpdatingStatus
              }
              onClick={handlePublishClick}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {isUpdatingStatus ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Rocket className="h-4 w-4" aria-hidden="true" />
              )}
              {exam.status === "PUBLISHED"
                ? "Simulado já publicado"
                : "Publicar simulado para alunos"}
            </button>
          </div>
        </section>
      )}

      <ExamQuestionEditModal
        question={editingQuestion}
        onClose={() => setEditingQuestion(null)}
        onSave={onUpdateQuestion}
      />
    </div>
  );
}
