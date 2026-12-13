import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Loader2, Pencil, X } from "lucide-react";
import {
  editExamQuestionSchema,
  type EditExamQuestionFormValues,
} from "../../../schemas/exam.schema";
import type { ExamQuestion } from "../../../types/exam";
import type { AlternativeLetter } from "../../../types/question";
import {
  catalogService,
  type AcademicAreaRecord,
} from "../../../services/catalog.service";

const LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];

interface ExamQuestionEditModalProps {
  readonly question: ExamQuestion | null;
  readonly onClose: () => void;
  readonly onSave: (
    questionId: string,
    values: EditExamQuestionFormValues,
  ) => Promise<void>;
}

function buildDefaultAlternatives(question: ExamQuestion) {
  return LETTERS.map((letter) => ({
    letter,
    text:
      question.alternatives.find((item) => item.letter === letter)?.text ?? "",
  }));
}

export function ExamQuestionEditModal({
  question,
  onClose,
  onSave,
}: ExamQuestionEditModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [availableAreas, setAvailableAreas] = useState<readonly AcademicAreaRecord[]>([]);

  useEffect(() => {
    if (!question) return;
    let active = true;
    void catalogService
      .fetchAcademicAreas()
      .then((areas) => {
        if (active) setAvailableAreas(areas);
      })
      .catch(() => {
        // Sugestões opcionais; o campo permite entrada livre.
      });
    return () => {
      active = false;
    };
  }, [question]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EditExamQuestionFormValues>({
    resolver: zodResolver(editExamQuestionSchema),
    defaultValues: {
      number: 1,
      area: "",
      difficulty: "medium",
      contextText: "",
      supportText: "",
      prompt: "",
      correctLetter: null,
      explanation: "",
      alternatives: LETTERS.map((letter) => ({ letter, text: "" })),
    },
  });

  const selectedCorrectLetter = watch("correctLetter");

  useEffect(() => {
    if (!question) return;
    setSubmitError(null);
    reset({
      number: question.number,
      area: question.area,
      difficulty: question.difficulty,
      contextText: question.contextText,
      supportText: question.supportText ?? "",
      prompt: question.prompt,
      correctLetter: question.correctLetter,
      explanation: question.explanation,
      alternatives: buildDefaultAlternatives(question),
    });
  }, [question, reset]);

  useEffect(() => {
    if (!question) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [question, isSubmitting, onClose]);

  if (!question) return null;

  const handleFormSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await onSave(question.id, values);
      onClose();
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar as alterações da questão.",
      );
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-exam-question-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="edit-exam-question-title"
                className="text-base font-extrabold tracking-tight text-slate-900"
              >
                Revisar e Editar Questão {question.number}
              </h2>
              <p className="text-xs text-slate-500">
                PB07 · Ajuste enunciado, alternativas, disciplina e explicação após extração.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar edição de questão"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label
                htmlFor="q-number"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Número *
              </label>
              <input
                id="q-number"
                type="number"
                {...register("number", { valueAsNumber: true })}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold tabular-nums text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              {errors.number && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {errors.number.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="q-area"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Disciplina / Área *
              </label>
              <input
                id="q-area"
                type="text"
                list="exam-question-areas"
                {...register("area")}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <datalist id="exam-question-areas">
                {availableAreas.map((area) => (
                  <option key={area.id} value={area.name} />
                ))}
              </datalist>
              {errors.area && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {errors.area.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="q-difficulty"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Dificuldade *
              </label>
              <select
                id="q-difficulty"
                {...register("difficulty")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="easy">Fácil</option>
                <option value="medium">Média</option>
                <option value="hard">Difícil</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="q-context"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Enunciado / Contexto *
            </label>
            <textarea
              id="q-context"
              rows={3}
              {...register("contextText")}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {errors.contextText && (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                {errors.contextText.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="q-support"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Texto de apoio / Código (opcional)
            </label>
            <textarea
              id="q-support"
              rows={2}
              {...register("supportText")}
              className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="q-prompt"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Comando da questão *
            </label>
            <textarea
              id="q-prompt"
              rows={2}
              {...register("prompt")}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {errors.prompt && (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                {errors.prompt.message}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Alternativas (A–E) e Gabarito
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Clique na letra para marcar como gabarito
              </span>
            </div>

            {LETTERS.map((letter, index) => {
              const isCorrect = selectedCorrectLetter === letter;
              const altError = errors.alternatives?.[index]?.text?.message;

              return (
                <div key={letter} className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setValue("correctLetter", isCorrect ? null : letter, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                      aria-pressed={isCorrect}
                      title={`Marcar ${letter} como gabarito`}
                      className={
                        isCorrect
                          ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-xs font-extrabold text-white shadow-sm"
                          : "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                      }
                    >
                      {letter}
                    </button>
                    <input
                      type="text"
                      placeholder={`Texto da alternativa ${letter}`}
                      {...register(`alternatives.${index}.text`)}
                      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                  {altError && (
                    <p className="pl-11 text-xs font-semibold text-rose-600">
                      {altError}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="q-explanation"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Resolução comentada (opcional)
            </label>
            <textarea
              id="q-explanation"
              rows={2}
              {...register("explanation")}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Salvando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Salvar revisão
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
