import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  FileText,
  Info,
  Loader2,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { studyAreas } from "../data/areas";
import { AuthError } from "../services/auth.service";
import { questionService } from "../services/question.service";
import type { AlternativeLetter } from "../types/question";
import {
  DIFFICULTY_LABELS,
  EDITORIAL_STATUS_META,
  type CreateQuestionStatus,
  type ProfessorQuestion,
  type QuestionDifficultyApi,
} from "../types/professorQuestion";
import type { AppUser } from "../types/user";
import { cn } from "../lib/utils";

const ALTERNATIVE_LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];

type AlternativesDraft = Record<AlternativeLetter, string>;

interface FormValidationErrors {
  area?: string;
  prompt?: string;
  correctLetter?: string;
  alternatives: Partial<Record<AlternativeLetter, string>>;
}

interface CreateQuestionScreenProps {
  readonly user: AppUser;
  readonly onNavigateHome: () => void;
  readonly onNavigateMyQuestions: () => void;
}

function createEmptyAlternatives(): AlternativesDraft {
  return {
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
  };
}

function hasValidationErrors(errors: FormValidationErrors): boolean {
  return Boolean(
    errors.area ||
      errors.prompt ||
      errors.correctLetter ||
      Object.keys(errors.alternatives).length > 0,
  );
}

export function CreateQuestionScreen({
  user,
  onNavigateHome,
  onNavigateMyQuestions,
}: CreateQuestionScreenProps) {
  const [area, setArea] = useState("");
  const [subject, setSubject] = useState("");
  const [difficulty, setDifficulty] = useState<QuestionDifficultyApi>("medium");
  const [contextText, setContextText] = useState("");
  const [supportText, setSupportText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [alternatives, setAlternatives] = useState<AlternativesDraft>(createEmptyAlternatives);
  const [correctLetter, setCorrectLetter] = useState<AlternativeLetter | null>(null);
  const [explanation, setExplanation] = useState("");

  const [validationErrors, setValidationErrors] = useState<FormValidationErrors>({
    alternatives: {},
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [backendFieldErrors, setBackendFieldErrors] = useState<Record<string, string[]>>({});
  const [submittingStatus, setSubmittingStatus] = useState<CreateQuestionStatus | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    readonly question: ProfessorQuestion;
    readonly requestedStatus: CreateQuestionStatus;
  } | null>(null);

  const isProfessor = user.role === "PROFESSOR";

  const matchedStudyArea = useMemo(
    () =>
      studyAreas.find(
        (item) => item.title.toLowerCase() === area.trim().toLowerCase(),
      ) ?? null,
    [area],
  );

  const filledAlternativesCount = useMemo(
    () => ALTERNATIVE_LETTERS.filter((letter) => alternatives[letter].trim().length > 0).length,
    [alternatives],
  );

  const validateForm = (): FormValidationErrors => {
    const errors: FormValidationErrors = { alternatives: {} };

    if (area.trim().length === 0) {
      errors.area = "Informe a disciplina da questão.";
    }

    if (prompt.trim().length === 0) {
      errors.prompt = "Informe o enunciado da questão.";
    }

    for (const letter of ALTERNATIVE_LETTERS) {
      if (alternatives[letter].trim().length === 0) {
        errors.alternatives[letter] = `Preencha o texto da alternativa ${letter}.`;
      }
    }

    if (!correctLetter) {
      errors.correctLetter = "Selecione exatamente uma alternativa como resposta correta.";
    }

    return errors;
  };

  const resetForm = () => {
    setArea("");
    setSubject("");
    setDifficulty("medium");
    setContextText("");
    setSupportText("");
    setPrompt("");
    setAlternatives(createEmptyAlternatives());
    setCorrectLetter(null);
    setExplanation("");
    setValidationErrors({ alternatives: {} });
    setSubmitError(null);
    setBackendFieldErrors({});
  };

  const submitQuestion = async (targetStatus: CreateQuestionStatus) => {
    if (!isProfessor || submittingStatus !== null) {
      return;
    }

    setSubmitError(null);
    setBackendFieldErrors({});
    setCreatedResult(null);

    const errors = validateForm();
    setValidationErrors(errors);

    if (hasValidationErrors(errors)) {
      setSubmitError("Revise os campos obrigatórios destacados antes de enviar a questão.");
      return;
    }

    if (!correctLetter) {
      return;
    }

    const trimmedArea = area.trim();
    const trimmedSubject = subject.trim();
    const trimmedContext = contextText.trim();
    const trimmedSupport = supportText.trim();
    const trimmedPrompt = prompt.trim();
    const trimmedExplanation = explanation.trim();

    setSubmittingStatus(targetStatus);
    try {
      const created = await questionService.create({
        area: trimmedArea,
        areaSlug: matchedStudyArea?.slug ?? null,
        subject: trimmedSubject || null,
        difficulty,
        contextText: trimmedContext || trimmedPrompt,
        supportText: trimmedSupport || null,
        prompt: trimmedPrompt,
        correctLetter,
        explanation: trimmedExplanation,
        alternatives: ALTERNATIVE_LETTERS.map((letter) => ({
          letter,
          text: alternatives[letter].trim(),
        })),
        status: targetStatus,
      });

      setCreatedResult({
        question: created,
        requestedStatus: targetStatus,
      });
      resetForm();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        setSubmitError(error.message);
        if (error.fieldErrors) {
          setBackendFieldErrors(error.fieldErrors);
        }
      } else {
        setSubmitError(
          error instanceof Error
            ? error.message
            : "Não foi possível cadastrar a questão. Tente novamente.",
        );
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmittingStatus(null);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion("PENDING");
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
            O cadastro de novas questões é reservado aos docentes autenticados na plataforma.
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

  const isSubmitting = submittingStatus !== null;
  const createdStatusMeta = createdResult
    ? EDITORIAL_STATUS_META[createdResult.question.status]
    : null;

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
                Publicar questão
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                <FilePlus2 className="h-3 w-3" aria-hidden="true" />
                Fluxo editorial
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Cadastre uma nova questão como rascunho ou envie diretamente para revisão
              administrativa.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateMyQuestions}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700"
        >
          <FileText className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
          Minhas questões
        </button>
      </div>

      {/* Banner informativo de autoria e fluxo editorial */}
      <div className="mb-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
          <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <p className="font-bold text-slate-800">Autoria automática</p>
            <p className="mt-0.5 leading-relaxed">
              A questão será vinculada automaticamente à sua conta docente ({user.name} ·{" "}
              {user.department}) pelo servidor no momento do envio.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-xs text-brand-900 shadow-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <p className="font-bold text-brand-900">Revisão obrigatória antes da publicação</p>
            <p className="mt-0.5 leading-relaxed text-brand-800/90">
              Você pode salvar como <strong>Rascunho (DRAFT)</strong> ou enviar para revisão (
              <strong>PENDING</strong>). A publicação (<strong>PUBLISHED</strong>) ocorre somente
              após aprovação editorial.
            </p>
          </div>
        </div>
      </div>

      {/* Aviso se docente ainda não estiver verificado */}
      {!user.isVerified && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs font-semibold text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Seu cadastro docente ainda aguarda validação pela Administração. Caso o backend exija
            validação prévia para cadastrar ou enviar questões para revisão, a resposta do servidor
            será exibida abaixo.
          </p>
        </div>
      )}

      {/* Feedback de sucesso */}
      {createdResult && createdStatusMeta && (
        <section
          role="status"
          aria-live="polite"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 shadow-sm"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-emerald-950">
                    {createdResult.requestedStatus === "PENDING"
                      ? "Questão enviada para revisão com sucesso!"
                      : "Rascunho salvo com sucesso!"}
                  </h2>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                      createdStatusMeta.badgeClassName,
                    )}
                  >
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", createdStatusMeta.dotClassName)}
                    />
                    {createdStatusMeta.label} ({createdResult.question.status})
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                  {createdResult.requestedStatus === "PENDING"
                    ? "Sua questão recebeu o status PENDING e já está na fila de revisão administrativa."
                    : "Sua questão foi salva com o status DRAFT e pode ser editada quando desejar em Minhas questões."}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onNavigateMyQuestions}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Ver em Minhas questões
              </button>
              <button
                type="button"
                onClick={() => setCreatedResult(null)}
                className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100/60"
              >
                Dispensar
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Feedback de erro */}
      {submitError && (
        <section
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-semibold text-rose-700 shadow-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <div className="min-w-0">
            <p>{submitError}</p>
            {Object.keys(backendFieldErrors).length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 font-medium">
                {Object.entries(backendFieldErrors).flatMap(([field, messages]) =>
                  messages.map((message, index) => (
                    <li key={`${field}-${index}`}>
                      {field}: {message}
                    </li>
                  )),
                )}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Formulário de cadastro */}
      <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
        {/* Bloco 1: Classificação / Informações complementares */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <BookOpen className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Classificação da questão</h2>
              <p className="text-[11px] text-slate-500">
                Defina disciplina, assunto complementar e nível de dificuldade.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="question-area"
                className="block text-xs font-bold text-slate-700"
              >
                Disciplina <span className="text-rose-600">*</span>
              </label>
              <input
                id="question-area"
                type="text"
                list="create-question-areas"
                required
                aria-invalid={Boolean(validationErrors.area)}
                aria-describedby={validationErrors.area ? "question-area-error" : undefined}
                value={area}
                onChange={(event) => {
                  setArea(event.target.value);
                  if (validationErrors.area) {
                    setValidationErrors((prev) => ({ ...prev, area: undefined }));
                  }
                }}
                placeholder="Ex.: Banco de Dados"
                className={cn(
                  "mt-1.5 h-10 w-full rounded-xl border bg-slate-50/70 px-3 text-xs font-medium text-slate-900 transition focus:bg-white focus:outline-none",
                  validationErrors.area
                    ? "border-rose-300 bg-rose-50/40 focus:border-rose-500"
                    : "border-slate-200 focus:border-brand-500",
                )}
              />
              <datalist id="create-question-areas">
                {studyAreas.map((studyArea) => (
                  <option key={studyArea.slug} value={studyArea.title} />
                ))}
              </datalist>
              {validationErrors.area && (
                <p id="question-area-error" className="mt-1 text-[11px] font-semibold text-rose-600">
                  {validationErrors.area}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="question-subject"
                className="block text-xs font-bold text-slate-700"
              >
                Assunto / Tópico{" "}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                id="question-subject"
                type="text"
                list="create-question-subtopics"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder={
                  matchedStudyArea?.subtopics[0]
                    ? `Ex.: ${matchedStudyArea.subtopics[0]}`
                    : "Ex.: Normalização, SQL, Complexidade"
                }
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 transition focus:border-brand-500 focus:bg-white focus:outline-none"
              />
              {matchedStudyArea && (
                <datalist id="create-question-subtopics">
                  {matchedStudyArea.subtopics.map((topic) => (
                    <option key={topic} value={topic} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label
                htmlFor="question-difficulty"
                className="block text-xs font-bold text-slate-700"
              >
                Nível de dificuldade
              </label>
              <select
                id="question-difficulty"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value as QuestionDifficultyApi)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 transition focus:border-brand-500 focus:bg-white focus:outline-none"
              >
                {(Object.keys(DIFFICULTY_LABELS) as QuestionDifficultyApi[]).map((key) => (
                  <option key={key} value={key}>
                    {DIFFICULTY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Bloco 2: Enunciado e textos de apoio */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="mb-4 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">Enunciado da questão</h2>
            <p className="text-[11px] text-slate-500">
              Redija o comando principal e, se desejar, adicione contextualização e material de
              apoio.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="question-context"
                className="block text-xs font-bold text-slate-700"
              >
                Texto-base / Contextualização{" "}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <textarea
                id="question-context"
                rows={3}
                value={contextText}
                onChange={(event) => setContextText(event.target.value)}
                placeholder="Situação-problema ou contexto introdutório no estilo ENADE..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 transition focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="question-support"
                className="block text-xs font-bold text-slate-700"
              >
                Material de apoio{" "}
                <span className="font-normal text-slate-400">
                  (opcional — trecho de código, consulta SQL ou tabela)
                </span>
              </label>
              <textarea
                id="question-support"
                rows={3}
                value={supportText}
                onChange={(event) => setSupportText(event.target.value)}
                placeholder="Opcional: insira um trecho de código ou dado de apoio..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-xs leading-relaxed text-slate-900 transition focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="question-prompt"
                  className="block text-xs font-bold text-slate-700"
                >
                  Enunciado / Comando da questão <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] font-medium tabular-nums text-slate-400">
                  {prompt.trim().length} caracteres
                </span>
              </div>
              <textarea
                id="question-prompt"
                rows={4}
                required
                aria-invalid={Boolean(validationErrors.prompt)}
                aria-describedby={validationErrors.prompt ? "question-prompt-error" : undefined}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  if (validationErrors.prompt) {
                    setValidationErrors((prev) => ({ ...prev, prompt: undefined }));
                  }
                }}
                placeholder="Descreva claramente a pergunta ou o comando da questão..."
                className={cn(
                  "mt-1.5 w-full rounded-xl border bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 transition focus:bg-white focus:outline-none",
                  validationErrors.prompt
                    ? "border-rose-300 bg-rose-50/40 focus:border-rose-500"
                    : "border-slate-200 focus:border-brand-500",
                )}
              />
              {validationErrors.prompt && (
                <p
                  id="question-prompt-error"
                  className="mt-1 text-[11px] font-semibold text-rose-600"
                >
                  {validationErrors.prompt}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bloco 3: Exatamente cinco alternativas + seleção única da correta */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="mb-4 flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Alternativas (5 obrigatórias) <span className="text-rose-600">*</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Preencha exatamente cinco alternativas (A até E) e marque a única resposta correta.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold tabular-nums text-slate-600">
                {filledAlternativesCount}/5 preenchidas
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset",
                  correctLetter
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-amber-50 text-amber-800 ring-amber-200",
                )}
              >
                {correctLetter ? `Gabarito: ${correctLetter}` : "Nenhuma correta selecionada"}
              </span>
            </div>
          </div>

          {validationErrors.correctLetter && (
            <div
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationErrors.correctLetter}</span>
            </div>
          )}

          <fieldset className="space-y-3">
            <legend className="sr-only">
              Alternativas da questão e seleção da única alternativa correta
            </legend>

            {ALTERNATIVE_LETTERS.map((letter) => {
              const isSelected = correctLetter === letter;
              const altError = validationErrors.alternatives[letter];

              return (
                <div
                  key={letter}
                  className={cn(
                    "rounded-2xl border p-3.5 transition",
                    isSelected
                      ? "border-emerald-300 bg-emerald-50/45 ring-1 ring-inset ring-emerald-200/70"
                      : altError
                        ? "border-rose-200 bg-rose-50/30"
                        : "border-slate-200/80 bg-slate-50/40",
                  )}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 pt-1.5">
                      <input
                        type="radio"
                        name="correctLetter"
                        value={letter}
                        checked={isSelected}
                        onChange={() => {
                          setCorrectLetter(letter);
                          if (validationErrors.correctLetter) {
                            setValidationErrors((prev) => ({
                              ...prev,
                              correctLetter: undefined,
                            }));
                          }
                        }}
                        aria-label={`Marcar alternativa ${letter} como correta`}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold transition",
                          isSelected
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200",
                        )}
                      >
                        {letter}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-bold sm:w-16",
                          isSelected ? "text-emerald-700" : "text-slate-400",
                        )}
                      >
                        {isSelected ? "Correta" : "Marcar"}
                      </span>
                    </label>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        required
                        aria-label={`Texto da alternativa ${letter}`}
                        aria-invalid={Boolean(altError)}
                        aria-describedby={altError ? `alt-${letter}-error` : undefined}
                        value={alternatives[letter]}
                        onChange={(event) => {
                          const value = event.target.value;
                          setAlternatives((previous) => ({
                            ...previous,
                            [letter]: value,
                          }));
                          if (validationErrors.alternatives[letter]) {
                            setValidationErrors((previous) => {
                              const nextAlternatives = { ...previous.alternatives };
                              delete nextAlternatives[letter];
                              return {
                                ...previous,
                                alternatives: nextAlternatives,
                              };
                            });
                          }
                        }}
                        placeholder={`Digite o texto da alternativa ${letter}...`}
                        className={cn(
                          "h-10 w-full rounded-xl border bg-white px-3 text-xs font-medium text-slate-900 transition focus:outline-none",
                          altError
                            ? "border-rose-300 focus:border-rose-500"
                            : "border-slate-200 focus:border-brand-500",
                        )}
                      />
                      {altError && (
                        <p
                          id={`alt-${letter}-error`}
                          className="mt-1 text-[11px] font-semibold text-rose-600"
                        >
                          {altError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </fieldset>
        </section>

        {/* Bloco 4: Resolução comentada (opcional) */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <label htmlFor="question-explanation" className="block text-sm font-bold text-slate-900">
            Resolução comentada{" "}
            <span className="text-xs font-normal text-slate-400">(opcional)</span>
          </label>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Explique por que a alternativa selecionada é a correta para apoiar o estudo dos alunos.
          </p>
          <textarea
            id="question-explanation"
            rows={3}
            value={explanation}
            onChange={(event) => setExplanation(event.target.value)}
            placeholder="Justificativa do gabarito e comentários pedagógicos..."
            className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 transition focus:border-brand-500 focus:bg-white focus:outline-none"
          />
        </section>

        {/* Barra final de ações */}
        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={resetForm}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Limpar formulário
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitQuestion("DRAFT")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingStatus === "DRAFT" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Salvando rascunho...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Salvar como rascunho
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingStatus === "PENDING" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Enviando para revisão...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Enviar para revisão
                </>
              )}
            </button>
          </div>
        </section>
      </form>
    </main>
  );
}
