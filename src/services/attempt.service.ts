import type { AlternativeLetter } from "../types/question";
import { apiRequest } from "./auth.service";

export interface AreaProgressSummary {
  readonly areaSlug: string;
  readonly area: string;
  readonly answeredQuestions: number;
  readonly totalAnswers: number;
  readonly correctAnswers: number;
  readonly accuracyPercent: number;
}

export interface StudentStudySummary {
  readonly totalAnswered: number;
  readonly totalCorrect: number;
  readonly accuracyPercent: number;
  readonly completedExams: number;
  readonly weeklyAnswered: number;
  readonly weeklyGoalTarget: number;
  readonly byArea: readonly AreaProgressSummary[];
}

export interface AttemptRecord {
  readonly id: string;
  readonly title: string;
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface SubmitAnswerResponse {
  readonly data: {
    readonly id: string;
    readonly attemptId: string;
    readonly questionId: string;
    readonly selectedLetter: AlternativeLetter;
    readonly isCorrect: boolean;
    readonly answeredAt: string;
  };
  readonly feedback: {
    readonly isCorrect: boolean;
    readonly correctLetter: AlternativeLetter | null;
    readonly explanation: string;
  };
}

export const EMPTY_STUDY_SUMMARY: StudentStudySummary = {
  totalAnswered: 0,
  totalCorrect: 0,
  accuracyPercent: 0,
  completedExams: 0,
  weeklyAnswered: 0,
  weeklyGoalTarget: 20,
  byArea: [],
};

export const attemptService = {
  async getSummary(): Promise<StudentStudySummary> {
    const response = await apiRequest<{ data: StudentStudySummary }>("/attempts/summary");
    return response.data ?? EMPTY_STUDY_SUMMARY;
  },

  async createAttempt(title: string): Promise<AttemptRecord> {
    const trimmed = title.trim();
    const safeTitle = trimmed.length >= 3 ? trimmed.slice(0, 120) : "Simulado ENADE";
    const response = await apiRequest<{ data: AttemptRecord }>("/attempts", {
      method: "POST",
      body: JSON.stringify({ title: safeTitle }),
    });
    return response.data;
  },

  async submitAnswer(
    attemptId: string,
    questionId: string,
    selectedLetter: AlternativeLetter,
  ): Promise<SubmitAnswerResponse> {
    return apiRequest<SubmitAnswerResponse>(
      `/attempts/${encodeURIComponent(attemptId)}/answers`,
      {
        method: "POST",
        body: JSON.stringify({ questionId, selectedLetter }),
      },
    );
  },

  async finishAttempt(attemptId: string): Promise<void> {
    await apiRequest<unknown>(`/attempts/${encodeURIComponent(attemptId)}/finish`, {
      method: "POST",
    });
  },
};
