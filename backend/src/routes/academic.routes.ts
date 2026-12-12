import type { FastifyInstance } from "fastify";
import {
  createAreaHandler,
  createCourseHandler,
  getAcademicOverviewHandler,
  listAreasHandler,
  listCoursesHandler,
  updateAreaHandler,
  updateCourseHandler,
} from "../controllers/academic.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  requireAdmin,
  requireVerifiedProfessor,
} from "../middlewares/rbac.middleware.js";

export async function academicRoutes(fastify: FastifyInstance): Promise<void> {
  // Catálogo acadêmico público
  fastify.get("/academic/courses", listCoursesHandler);
  fastify.get("/academic/areas", listAreasHandler);

  // Gestão de cursos e disciplinas (Coordenação / Administração)
  fastify.post(
    "/admin/academic/courses",
    { preHandler: [authenticate, requireAdmin] },
    createCourseHandler,
  );
  fastify.put(
    "/admin/academic/courses/:id",
    { preHandler: [authenticate, requireAdmin] },
    updateCourseHandler,
  );
  fastify.post(
    "/admin/academic/areas",
    { preHandler: [authenticate, requireAdmin] },
    createAreaHandler,
  );
  fastify.put(
    "/admin/academic/areas/:id",
    { preHandler: [authenticate, requireAdmin] },
    updateAreaHandler,
  );

  // Visão acadêmica consolidada (Coordenação, Administração e Professores verificados)
  fastify.get(
    "/admin/academic/overview",
    { preHandler: [authenticate, requireVerifiedProfessor] },
    getAcademicOverviewHandler,
  );
}
