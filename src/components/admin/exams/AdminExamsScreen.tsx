import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Eye,
  FileText,
  FileUp,
  FolderKanban,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import type {
  EditExamQuestionFormValues,
  UploadExamPdfFormValues,
} from "../../../schemas/exam.schema";
import { examService, validateExamLocally } from "../../../services/exam.service";
import {
  EXAM_STATUS_META,
  EXAM_STATUS_ORDER,
  type ExamDetail,
  type ExamStatus,
  type ExamStatusFilter,
  type ExamSummary,
  type ExamValidationReport,
} from "../../../types/exam";
import type { AlternativeLetter } from "../../../types/question";
import type { AppUser } from "../../../types/user";
import { cn } from "../../../lib/utils";
import { ExamPdfUploadModal } from "./ExamPdfUploadModal";
import { ExamStatusBadge } from "./ExamStatusBadge";
import { ExamWorkspacePanel } from "./ExamWorkspacePanel";

interface AdminExamsScreenProps {
  readonly user: AppUser;
  readonly onNavigateHome: () => void;
}

function createDemoExamDetail(): ExamDetail {
  const now = new Date().toISOString();
  return {
    id: "demo-enade-2021",
    title: "ENADE 2021 · Ciência da Computação (Demonstração)",
    year: 2021,
    course: "Ciência da Computação",
    description:
      "Prova de demonstração local para validar o fluxo administrativo antes da integração com /admin/exams.",
    status: "IN_REVIEW",
    sourceFileName: "prova_enade_2021_computacao.pdf",
    questionsCount: 2,
    answeredKeyCount: 1,
    reviewedCount: 1,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    deletedAt: null,
    questions: [
      {
        id: "demo-q-1",
        examId: "demo-enade-2021",
        number: 1,
        area: "Algoritmos e Estruturas de Dados",
        difficulty: "medium",
        contextText:
          "Considere uma árvore binária de busca balanceada (AVL) contendo n chaves distintas.",
        supportText: null,
        prompt:
          "No pior caso, qual a complexidade assintótica da operação de busca nessa estrutura?",
        correctLetter: "B",
        explanation:
          "Por manter altura O(log n), a busca em uma árvore AVL executa em O(log n) no pior caso.",
        alternatives: [
          { letter: "A", text: "O(1)" },
          { letter: "B", text: "O(log n)" },
          { letter: "C", text: "O(n)" },
          { letter: "D", text: "O(n log n)" },
          { letter: "E", text: "O(n²)" },
        ],
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: "demo-q-2",
        examId: "demo-enade-2021",
        number: 2,
        area: "Banco de Dados",
        difficulty: "easy",
        contextText:
          "Um sistema transacional utiliza controle de concorrência e log de recuperação para garantir propriedades ACID.",
        supportText: null,
        prompt:
          "Qual propriedade garante que uma transação confirmada permaneça persistida mesmo após falha de energia?",
        correctLetter: null,
        explanation: "",
        alternatives: [
          { letter: "A", text: "Atomicidade" },
          { letter: "B", text: "Consistência" },
          { letter: "C", text: "Isolamento" },
          { letter: "D", text: "Durabilidade" },
          { letter: "E", text: "Serializabilidade" },
        ],
        updatedAt: now,
        deletedAt: null,
      },
    ],
  };
}

function summarizeExam(detail: ExamDetail): ExamSummary {
  return {
    id: detail.id,
    title: detail.title,
    year: detail.year,
    course: detail.course,
    description: detail.description,
    status: detail.status,
    sourceFileName: detail.sourceFileName,
    questionsCount: detail.questions.length,
    answeredKeyCount: detail.questions.filter((q) => q.correctLetter !== null).length,
    reviewedCount: detail.questions.filter((q) => q.explanation.trim().length > 0).length,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    publishedAt: detail.publishedAt,
    deletedAt: detail.deletedAt,
  };
}

export function AdminExamsScreen({ user, onNavigateHome }: AdminExamsScreenProps) {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [previewDetailsById, setPreviewDetailsById] = useState<
    Record<string, ExamDetail>
  >({});
  const [selectedExam, setSelectedExam] = useState<ExamDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState<ExamStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  const isAdmin = user.role === "ADMIN";

  const loadExams = useCallback(async () => {
    if (!isAdmin) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setApiNotice(null);

    try {
      const data = await examService.listExams();
      setExams(data);
      setIsPreviewMode(false);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar as provas do servidor.";
      setApiNotice(
        `${message} (Os endpoints /admin/exams serão conectados na Sprint 3.)`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const handleEnablePreviewMode = () => {
    const demo = createDemoExamDetail();
    setIsPreviewMode(true);
    setPreviewDetailsById({ [demo.id]: demo });
    setExams([summarizeExam(demo)]);
    setApiNotice(null);
  };

  const handleOpenExam = async (examId: string) => {
    if (isPreviewMode) {
      const localDetail = previewDetailsById[examId];
      if (localDetail) {
        setSelectedExam(localDetail);
      }
      return;
    }

    setIsLoadingDetail(true);
    try {
      const detail = await examService.getExamById(examId);
      setSelectedExam(detail);
    } catch (error: unknown) {
      setApiNotice(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir os detalhes da prova.",
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const syncPreviewExam = (updated: ExamDetail) => {
    setPreviewDetailsById((prev) => ({ ...prev, [updated.id]: updated }));
    setExams((prev) => {
      const summary = summarizeExam(updated);
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? summary : item))
        : [summary, ...prev];
    });
    setSelectedExam(updated);
  };

  const handleUploadPdf = async (values: UploadExamPdfFormValues) => {
    if (isPreviewMode) {
      const now = new Date().toISOString();
      const created: ExamDetail = {
        id: `demo-exam-${Date.now()}`,
        title: values.title.trim(),
        year: values.year,
        course: values.course.trim(),
        description: values.description?.trim() || null,
        status: "DRAFT",
        sourceFileName: values.file?.name ?? "prova.pdf",
        questionsCount: 0,
        answeredKeyCount: 0,
        reviewedCount: 0,
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
        deletedAt: null,
        questions: [],
      };
      syncPreviewExam(created);
      return;
    }

    const created = await examService.uploadExamPdf(values);
    setExams((prev) => [summarizeExam(created), ...prev]);
    setSelectedExam(created);
  };

  const handleUpdateQuestion = async (
    questionId: string,
    values: EditExamQuestionFormValues,
  ) => {
    if (!selectedExam) return;

    if (isPreviewMode) {
      const now = new Date().toISOString();
      const updatedDetail: ExamDetail = {
        ...selectedExam,
        updatedAt: now,
        questions: selectedExam.questions.map((q) =>
          q.id === questionId
            ? {
                ...q,
                number: values.number,
                area: values.area,
                difficulty: values.difficulty,
                contextText: values.contextText,
                supportText: values.supportText?.trim() || null,
                prompt: values.prompt,
                correctLetter: values.correctLetter,
                explanation: values.explanation ?? "",
                alternatives: values.alternatives,
                updatedAt: now,
              }
            : q,
        ),
      };
      syncPreviewExam(updatedDetail);
      return;
    }

    const updatedQuestion = await examService.updateExamQuestion(
      selectedExam.id,
      questionId,
      values,
    );
    setSelectedExam((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === updatedQuestion.id ? updatedQuestion : q,
            ),
          }
        : null,
    );
  };

  const handleSaveAnswerKey = async (
    items: readonly { readonly questionId: string; readonly correctLetter: AlternativeLetter }[],
  ) => {
    if (!selectedExam) return;

    if (isPreviewMode) {
      const answerMap = new Map(items.map((i) => [i.questionId, i.correctLetter]));
      const now = new Date().toISOString();
      const updatedDetail: ExamDetail = {
        ...selectedExam,
        updatedAt: now,
        questions: selectedExam.questions.map((q) => ({
          ...q,
          correctLetter: answerMap.get(q.id) ?? q.correctLetter,
        })),
      };
      syncPreviewExam(updatedDetail);
      return;
    }

    const updated = await examService.updateAnswerKey(selectedExam.id, items);
    setSelectedExam(updated);
  };

  const handleRunValidation = async (): Promise<ExamValidationReport> => {
    if (!selectedExam) {
      throw new Error("Nenhuma prova selecionada.");
    }
    if (isPreviewMode) {
      return validateExamLocally(selectedExam);
    }
    return examService.validateExam(selectedExam.id);
  };

  const handleChangeStatus = async (status: ExamStatus) => {
    if (!selectedExam) return;

    if (isPreviewMode) {
      syncPreviewExam({
        ...selectedExam,
        status,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const summary = await examService.updateExamStatus(selectedExam.id, status);
    setSelectedExam((prev) => (prev ? { ...prev, status: summary.status } : null));
    setExams((prev) => prev.map((e) => (e.id === summary.id ? summary : e)));
  };

  const handlePublishExam = async () => {
    if (!selectedExam) return;

    if (isPreviewMode) {
      const now = new Date().toISOString();
      syncPreviewExam({
        ...selectedExam,
        status: "PUBLISHED",
        publishedAt: now,
        updatedAt: now,
      });
      return;
    }

    const summary = await examService.publishExam(selectedExam.id);
    setSelectedExam((prev) =>
      prev
        ? { ...prev, status: summary.status, publishedAt: summary.publishedAt }
        : null,
    );
    setExams((prev) => prev.map((e) => (e.id === summary.id ? summary : e)));
  };

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      if (exam.deletedAt !== null) return false;
      if (statusFilter !== "ALL" && exam.status !== statusFilter) return false;
      if (!query) return true;
      return (
        exam.title.toLowerCase().includes(query) ||
        exam.course.toLowerCase().includes(query) ||
        String(exam.year).includes(query)
      );
    });
  }, [exams, searchQuery, statusFilter]);

  if (!isAdmin) {
    return (
      <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 sm:px-6">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Acesso restrito à Administração
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Apenas usuários com perfil administrativo podem importar, validar e publicar provas do simulado.
          </p>
          <button
            type="button"
            onClick={onNavigateHome}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao início
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 sm:px-6">
      {selectedExam ? (
        <ExamWorkspacePanel
          exam={selectedExam}
          isPreviewMode={isPreviewMode}
          onBackToList={() => setSelectedExam(null)}
          onUpdateQuestion={handleUpdateQuestion}
          onSaveAnswerKey={handleSaveAnswerKey}
          onRunValidation={handleRunValidation}
          onChangeStatus={handleChangeStatus}
          onPublishExam={handlePublishExam}
        />
      ) : (
        <div className="space-y-5">
          {/* Cabeçalho da tela de gestão de provas */}
          <div className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                  <FolderKanban className="h-3 w-3" aria-hidden="true" />
                  Gestão de Provas
                </span>
                {isPreviewMode && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                    Modo demonstração local
                  </span>
                )}
              </div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                Importação, Revisão e Publicação de Provas
              </h1>
              <p className="text-xs text-slate-500">
                Envie arquivos PDF do ENADE, revise as questões extraídas, defina o gabarito e publique simulados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadExams()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isLoading && "animate-spin")}
                  aria-hidden="true"
                />
                Atualizar
              </button>

              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                Importar Prova (PDF)
              </button>
            </div>
          </div>

          {apiNotice && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="font-bold">API de provas ainda não conectada</p>
                  <p className="mt-0.5 text-amber-800">{apiNotice}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleEnablePreviewMode}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-950"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Testar layout com dados locais
              </button>
            </div>
          )}

          {/* Filtros de busca e status */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-bold transition",
                  statusFilter === "ALL"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80",
                )}
              >
                Todas ({exams.length})
              </button>
              {EXAM_STATUS_ORDER.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-bold transition",
                    statusFilter === status
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80",
                  )}
                >
                  {EXAM_STATUS_META[status].label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar por título, curso ou ano..."
                aria-label="Buscar provas"
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          {/* Lista de provas */}
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200/80 bg-white p-12 text-xs font-semibold text-slate-500 shadow-card">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />
              Carregando provas cadastradas...
            </div>
          ) : filteredExams.length === 0 ? (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-10 text-center shadow-card">
              <FileText className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-bold text-slate-800">
                Nenhuma prova encontrada
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Envie um PDF oficial ou ative o modo de demonstração para explorar o fluxo administrativo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredExams.map((exam) => (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:border-slate-300"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ExamStatusBadge status={exam.status} />
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        ENADE {exam.year}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                        {exam.title}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {exam.course}
                      </p>
                    </div>

                    {exam.description && (
                      <p className="line-clamp-2 text-xs text-slate-500">
                        {exam.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-4 text-[11px] font-bold text-slate-500">
                      <span>{exam.questionsCount} questões</span>
                      <span>
                        Gabarito: {exam.answeredKeyCount}/{exam.questionsCount}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isLoadingDetail}
                      onClick={() => void handleOpenExam(exam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      Gerenciar prova
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <ExamPdfUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUpload={handleUploadPdf}
      />
    </main>
  );
}
