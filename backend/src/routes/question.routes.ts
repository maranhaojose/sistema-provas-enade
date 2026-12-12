import type { FastifyInstance } from "fastify";
import {
  createQuestionHandler,
  deleteQuestionHandler,
  getQuestionByIdHandler,
  listMyQuestionsHandler,
  listQuestionsHandler,
  seedInitialQuestionsHandler,
  submitQuestionForReviewHandler,
  updateQuestionHandler,
} from "../controllers/question.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  requireAdmin,
  requireVerifiedProfessor,
} from "../middlewares/rbac.middleware.js";

export async function questionRoutes(fastify: FastifyInstance): Promise<void> {
  // Leitura para consulta no simulado
  fastify.get("/questions", listQuestionsHandler);

  // Listagem das próprias questões do professor verificado (ou todas para admin)
  fastify.get(
    "/questions/mine",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    listMyQuestionsHandler,
  );

  fastify.get("/questions/:id", getQuestionByIdHandler);

  // Criação, edição, submissão e remoção lógica: Professor verificado ou Administração
  fastify.post(
    "/questions",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    createQuestionHandler,
  );
  fastify.put(
    "/questions/:id",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    updateQuestionHandler,
  );
  fastify.post(
    "/questions/:id/submit",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    submitQuestionForReviewHandler,
  );
  fastify.delete(
    "/questions/:id",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    deleteQuestionHandler,
  );

  // Carga inicial / importação em lote: apenas Administração
  fastify.post(
    "/questions/seed",
    { preHandler: [authenticate, requireAdmin] },
    seedInitialQuestionsHandler,
  );
}
