export interface ValidatableAlternative {
  readonly letter: string;
  readonly text: string;
}

export interface ValidatableQuestion {
  readonly id: string;
  readonly number: number;
  readonly contextText: string;
  readonly prompt: string;
  readonly correctLetter: string | null;
  readonly explanation: string;
  readonly alternatives: readonly ValidatableAlternative[];
}

export interface ExamValidationIssue {
  readonly questionId?: string;
  readonly questionNumber?: number;
  readonly field: string;
  readonly message: string;
  readonly severity: "error" | "warning";
}

export interface ExamValidationReport {
  readonly examId: string;
  readonly isValid: boolean;
  readonly totalQuestions: number;
  readonly validQuestions: number;
  readonly missingAnswerKeyCount: number;
  readonly issues: readonly ExamValidationIssue[];
  readonly checkedAt: string;
}

const VALID_LETTERS = new Set(["A", "B", "C", "D", "E"]);

export function buildExamValidationReport(
  examId: string,
  questions: readonly ValidatableQuestion[],
): ExamValidationReport {
  const issues: ExamValidationIssue[] = [];
  let validQuestions = 0;
  let missingAnswerKeyCount = 0;

  if (questions.length === 0) {
    issues.push({
      field: "questions",
      message: "A prova ainda não possui questões extraídas ou cadastradas.",
      severity: "error",
    });
  }

  for (const question of questions) {
    let hasBlockingError = false;

    if (!question.contextText.trim() && !question.prompt.trim()) {
      hasBlockingError = true;
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "prompt",
        message: `Questão ${question.number}: enunciado/comando vazio.`,
        severity: "error",
      });
    }

    const filledAlternatives = question.alternatives.filter(
      (alt) => VALID_LETTERS.has(alt.letter.toUpperCase()) && alt.text.trim().length > 0,
    );
    if (filledAlternatives.length < 5) {
      hasBlockingError = true;
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "alternatives",
        message: `Questão ${question.number}: possui ${filledAlternatives.length} de 5 alternativas preenchidas.`,
        severity: "error",
      });
    }

    const normalizedLetter = question.correctLetter?.trim().toUpperCase() ?? "";
    if (!VALID_LETTERS.has(normalizedLetter)) {
      hasBlockingError = true;
      missingAnswerKeyCount += 1;
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "correctLetter",
        message: `Questão ${question.number}: gabarito ainda não definido.`,
        severity: "error",
      });
    }

    if (!question.explanation.trim()) {
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "explanation",
        message: `Questão ${question.number}: resolução comentada não preenchida (recomendado).`,
        severity: "warning",
      });
    }

    if (!hasBlockingError) {
      validQuestions += 1;
    }
  }

  const hasBlockingErrors = issues.some((issue) => issue.severity === "error");

  return {
    examId,
    isValid: !hasBlockingErrors && questions.length > 0,
    totalQuestions: questions.length,
    validQuestions,
    missingAnswerKeyCount,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
