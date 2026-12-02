import { createApp } from "./app";
const appId = process.env.FORGE_APP_ID;
if (!appId)
  throw new Error("Set FORGE_APP_ID in remote-agent/.env. See .env.example.");
const port = Number(process.env.PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("PORT must be a valid TCP port.");
const host = process.env.HOST ?? "127.0.0.1";
const app = createApp({
  appId,
  publicBaseUrl: process.env.PUBLIC_BASE_URL,
  llm: {
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: process.env.OPENAI_BASE_URL,
    model: process.env.OPENAI_MODEL,
  },
});
const server = app.listen(port, host, () =>
  console.log(
    `ContextPilot remote listening on ${host}:${port}; Forge JWT authentication required.`,
  ),
);
const shutdown = () => server.close(() => process.exit(0));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
