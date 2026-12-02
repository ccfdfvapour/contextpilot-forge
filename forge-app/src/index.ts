import Resolver from "@forge/resolver";
import { invokeRemote } from "@forge/api";
import { analyze } from "./core/analyze";
import { demoGraph } from "./core/fixtures";
import {
  executeRecommendation,
  getAnalysis,
  querySchema,
} from "./core/service";
import { forgeTransport } from "./forge-transport";

const resolver = new Resolver();
resolver.define("analyze", async ({ payload }) =>
  getAnalysis(payload ?? {}, forgeTransport()),
);
resolver.define("act", async ({ payload }) =>
  executeRecommendation(payload, forgeTransport()),
);
resolver.define("remotePipeline", async ({ payload }) => {
  const result = await getAnalysis(payload ?? {}, forgeTransport());
  const response = await invokeRemote("contextpilot-remote", {
    path: "/analyze",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ graph: result.graph }),
  });
  if (!response.ok)
    throw new Error(`Remote pipeline unavailable (${response.status}).`);
  return response.json();
});
export const handler = resolver.getDefinitions();

export async function rovoAnalyze(payload: Record<string, unknown>) {
  return getAnalysis(
    querySchema.parse({ ...payload, mode: payload.mode ?? "demo" }),
    forgeTransport(),
  );
}
export async function rovoAct(payload: Record<string, unknown>) {
  return executeRecommendation(
    {
      query: { ...payload, mode: payload.mode ?? "demo" },
      actionId: payload.actionId,
    },
    forgeTransport(),
  );
}
/** Public, read-only demo endpoint. Webtriggers do not authenticate callers. Never accepts live input. */
export async function webtrigger() {
  return {
    statusCode: 200,
    headers: {
      "Content-Type": ["application/json"],
      "Cache-Control": ["no-store"],
    },
    body: JSON.stringify(analyze(demoGraph())),
  };
}
