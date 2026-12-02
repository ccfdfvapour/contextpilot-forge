import type { Transport } from "../../forge-app/src/adapters/atlassian";

/** Only Atlassian's verified FIT supplies the API host; request JSON never supplies a URL/token. */
export function remoteTransport(
  apiBaseUrl: string | undefined,
  token: string | undefined,
  fetcher: typeof fetch = fetch,
): Transport {
  if (!apiBaseUrl || !token)
    throw new Error(
      "Live assignment requires a Forge app user token and API base URL.",
    );
  const base = new URL(apiBaseUrl);
  const cloudId = base.pathname.match(
    /^\/ex\/(?:jira|confluence)\/([a-f0-9-]+)\/?$/i,
  )?.[1];
  if (
    base.origin !== "https://api.atlassian.com" ||
    !cloudId ||
    base.search ||
    base.hash
  )
    throw new Error("Unexpected Atlassian API base URL.");
  async function request(
    product: string,
    path: string,
    init?: { method?: string; body?: string },
  ) {
    if (
      !/^\/(?:rest\/api\/3\/|wiki\/api\/v2\/)/.test(path) ||
      path.includes("..") ||
      path.includes("://")
    )
      throw new Error("Invalid Atlassian resource path.");
    const response = await fetcher(
      `https://api.atlassian.com/ex/${product}/${cloudId}${path}`,
      {
        ...init,
        redirect: "error",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok)
      throw new Error(`Atlassian API returned ${response.status}.`);
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  }
  return {
    jira: (path, init) => request("jira", path, init),
    confluence: (path, init) => request("confluence", path, init),
  };
}
