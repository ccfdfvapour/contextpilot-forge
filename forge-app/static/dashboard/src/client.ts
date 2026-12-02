import { analyze } from "../../../src/core/analyze";
import { demoGraph } from "../../../src/core/fixtures";
import type {
  ActionResult,
  Analysis,
  Mode,
  Scenario,
} from "../../../src/core/types";
export interface Query {
  mode: Mode;
  scenario: Scenario;
  projectKey: string;
  issueKey?: string;
}
export const inForge = () => window.parent !== window;
async function bridgeInvoke<T>(
  name: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@forge/bridge");
  const response = await invoke<T>(name, payload);
  // Bridge 7 can attach invocation metadata around the resolver body.
  if (
    response &&
    typeof response === "object" &&
    "body" in response &&
    "metadata" in response
  )
    return response.body as T;
  return response as T;
}
export async function initialContext(): Promise<{
  projectKey?: string;
  issueKey?: string;
}> {
  if (!inForge()) return {};
  const { view } = await import("@forge/bridge");
  const context = await view.getContext();
  return {
    projectKey: context.extension.project?.key,
    issueKey: context.extension.issue?.key,
  };
}
export async function loadAnalysis(query: Query): Promise<Analysis> {
  if (inForge()) return bridgeInvoke<Analysis>("analyze", { ...query });
  if (query.mode === "live")
    throw new Error(
      "Live mode runs inside Jira. Deploy and install ContextPilot to connect your project.",
    );
  return analyze(demoGraph(query.scenario));
}
export async function performAction(
  query: Query,
  actionId: string,
): Promise<ActionResult> {
  if (inForge()) return bridgeInvoke<ActionResult>("act", { query, actionId });
  const action = analyze(demoGraph(query.scenario)).recommendations.find(
    (a) => a.id === actionId,
  );
  if (!action)
    throw new Error("Refresh the assessment to retrieve this recommendation.");
  return {
    mode: "demo",
    message: `Demo: ${action.title}. No Jira data was changed.`,
    body: action.body,
  };
}
export async function remoteAssessment(query: Query) {
  if (!inForge())
    throw new Error(
      "The authenticated remote pipeline runs inside Jira. Use npm run dev:remote for local API tests.",
    );
  return bridgeInvoke<{
    summary: string;
    reasoning: string;
    stages: { name: string; detail: string }[];
  }>("remotePipeline", { ...query });
}
export async function openEvidence(url: string) {
  if (!/^https:\/\//.test(url) && !/^\/(?!\/)/.test(url)) return;
  if (inForge()) {
    const { router } = await import("@forge/bridge");
    await router.open(url);
  } else window.open(url, "_blank", "noopener,noreferrer");
}
