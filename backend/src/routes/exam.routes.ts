import type { FastifyInstance } from "fastify";
import {
  addExamQuestionHandler,
  createExamHandler,
  deleteExamHandler,
  deleteExamQuestionHandler,
  getExamByIdHandler,
  getPublishedExamByIdHandler,
  importAnswerKeyHandler,
  listExamsHandler,
  listPublishedExamsHandler,
  previewExamPdfHandler,
  publishExamHandler,
  updateAnswerKeyHandler,
  updateExamQuestionHandler,
  updateExamStatusHandler,
  uploadExamPdfHandler,
  validateExamHandler,
} from "../controllers/exam.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireAdmin } from "../middlewares/rbac.middleware.js";

export async function examRoutes(fastify: FastifyInstance): Promise<void> {
  // Catálogo público de simulados publicados (PB11)
  fastify.get("/exams", listPublishedExamsHandler);
  fastify.get("/exams/:id", getPublishedExamByIdHandler);

  // Gestão administrativa de provas (PB03, PB06–PB11)
  fastify.get(
    "/admin/exams",
    { preHandler: [authenticate, requireAdmin] },
    listExamsHandler,
  );
  fastify.post(
    "/admin/exams",
    { preHandler: [authenticate, requireAdmin] },
    createExamHandler,
  );
  fastify.post(
    "/admin/exams/preview-pdf",
    { preHandler: [authenticate, requireAdmin] },
    previewExamPdfHandler,
  );
  fastify.get(
    "/admin/exams/:id",
    { preHandler: [authenticate, requireAdmin] },
    getExamByIdHandler,
  );
  fastify.delete(
    "/admin/exams/:id",
    { preHandler: [authenticate, requireAdmin] },
    deleteExamHandler,
  );
  fastify.post(
    "/admin/exams/upload",
    { preHandler: [authenticate, requireAdmin] },
    uploadExamPdfHandler,
  );
  fastify.post(
    "/admin/exams/:id/questions",
    { preHandler: [authenticate, requireAdmin] },
    addExamQuestionHandler,
  );
  fastify.put(
    "/admin/exams/:id/questions/:questionId",
    { preHandler: [authenticate, requireAdmin] },
    updateExamQuestionHandler,
  );
  fastify.delete(
    "/admin/exams/:id/questions/:questionId",
    { preHandler: [authenticate, requireAdmin] },
    deleteExamQuestionHandler,
  );
  fastify.patch(
    "/admin/exams/:id/answer-key",
    { preHandler: [authenticate, requireAdmin] },
    updateAnswerKeyHandler,
  );
  fastify.post(
    "/admin/exams/:id/import-answer-key",
    { preHandler: [authenticate, requireAdmin] },
    importAnswerKeyHandler,
  );
  fastify.post(
    "/admin/exams/:id/validate",
    { preHandler: [authenticate, requireAdmin] },
    validateExamHandler,
  );
  fastify.patch(
    "/admin/exams/:id/status",
    { preHandler: [authenticate, requireAdmin] },
    updateExamStatusHandler,
  );
  fastify.post(
    "/admin/exams/:id/publish",
    { preHandler: [authenticate, requireAdmin] },
    publishExamHandler,
  );
}
