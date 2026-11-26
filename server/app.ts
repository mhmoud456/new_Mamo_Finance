import "dotenv/config";
import express from "express";
import { registerAiRoutes } from "./aiRoutes";

export function createApiApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, status: "healthy" });
  });

  app.get("/healthz", (_req, res) => {
    res.json({ ok: true, status: "healthy" });
  });

  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ limit: "10mb", extended: true }));

  registerAiRoutes(app);
  return app;
}
