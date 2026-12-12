import { FastifyInstance } from "fastify";
import { academicRoutes } from "./academic.routes.js";
import { adminRoutes } from "./admin.routes.js";
import { attemptRoutes } from "./attempt.routes.js";
import { authRoutes } from "./auth.routes.js";
import { examRoutes } from "./exam.routes.js";
import { healthRoutes } from "./health.routes.js";
import { moderationRoutes } from "./moderation.routes.js";
import { profileRoutes } from "./profile.routes.js";
import { questionRoutes } from "./question.routes.js";

export async function appRoutes(fastify: FastifyInstance) {
  await fastify.register(healthRoutes);
  await fastify.register(authRoutes);
  await fastify.register(profileRoutes);
  await fastify.register(adminRoutes);
  await fastify.register(academicRoutes);
  await fastify.register(moderationRoutes);
  await fastify.register(examRoutes);
  await fastify.register(questionRoutes);
  await fastify.register(attemptRoutes);
}
