import api, { route, assumeTrustedRoute, getAppContext } from "@forge/api";
import type { Transport } from "./adapters/atlassian";

async function read(response: {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}) {
  if (!response.ok)
    throw new Error(
      `Atlassian request failed (${response.status}). Check installation scopes and access.`,
    );
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}
export function forgeTransport(asApp = false): Transport {
  const client = asApp ? api.asApp() : api.asUser();
  return {
    jira: async (path, init) => {
      if (!/^\/rest\/api\/3\//.test(path))
        throw new Error("Unsupported Jira route");
      // Paths are constructed exclusively by the adapter from validated issue keys/IDs.
      return read(
        await client.requestJira(assumeTrustedRoute(path), {
          ...init,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
        }),
      );
    },
    confluence: async (path, init) =>
      read(
        await client.requestConfluence(assumeTrustedRoute(path), {
          ...init,
          headers: { Accept: "application/json" },
        }),
      ),
    graph: async (query, variables) => {
      // Graph reads always use end-user permission filtering, including when REST reads use asApp.
      const cloudId = getAppContext().installation?.contexts.find(
        (c) => c.cloudId,
      )?.cloudId;
      if (!cloudId) throw new Error("Site context is unavailable.");
      return read(
        await api
          .asUser()
          .requestTeamworkGraph(query, {
            ...variables,
            id: `ari:cloud:jira:${cloudId}:issue/${variables.id}`,
          }),
      );
    },
  };
}
/** A concrete app-authenticated health probe for install diagnostics; never used for user writes. */
export async function appHealth() {
  return read(await api.asApp().requestJira(route`/rest/api/3/serverInfo`));
}
