import type { FastifyInstance } from "fastify";
import {
  createAttemptHandler,
  finishAttemptHandler,
  getAttemptByIdHandler,
  getMyStudySummaryHandler,
  listMyAttemptsHandler,
  submitAnswerHandler,
} from "../controllers/attempt.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireStudent } from "../middlewares/rbac.middleware.js";

export async function attemptRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get(
    "/attempts/summary",
    { preHandler: [authenticate] },
    getMyStudySummaryHandler,
  );
  fastify.post(
    "/attempts",
    { preHandler: [authenticate, requireStudent] },
    createAttemptHandler,
  );
  fastify.get(
    "/attempts",
    { preHandler: [authenticate, requireStudent] },
    listMyAttemptsHandler,
  );
  fastify.get(
    "/attempts/:id",
    { preHandler: [authenticate, requireStudent] },
    getAttemptByIdHandler,
  );
  fastify.post(
    "/attempts/:id/answers",
    { preHandler: [authenticate, requireStudent] },
    submitAnswerHandler,
  );
  fastify.post(
    "/attempts/:id/finish",
    { preHandler: [authenticate, requireStudent] },
    finishAttemptHandler,
  );
}
