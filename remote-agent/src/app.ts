import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AgentCard } from "@a2a-js/sdk";
import { forgeAuth, type AuthOptions } from "./auth";
import { runPipeline, type LlmOptions } from "./pipeline";
import { a2aHandler, agentCard } from "./a2a";

export interface AppOptions extends AuthOptions {
  llm?: LlmOptions;
  fetcher?: typeof fetch;
  publicBaseUrl?: string;
}
export function createApp(options: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.get("/health", (_req, res) =>
    res.json({
      service: "contextpilot-remote",
      status: "ok",
      version: "1.0.0",
    }),
  );
  const publicBase = new URL(options.publicBaseUrl ?? "http://127.0.0.1:8787");
  if (
    publicBase.protocol !== "https:" &&
    !["127.0.0.1", "localhost"].includes(publicBase.hostname)
  )
    throw new Error("PUBLIC_BASE_URL must use HTTPS outside localhost.");
  app.get("/.well-known/agent-card.json", (_req, res) => {
    const card = AgentCard.toJSON(agentCard) as Record<string, unknown>;
    card.supportedInterfaces = [
      {
        url: `${publicBase.origin}/a2a/json-rpc`,
        protocolBinding: "JSONRPC",
        protocolVersion: "1.0",
      },
    ];
    res.json(card);
  });
  // Authentication precedes JSON parsing and all graph/pipeline operations. There is no bypass flag.
  app.use(forgeAuth(options));
  app.use(express.json({ limit: "1mb" }));
  app.post("/analyze", async (req, res, next) => {
    try {
      res.json(await runPipeline(req.body, options.llm));
    } catch (error) {
      next(error);
    }
  });
  app.post("/a2a/json-rpc", a2aHandler(options.llm, options.fetcher));
  app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ZodError) {
      res
        .status(400)
        .json({
          error: "Invalid context input.",
          issues: error.issues.map((i) => ({
            path: i.path,
            message: i.message,
          })),
        });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: "Malformed JSON." });
      return;
    }
    if (error?.type === "entity.too.large") {
      res.status(413).json({ error: "Context payload exceeds 1 MB." });
      return;
    }
    res.status(500).json({ error: "Assessment failed." });
  };
  app.use(errors);
  return app;
}
