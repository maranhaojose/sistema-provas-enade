import fastify, { FastifyError, FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import { appRoutes } from "./routes/index.js";
import { healthCheckHandler } from "./controllers/health.controller.js";

export function buildApp(): FastifyInstance {
  const app = fastify({
    logger: {
      level: process.env.NODE_ENV === "production" ? "info" : "debug",
    },
  });

  const configuredOrigins = (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const allowedOrigins = new Set<string>([
    "https://sistema-provas-enade-ydfg.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    ...configuredOrigins,
  ]);

  // Enable Cross-Origin Resource Sharing for frontend integration
  app.register(cors, {
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        origin.endsWith(".vercel.app")
      ) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin not allowed by CORS"), false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  });

  // Enable multipart/form-data for PDF exam uploads (up to 25 MB)
  app.register(fastifyMultipart, {
    limits: {
      fileSize: 25 * 1024 * 1024,
      files: 1,
    },
  });

  // JWT authentication used by the protected API routes
  app.register(fastifyJwt, {
    secret: process.env.JWT_SECRET || "dev-secret-simula-enade",
    sign: {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    },
  });

  // Root health endpoint for quick Docker/Kubernetes probes
  app.get("/health", healthCheckHandler);

  // Grouped API routes
  app.register(appRoutes, { prefix: "/api" });

  // Global error handler adhering to fail-fast and specific errors
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    app.log.error(error);
    const statusCode = typeof error.statusCode === "number" ? error.statusCode : 500;
    reply.status(statusCode).send({
      error: error.name || "InternalServerError",
      message: error.message || "An unexpected error occurred",
      statusCode,
    });
  });

  return app;
}
