import type { FastifyInstance } from "fastify";
import {
  createQuestionReportHandler,
  listModerationQuestionsHandler,
  listReportsHandler,
  moderateQuestionHandler,
  resolveReportHandler,
} from "../controllers/moderation.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireAdmin } from "../middlewares/rbac.middleware.js";

export async function moderationRoutes(fastify: FastifyInstance): Promise<void> {
  // Qualquer usuário autenticado pode sinalizar um problema em uma questão
  fastify.post(
    "/questions/:id/report",
    { preHandler: [authenticate] },
    createQuestionReportHandler,
  );

  // Fila de moderação de questões e denúncias (Coordenação / Administração)
  fastify.get(
    "/admin/moderation/questions",
    { preHandler: [authenticate, requireAdmin] },
    listModerationQuestionsHandler,
  );
  fastify.patch(
    "/admin/moderation/questions/:id",
    { preHandler: [authenticate, requireAdmin] },
    moderateQuestionHandler,
  );

  fastify.get(
    "/admin/moderation/reports",
    { preHandler: [authenticate, requireAdmin] },
    listReportsHandler,
  );
  fastify.patch(
    "/admin/moderation/reports/:id",
    { preHandler: [authenticate, requireAdmin] },
    resolveReportHandler,
  );
}
