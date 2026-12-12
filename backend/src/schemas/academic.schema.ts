import { z } from "zod";

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

export const createCourseSchema = z.object({
  code: z.string().trim().min(2, "Informe o código do curso.").max(20),
  name: z.string().trim().min(3, "Informe o nome do curso.").max(120),
  description: z.string().trim().max(400).optional(),
});

export const updateCourseSchema = createCourseSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createAreaSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da área/disciplina.").max(120),
  slug: z.string().trim().min(2).max(120).optional(),
  courseId: z.string().uuid().nullable().optional(),
  description: z.string().trim().max(400).optional(),
});

export const updateAreaSchema = createAreaSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const listAreasQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  includeInactive: z.enum(["true", "false"]).optional(),
});
