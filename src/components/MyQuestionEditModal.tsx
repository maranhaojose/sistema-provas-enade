import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Save, X } from "lucide-react";
import { AuthError } from "../services/auth.service";
import { catalogService, slugifyArea, type AcademicAreaRecord } from "../services/catalog.service";
import { questionService } from "../services/question.service";
import type { AlternativeLetter } from "../types/question";
import {
  DIFFICULTY_LABELS,
  type ProfessorQuestion,
  type QuestionDifficultyApi,
} from "../types/professorQuestion";

const LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];

interface MyQuestionEditModalProps {
  readonly question: ProfessorQuestion | null;
  readonly onClose: () => void;
  readonly onSaved: (updated: ProfessorQuestion) => void;
}

function buildAlternativesMap(
  question: ProfessorQuestion,
): Record<AlternativeLetter, string> {
  const initial: Record<AlternativeLetter, string> = {
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
  };
  for (const alternative of question.alternatives) {
    initial[alternative.letter] = alternative.text;
  }
  return initial;
}

export function MyQuestionEditModal({
  question,
  onClose,
  onSaved,
}: MyQuestionEditModalProps) {
  const [area, setArea] = useState("");
  const [subject, setSubject] = useState("");
  const [difficulty, setDifficulty] = useState<QuestionDifficultyApi>("medium");
  const [contextText, setContextText] = useState("");
  const [supportText, setSupportText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [correctLetter, setCorrectLetter] = useState<AlternativeLetter>("A");
  const [explanation, setExplanation] = useState("");
  const [alternativesMap, setAlternativesMap] = useState<Record<AlternativeLetter, string>>({
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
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

  useEffect(() => {
    if (!question) return;
    setArea(question.area);
    setSubject(question.subject ?? "");
    setDifficulty(question.difficulty);
    setContextText(question.contextText);
    setSupportText(question.supportText ?? "");
    setPrompt(question.prompt);
    setCorrectLetter(question.correctLetter);
    setExplanation(question.explanation);
    setAlternativesMap(buildAlternativesMap(question));
    setError(null);
    setFieldErrors({});
  }, [question]);

  useEffect(() => {
    if (!question) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [question, isSaving, onClose]);

  if (!question) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!question.permissions.canEdit) {
      setError("Esta questão não pode mais ser editada no status editorial atual.");
      return;
    }

    const trimmedArea = area.trim();
    const trimmedContext = contextText.trim();
    const trimmedPrompt = prompt.trim();
    const trimmedExplanation = explanation.trim();

    if (!trimmedArea) {
      setError("Informe a disciplina/área da questão.");
      return;
    }

    if (!trimmedPrompt && !trimmedContext) {
      setError("Informe o enunciado da questão.");
      return;
    }

    const alternatives = LETTERS.map((letter) => ({
      letter,
      text: alternativesMap[letter].trim(),
    }));

    const emptyAlternative = alternatives.find((item) => item.text.length === 0);
    if (emptyAlternative) {
      setError(`Preencha o texto da alternativa ${emptyAlternative.letter}.`);
      return;
    }

    const matchedArea = availableAreas.find(
      (item) => item.name.toLowerCase() === trimmedArea.toLowerCase(),
    );
    const resolvedAreaSlug = matchedArea?.slug ?? slugifyArea(trimmedArea);

    setIsSaving(true);
    try {
      const updated = await questionService.updateDraft(question.id, {
        area: trimmedArea,
        areaSlug: resolvedAreaSlug || question.areaSlug || null,
        subject: subject.trim() || null,
        difficulty,
        contextText: trimmedContext || trimmedPrompt,
        supportText: supportText.trim() || null,
        prompt: trimmedPrompt || trimmedContext,
        correctLetter,
        explanation: trimmedExplanation,
        alternatives,
      });
      onSaved(updated);
    } catch (saveError: unknown) {
      if (saveError instanceof AuthError) {
        setError(saveError.message);
        if (saveError.fieldErrors) {
          setFieldErrors(saveError.fieldErrors);
        }
      } else {
        setError(
          saveError instanceof Error
            ? saveError.message
            : "Não foi possível salvar as alterações da questão.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!isSaving) onClose();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-edit-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 id="question-edit-title" className="text-base font-bold text-slate-900">
              Editar questão em rascunho
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Atualize o enunciado, as alternativas e a resolução comentada antes do envio para
              revisão editorial.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Fechar edição da questão"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p>{error}</p>
                  {Object.keys(fieldErrors).length > 0 && (
                    <ul className="mt-1 list-disc pl-4 font-medium">
                      {Object.entries(fieldErrors).flatMap(([field, messages]) =>
                        messages.map((message, idx) => (
                          <li key={`${field}-${idx}`}>
                            {field}: {message}
                          </li>
                        )),
                      )}
                    </ul>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700">
                Disciplina / Área
                <input
                  type="text"
                  list="study-areas-suggestions"
                  required
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  placeholder="Ex.: Banco de Dados"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
                />
                <datalist id="study-areas-suggestions">
                  {availableAreas.map((studyArea) => (
                    <option key={studyArea.slug} value={studyArea.name} />
                  ))}
                </datalist>
              </label>

              <label className="block text-xs font-bold text-slate-700">
                Assunto / Tópico (opcional)
                <input
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Ex.: Normalização, SQL"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block text-xs font-bold text-slate-700">
                Dificuldade
                <select
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value as QuestionDifficultyApi)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
                >
                  {(Object.keys(DIFFICULTY_LABELS) as QuestionDifficultyApi[]).map((key) => (
                    <option key={key} value={key}>
                      {DIFFICULTY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-700">
              Texto-base / Contextualização
              <textarea
                rows={3}
                value={contextText}
                onChange={(event) => setContextText(event.target.value)}
                placeholder="Contexto ou situação-problema da questão..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Enunciado / Comando da questão
              <textarea
                rows={3}
                required
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Pergunta direta apresentada ao aluno..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Material de apoio (opcional — código, tabela textual, trecho)
              <textarea
                rows={3}
                value={supportText}
                onChange={(event) => setSupportText(event.target.value)}
                placeholder="Opcional: insira um trecho de código ou dado de apoio..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </label>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">Alternativas (A–E)</span>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <span>Gabarito:</span>
                  <select
                    value={correctLetter}
                    onChange={(event) =>
                      setCorrectLetter(event.target.value as AlternativeLetter)
                    }
                    className="h-8 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 focus:border-emerald-500 focus:outline-none"
                  >
                    {LETTERS.map((letter) => (
                      <option key={letter} value={letter}>
                        Alternativa {letter}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-2 space-y-2.5">
                {LETTERS.map((letter) => (
                  <div key={letter} className="flex items-start gap-2.5">
                    <span
                      className={
                        letter === correctLetter
                          ? "mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white"
                          : "mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600"
                      }
                    >
                      {letter}
                    </span>
                    <input
                      type="text"
                      required
                      aria-label={`Texto da alternativa ${letter}`}
                      value={alternativesMap[letter]}
                      onChange={(event) =>
                        setAlternativesMap((previous) => ({
                          ...previous,
                          [letter]: event.target.value,
                        }))
                      }
                      placeholder={`Texto da alternativa ${letter}`}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <label className="block text-xs font-bold text-slate-700">
              Resolução comentada
              <textarea
                rows={3}
                value={explanation}
                onChange={(event) => setExplanation(event.target.value)}
                placeholder="Justificativa do gabarito para feedback pedagógico..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Salvar alterações
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
