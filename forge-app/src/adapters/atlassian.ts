import type { ContextGraph, Issue, Spec } from "../core/types";
import { extractRequirements, plainText } from "../core/requirements";

export interface Transport {
  jira(
    path: string,
    init?: { method?: string; body?: string },
  ): Promise<unknown>;
  confluence(
    path: string,
    init?: { method?: string; body?: string },
  ): Promise<unknown>;
  graph?(query: string, variables: Record<string, unknown>): Promise<unknown>;
}
type Json = Record<string, any>; // Boundary data is normalized into domain types below.
export function normalizeIssue(raw: Json, release: boolean): Issue {
  const f = raw.fields ?? {};
  const description = plainText(f.description);
  return {
    key: raw.key,
    id: raw.id,
    title: f.summary ?? raw.key,
    description,
    done: f.status?.statusCategory?.key === "done",
    status: f.status?.name ?? "Unknown",
    team: f.project?.name ?? raw.key.split("-")[0],
    updated: f.updated ?? "",
    url: `/browse/${raw.key}`,
    requirements: extractRequirements(description),
    specIds: [],
    release,
    blocks: (f.issuelinks ?? [])
      .filter(
        (l: Json) =>
          l.outwardIssue && l.type?.outward?.toLowerCase() === "blocks",
      )
      .map((l: Json) => l.outwardIssue.key),
  };
}
const fields =
  "summary,description,status,project,updated,issuelinks,fixVersions";
export async function collectLive(
  transport: Transport,
  projectKey: string,
  issueKey?: string,
  now = new Date(),
): Promise<ContextGraph> {
  const started = Date.now();
  const withinBudget = () => Date.now() - started < 14000;
  const graph: ContextGraph = {
    projectKey,
    releaseName: issueKey
      ? `Issue context · ${issueKey}`
      : `${projectKey} · unresolved release work`,
    collectedAt: now.toISOString(),
    mode: "live",
    issues: [],
    specs: [],
    changes: [],
    warnings: [],
  };
  let cursor: string | undefined;
  const seenCursors = new Set<string>();
  for (let page = 0; page < 5; page++) {
    if (!withinBudget()) {
      graph.warnings.push(
        "Jira collection stopped at the request time budget. Refresh a focused issue for more context.",
      );
      break;
    }
    const jql = issueKey
      ? `key = "${issueKey}"`
      : `project = "${projectKey}" AND (fixVersion in unreleasedVersions() OR resolution = Unresolved) ORDER BY updated DESC`;
    const result = (await transport.jira("/rest/api/3/search/jql", {
      method: "POST",
      body: JSON.stringify({
        jql,
        fields: fields.split(","),
        maxResults: 100,
        ...(cursor ? { nextPageToken: cursor } : {}),
      }),
    })) as Json;
    for (const raw of result.issues ?? [])
      if (!graph.issues.some((i) => i.key === raw.key))
        graph.issues.push(normalizeIssue(raw, true));
    if (result.isLast !== false && !result.nextPageToken) break;
    cursor = result.nextPageToken;
    if (!cursor || seenCursors.has(cursor) || page === 4) {
      graph.warnings.push(
        "Jira search truncated at the 500-ticket safety limit or a repeated cursor.",
      );
      break;
    }
    seenCursors.add(cursor);
  }
  // Expand upstream AND downstream dependency neighborhoods, including other projects.
  for (let index = 0; index < graph.issues.length; index++) {
    if (!withinBudget()) {
      graph.warnings.push(
        "Linked context collection stopped at the request time budget. Some dependencies or decisions may be missing.",
      );
      break;
    }
    if (index >= 100) {
      graph.warnings.push("Dependency traversal truncated at 100 nodes.");
      break;
    }
    const issue = graph.issues[index];
    try {
      const full = (await transport.jira(
        `/rest/api/3/issue/${issue.key}?fields=${fields}`,
      )) as Json;
      const related = (full.fields?.issuelinks ?? []).flatMap((l: Json) =>
        [l.inwardIssue, l.outwardIssue].filter(Boolean),
      );
      for (const target of related) {
        if (!withinBudget()) break;
        if (
          !graph.issues.some((i) => i.key === target.key) &&
          graph.issues.length < 100
        ) {
          try {
            graph.issues.push(
              normalizeIssue(
                (await transport.jira(
                  `/rest/api/3/issue/${target.key}?fields=${fields}`,
                )) as Json,
                false,
              ),
            );
          } catch {
            graph.warnings.push(
              `Linked issue ${target.key} is unavailable; permissions or deletion may hide a blocker.`,
            );
          }
        }
      }
      if (!withinBudget()) {
        graph.warnings.push(
          `Context collection for ${issue.key} stopped at the request time budget.`,
        );
        break;
      }
      const links = (await transport.jira(
        `/rest/api/3/issue/${issue.key}/remotelink`,
      )) as Json[];
      if (links.length > 10)
        graph.warnings.push(
          `Confluence remote links for ${issue.key} truncated at 10 links.`,
        );
      for (const link of links.slice(0, 10)) {
        if (!withinBudget()) break;
        const url = String(link.object?.url ?? "");
        const pageId =
          url.match(/\/pages\/(\d+)/)?.[1] ??
          url.match(/[?&]pageId=(\d+)/)?.[1];
        if (!pageId || !/\/wiki\/|confluence/i.test(url)) continue;
        issue.specIds.push(pageId);
        if (graph.specs.some((s) => s.id === pageId)) continue;
        try {
          const page = (await transport.confluence(
            `/wiki/api/v2/pages/${pageId}?body-format=storage`,
          )) as Json;
          const text = plainText(page.body?.storage?.value);
          const spec: Spec = {
            id: String(page.id),
            title: page.title,
            version: page.version?.number ?? 1,
            updated: page.version?.createdAt ?? "",
            text,
            requirements: extractRequirements(text),
            url: `/wiki${page._links?.webui ?? `/pages/${pageId}`}`,
          };
          graph.specs.push(spec);
        } catch {
          graph.warnings.push(
            `Confluence page ${pageId} is unavailable. Install in Confluence and check user permissions.`,
          );
        }
      }
    } catch {
      graph.warnings.push(`Context collection incomplete for ${issue.key}.`);
    }
  }
  if (!graph.issues.length)
    graph.warnings.push(
      "No visible issues matched the selected project or issue.",
    );
  if (!graph.specs.length)
    graph.warnings.push(
      "No readable linked Confluence specifications found. Add Confluence page remote links to Jira issues.",
    );
  if (transport.graph) {
    try {
      const candidates = graph.issues
        .filter((i) => (issueKey ? i.key === issueKey : i.release))
        .slice(0, 10);
      for (const issue of candidates) {
        if (!withinBudget()) {
          graph.warnings.push(
            "Teamwork Graph collection stopped at the request time budget.",
          );
          break;
        }
        // Curated traversal; select common identity fields without assuming connector-specific CI fields.
        const result = (await transport.graph(
          `query ContextPilotCode($id: ID!) { jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) { edges { node { __typename ... on ExternalPullRequest { id title url status } } } pageInfo { hasNextPage } } }`,
          { id: issue.id },
        )) as Json;
        if (result.errors?.length) throw new Error("Graph query rejected");
        const connection = result.data?.jiraWorkItemLinkedExternalPullRequests;
        for (const { node } of connection?.edges ?? []) {
          const existing = graph.changes.find(
            (change) => change.id === node.id,
          );
          if (existing) {
            if (!existing.issueKeys.includes(issue.key))
              existing.issueKeys.push(issue.key);
          } else
            graph.changes.push({
              id: node.id,
              title: node.title ?? "Linked pull request",
              url: node.url ?? "",
              issueKeys: [issue.key],
              state:
                node.status === "MERGED"
                  ? "merged"
                  : ["OPEN", "DRAFT"].includes(node.status)
                    ? "open"
                    : "unknown",
              checks: "unknown",
            });
        }
        if (connection?.pageInfo?.hasNextPage)
          graph.warnings.push(
            "Teamwork Graph PR evidence truncated at 25 results.",
          );
      }
      if (!issueKey && graph.issues.filter((i) => i.release).length > 10)
        graph.warnings.push(
          "Teamwork Graph enrichment limited to the first 10 release tickets.",
        );
    } catch {
      graph.warnings.push(
        "Teamwork Graph enrichment unavailable; Jira/Confluence context remains usable.",
      );
    }
  }
  if (!graph.changes.length)
    graph.warnings.push(
      "No verified PR/commit checks available. Delivery signals use ticket completion only.",
    );
  return graph;
}
