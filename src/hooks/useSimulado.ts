import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attemptService } from "../services/attempt.service";
import type { AnswerMap, Question, QuestionStatus } from "../types/question";

export interface SimuladoStats {
  readonly total: number;
  readonly answered: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly progressPercent: number;
  readonly accuracyPercent: number;
  readonly isFinished: boolean;
}

export interface UseSimuladoOptions {
  readonly userId?: string | null;
  readonly attemptTitle?: string;
  readonly persistForStudent?: boolean;
  readonly onProgressPersisted?: () => void;
}

export interface UseSimuladoResult {
  readonly currentIndex: number;
  readonly currentQuestion: Question | undefined;
  readonly answers: AnswerMap;
  readonly stats: SimuladoStats;
  readonly currentSelection: number | null;
  readonly isCurrentConfirmed: boolean;
  readonly currentStatus: QuestionStatus;
  readonly selectAlternative: (alternativeIndex: number) => void;
  readonly confirmAnswer: () => void;
  readonly goToQuestion: (index: number) => void;
  readonly goToNext: () => void;
  readonly goToPrevious: () => void;
  readonly getStatus: (questionIndex: number) => QuestionStatus;
  readonly isAnswered: (questionId: string) => boolean;
  readonly restart: () => void;
}

export function useSimulado(
  questions: readonly Question[],
  options: UseSimuladoOptions = {},
): UseSimuladoResult {
  const {
    userId = null,
    attemptTitle = "Simulado ENADE",
    persistForStudent = false,
    onProgressPersisted,
  } = options;

  const [currentIndex, setCurrentIndex] = useState(0);
  // Guarda seleções e confirmações da sessão indexadas pelo id da questão.
  const [answers, setAnswers] = useState<AnswerMap>({});
  const attemptIdRef = useRef<string | null>(null);
  const attemptPromiseRef = useRef<Promise<string> | null>(null);
  const finishedAttemptRef = useRef<boolean>(false);

  // Limpa respostas da sessão ao trocar de conta ou sair.
  useEffect(() => {
    setAnswers({});
    setCurrentIndex(0);
    attemptIdRef.current = null;
    attemptPromiseRef.current = null;
    finishedAttemptRef.current = false;
  }, [userId]);

  // Ao trocar de caderno (ano ou disciplina), reinicia o ponteiro de tentativa ativa.
  useEffect(() => {
    setCurrentIndex(0);
    attemptIdRef.current = null;
    attemptPromiseRef.current = null;
    finishedAttemptRef.current = false;
  }, [questions, attemptTitle]);

  const safeIndex =
    questions.length > 0 ? Math.min(currentIndex, questions.length - 1) : 0;
  const currentQuestion = questions[safeIndex];

  const currentSelection = useMemo(() => {
    if (!currentQuestion) return null;
    const answer = answers[currentQuestion.id];
    return answer ? answer.selectedIndex : null;
  }, [answers, currentQuestion]);

  const isCurrentConfirmed = useMemo(() => {
    if (!currentQuestion) return false;
    return Boolean(answers[currentQuestion.id]?.confirmed);
  }, [answers, currentQuestion]);

  const stats = useMemo<SimuladoStats>(() => {
    const confirmedQuestions = questions.filter((q) => answers[q.id]?.confirmed);
    const correct = confirmedQuestions.reduce((total, question) => {
      const answer = answers[question.id];
      if (!answer) return total;
      return total + (answer.selectedIndex === question.correctIndex ? 1 : 0);
    }, 0);

    const total = questions.length;
    const answered = confirmedQuestions.length;

    return {
      total,
      answered,
      correct,
      incorrect: answered - correct,
      progressPercent: total > 0 ? Math.round((answered / total) * 100) : 0,
      accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
      isFinished: total > 0 && answered === total,
    };
  }, [answers, questions]);

  const ensureAttemptId = useCallback(async (): Promise<string> => {
    if (attemptIdRef.current) {
      return attemptIdRef.current;
    }
    if (!attemptPromiseRef.current) {
      attemptPromiseRef.current = attemptService
        .createAttempt(attemptTitle)
        .then((attempt) => {
          attemptIdRef.current = attempt.id;
          return attempt.id;
        })
        .catch((error) => {
          attemptPromiseRef.current = null;
          throw error;
        });
    }
    return attemptPromiseRef.current;
  }, [attemptTitle]);

  const selectAlternative = useCallback(
    (alternativeIndex: number) => {
      if (!currentQuestion) return;
      setAnswers((previous) => {
        const existing = previous[currentQuestion.id];
        // Questões confirmadas ficam bloqueadas para edição.
        if (existing?.confirmed) return previous;
        return {
          ...previous,
          [currentQuestion.id]: {
            questionId: currentQuestion.id,
            selectedIndex: alternativeIndex,
            confirmed: false,
          },
        };
      });
    },
    [currentQuestion],
  );

  const confirmAnswer = useCallback(() => {
    if (!currentQuestion) return;

    const existing = answers[currentQuestion.id];
    if (!existing || existing.confirmed) return;

    const selectedAlternative = currentQuestion.alternatives[existing.selectedIndex];
    const confirmedCountAfter =
      questions.filter((q) => answers[q.id]?.confirmed).length + 1;
    const willFinishExam =
      questions.length > 0 && confirmedCountAfter >= questions.length;

    setAnswers((previous) => {
      const current = previous[currentQuestion.id];
      if (!current || current.confirmed) return previous;
      return {
        ...previous,
        [currentQuestion.id]: { ...current, confirmed: true },
      };
    });

    if (persistForStudent && selectedAlternative) {
      void (async () => {
        try {
          const attemptId = await ensureAttemptId();
          await attemptService.submitAnswer(
            attemptId,
            currentQuestion.id,
            selectedAlternative.letter,
          );
          if (willFinishExam && !finishedAttemptRef.current) {
            finishedAttemptRef.current = true;
            await attemptService.finishAttempt(attemptId);
          }
          onProgressPersisted?.();
        } catch (error) {
          console.error("Não foi possível salvar a resposta no servidor:", error);
        }
      })();
    }
  }, [
    answers,
    currentQuestion,
    ensureAttemptId,
    onProgressPersisted,
    persistForStudent,
    questions,
  ]);

  const goToQuestion = useCallback(
    (index: number) => {
      if (index < 0 || index >= questions.length) return;
      setCurrentIndex(index);
    },
    [questions.length],
  );

  const goToNext = useCallback(() => {
    setCurrentIndex((index) => Math.min(index + 1, Math.max(0, questions.length - 1)));
  }, [questions.length]);

  const goToPrevious = useCallback(() => {
    setCurrentIndex((index) => Math.max(index - 1, 0));
  }, []);

  const isAnswered = useCallback(
    (questionId: string) => Boolean(answers[questionId]?.confirmed),
    [answers],
  );

  const getStatus = useCallback(
    (questionIndex: number): QuestionStatus => {
      const question = questions[questionIndex];
      if (!question) return "unanswered";
      const answer = answers[question.id];
      if (answer?.confirmed) {
        return answer.selectedIndex === question.correctIndex ? "correct" : "incorrect";
      }
      return questionIndex === safeIndex ? "current" : "unanswered";
    },
    [answers, safeIndex, questions],
  );

  const currentStatus = getStatus(safeIndex);

  const restart = useCallback(() => {
    setAnswers((previous) => {
      const next = { ...previous };
      for (const q of questions) {
        delete next[q.id];
      }
      return next;
    });
    setCurrentIndex(0);
    attemptIdRef.current = null;
    attemptPromiseRef.current = null;
    finishedAttemptRef.current = false;
  }, [questions]);

  return {
    currentIndex: safeIndex,
    currentQuestion,
    answers,
    stats,
    currentSelection,
    isCurrentConfirmed,
    currentStatus,
    selectAlternative,
    confirmAnswer,
    goToQuestion,
    goToNext,
    goToPrevious,
    getStatus,
    isAnswered,
    restart,
  };
}
