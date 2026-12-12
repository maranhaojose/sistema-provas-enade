import type { AlternativeLetter } from "../types/question";
import type {
  EditExamQuestionFormValues,
  UploadExamPdfFormValues,
} from "../schemas/exam.schema";
import type {
  ExamDetail,
  ExamQuestion,
  ExamStatus,
  ExamSummary,
  ExamValidationIssue,
  ExamValidationReport,
} from "../types/exam";
import { apiRequest } from "./auth.service";

export interface ListExamsFilters {
  readonly status?: ExamStatus;
  readonly year?: number;
  readonly search?: string;
}

/**
 * Executa validação estrutural no cliente para feedback imediato (PB09).
 * A validação definitiva antes da publicação deve ser confirmada pelo backend.
 */
export function validateExamLocally(exam: ExamDetail): ExamValidationReport {
  const issues: ExamValidationIssue[] = [];
  let validQuestions = 0;
  let missingAnswerKeyCount = 0;

  if (exam.questions.length === 0) {
    issues.push({
      field: "questions",
      message: "A prova ainda não possui questões extraídas ou cadastradas.",
      severity: "error",
    });
  }

  for (const question of exam.questions) {
    let questionHasError = false;

    if (!question.contextText.trim() && !question.prompt.trim()) {
      questionHasError = true;
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "prompt",
        message: `Questão ${question.number}: enunciado/comando vazio.`,
        severity: "error",
      });
    }

    const filledAlternatives = question.alternatives.filter(
      (alt) => alt.text.trim().length > 0,
    );
    if (filledAlternatives.length < 5) {
      questionHasError = true;
      issues.push({
        questionId: question.id,
        questionNumber: question.number,
        field: "alternatives",
        message: `Questão ${question.number}: possui ${filledAlternatives.length} de 5 alternativas preenchidas.`,
        severity: "error",
      });
    }

    if (!question.correctLetter) {
      questionHasError = true;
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

    if (!questionHasError) {
      validQuestions += 1;
    }
  }

  const hasBlockingErrors = issues.some((issue) => issue.severity === "error");

  return {
    examId: exam.id,
    isValid: !hasBlockingErrors && exam.questions.length > 0,
    totalQuestions: exam.questions.length,
    validQuestions,
    missingAnswerKeyCount,
    issues,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Camada de integração com a API de Provas (Sprint 3).
 * Endpoints previstos para /admin/exams/*.
 */
export const examService = {
  async listExams(filters: ListExamsFilters = {}): Promise<ExamSummary[]> {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (typeof filters.year === "number") params.set("year", String(filters.year));
    if (filters.search?.trim()) params.set("search", filters.search.trim());

    const query = params.toString();
    const response = await apiRequest<{ data?: ExamSummary[]; exams?: ExamSummary[] }>(
      `/admin/exams${query ? `?${query}` : ""}`,
    );
    return response.data ?? response.exams ?? [];
  },

  async getExamById(examId: string): Promise<ExamDetail> {
    const response = await apiRequest<{ data?: ExamDetail; exam?: ExamDetail }>(
      `/admin/exams/${encodeURIComponent(examId)}`,
    );
    const exam = response.data ?? response.exam;
    if (!exam) {
      throw new Error("Resposta inválida ao carregar os dados da prova.");
    }
    return exam;
  },

  /**
   * PB03 — Envia arquivo PDF e metadados para extração no backend.
   */
  async uploadExamPdf(payload: UploadExamPdfFormValues): Promise<ExamDetail> {
    if (!payload.file) {
      throw new Error("Nenhum arquivo PDF foi selecionado.");
    }

    const formData = new FormData();
    formData.append("file", payload.file);
    formData.append("title", payload.title.trim());
    formData.append("year", String(payload.year));
    formData.append("course", payload.course.trim());
    if (payload.description?.trim()) {
      formData.append("description", payload.description.trim());
    }

    const response = await apiRequest<{ data?: ExamDetail; exam?: ExamDetail }>(
      "/admin/exams/upload",
      {
        method: "POST",
        body: formData,
      },
    );
    const exam = response.data ?? response.exam;
    if (!exam) {
      throw new Error("Resposta inválida após envio do arquivo PDF.");
    }
    return exam;
  },

  /**
   * PB07 — Atualiza conteúdo de uma questão extraída da prova.
   */
  async updateExamQuestion(
    examId: string,
    questionId: string,
    payload: EditExamQuestionFormValues,
  ): Promise<ExamQuestion> {
    const response = await apiRequest<{ data?: ExamQuestion; question?: ExamQuestion }>(
      `/admin/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    const question = response.data ?? response.question;
    if (!question) {
      throw new Error("Resposta inválida ao salvar a questão da prova.");
    }
    return question;
  },

  /**
   * PB08 — Atualiza gabarito em lote das questões da prova.
   */
  async updateAnswerKey(
    examId: string,
    items: readonly { readonly questionId: string; readonly correctLetter: AlternativeLetter }[],
  ): Promise<ExamDetail> {
    const response = await apiRequest<{ data?: ExamDetail; exam?: ExamDetail }>(
      `/admin/exams/${encodeURIComponent(examId)}/answer-key`,
      {
        method: "PATCH",
        body: JSON.stringify({ items }),
      },
    );
    const exam = response.data ?? response.exam;
    if (!exam) {
      throw new Error("Resposta inválida ao atualizar o gabarito.");
    }
    return exam;
  },

  /**
   * PB09 — Solicita validação da prova no backend.
   */
  async validateExam(examId: string): Promise<ExamValidationReport> {
    const response = await apiRequest<{ data?: ExamValidationReport } & Partial<ExamValidationReport>>(
      `/admin/exams/${encodeURIComponent(examId)}/validate`,
      { method: "POST" },
    );
    if (response.data) {
      return response.data;
    }
    if (typeof response.isValid === "boolean") {
      return response as ExamValidationReport;
    }
    throw new Error("Resposta inválida ao validar a prova.");
  },

  /**
   * PB10 — Atualiza o status administrativo da prova.
   */
  async updateExamStatus(
    examId: string,
    status: ExamStatus,
    notes?: string,
  ): Promise<ExamSummary> {
    const response = await apiRequest<{ data?: ExamSummary; exam?: ExamSummary }>(
      `/admin/exams/${encodeURIComponent(examId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status, ...(notes?.trim() ? { notes: notes.trim() } : {}) }),
      },
    );
    const exam = response.data ?? response.exam;
    if (!exam) {
      throw new Error("Resposta inválida ao atualizar o status da prova.");
    }
    return exam;
  },

  /**
   * PB11 — Publica a prova validada como simulado disponível aos alunos.
   */
  async publishExam(examId: string): Promise<ExamSummary> {
    const response = await apiRequest<{ data?: ExamSummary; exam?: ExamSummary }>(
      `/admin/exams/${encodeURIComponent(examId)}/publish`,
      { method: "POST" },
    );
    const exam = response.data ?? response.exam;
    if (!exam) {
      throw new Error("Resposta inválida ao publicar o simulado.");
    }
    return exam;
  },
};
