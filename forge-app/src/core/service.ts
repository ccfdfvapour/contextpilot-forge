import { z } from "zod";
import { analyze } from "./analyze";
import { demoGraph } from "./fixtures";
import type { ActionResult, Analysis } from "./types";
import { collectLive, type Transport } from "../adapters/atlassian";

export const querySchema = z.object({
  mode: z.enum(["demo", "live"]).default("demo"),
  scenario: z.enum(["at-risk", "aligned", "no-context"]).default("at-risk"),
  projectKey: z
    .string()
    .regex(/^[A-Z][A-Z0-9_]{1,19}$/)
    .default("CP"),
  issueKey: z
    .string()
    .regex(/^[A-Z][A-Z0-9_]*-\d+$/)
    .optional(),
});
export type Query = z.input<typeof querySchema>;
export async function getAnalysis(
  input: unknown,
  transport: Transport,
): Promise<Analysis> {
  const query = querySchema.parse(input);
  return analyze(
    query.mode === "demo"
      ? demoGraph(query.scenario)
      : await collectLive(transport, query.projectKey, query.issueKey),
  );
}
export async function executeRecommendation(
  input: unknown,
  transport: Transport,
): Promise<ActionResult> {
  const request = z
    .object({ query: querySchema, actionId: z.string().min(1).max(200) })
    .parse(input);
  // Recompute server-side: client cannot inject arbitrary comment bodies or target issue keys.
  const analysis = await getAnalysis(request.query, transport);
  const action = analysis.recommendations.find(
    (a) => a.id === request.actionId,
  );
  if (!action)
    throw new Error(
      "Recommendation no longer available. Refresh context and try again.",
    );
  if (analysis.graph.mode === "demo")
    return {
      mode: "demo",
      message: `Demo: ${action.title}. No Jira data was changed.`,
      body: action.body,
    };
  const adf = {
    type: "doc",
    version: 1,
    content: action.body
      .split("\n")
      .map((text) => ({
        type: "paragraph",
        content: text ? [{ type: "text", text }] : [],
      })),
  };
  if (action.kind === "link-blocker") {
    await transport.jira("/rest/api/3/issueLink", {
      method: "POST",
      body: JSON.stringify({
        type: { name: "Blocks" },
        inwardIssue: { key: action.blockerKey },
        outwardIssue: { key: action.issueKey },
      }),
    });
  } else {
    await transport.jira(`/rest/api/3/issue/${action.issueKey}/comment`, {
      method: "POST",
      body: JSON.stringify({ body: adf }),
    });
  }
  return {
    mode: "live",
    message:
      action.kind === "link-blocker"
        ? "Blocker linked in Jira."
        : "Evidence posted to Jira.",
    body: action.body,
    url: `/browse/${action.issueKey}`,
  };
}
