import type {
  Analysis,
  Citation,
  ContextGraph,
  DependencyRisk,
  Drift,
  Recommendation,
  Spec,
} from "./types";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
export function analyze(graph: ContextGraph): Analysis {
  const latest = new Map<string, Spec>();
  for (const spec of graph.specs)
    if (!latest.has(spec.id) || latest.get(spec.id)!.version < spec.version)
      latest.set(spec.id, spec);
  const drifts: Drift[] = [];
  for (const issue of graph.issues.filter((i) => i.release)) {
    for (const specId of issue.specIds) {
      const spec = latest.get(specId);
      if (!spec) continue;
      for (const expected of spec.requirements) {
        const actual = issue.requirements.find((r) => r.key === expected.key);
        if (
          !actual ||
          actual.value.trim().toLowerCase() ===
            expected.value.trim().toLowerCase()
        )
          continue;
        drifts.push({
          id: `drift:${issue.key}:${specId}:${expected.key}`,
          issueKey: issue.key,
          specId,
          requirement: expected.key,
          severity: /residency|retention|authentication/.test(expected.key)
            ? "critical"
            : "warning",
          title: `${expected.key.replace(/-/g, " ")} has changed`,
          explanation: `${issue.key} specifies “${actual.value}”; ${spec.title} v${spec.version} requires “${expected.value}”.`,
          evidence: [
            {
              label: `${issue.key} · ticket`,
              url: issue.url,
              excerpt: actual.excerpt,
            },
            {
              label: `${spec.title} · v${spec.version}`,
              url: spec.url,
              excerpt: expected.excerpt,
            },
          ],
        });
      }
    }
  }
  const issues = new Map(graph.issues.map((i) => [i.key, i]));
  const risks: DependencyRisk[] = [];
  for (const blocker of graph.issues.filter(
    (i) => !i.done && i.blocks.length,
  )) {
    const queue = [{ key: blocker.key, path: [blocker.key] }];
    const seen = new Set<string>();
    const impacted = new Set<string>();
    let cycle = false;
    let longest: string[] = [];
    while (queue.length) {
      const current = queue.shift()!;
      if (seen.has(current.key)) continue;
      seen.add(current.key);
      for (const nextKey of issues.get(current.key)?.blocks ?? []) {
        if (current.path.includes(nextKey)) {
          cycle = true;
          continue;
        }
        const next = issues.get(nextKey);
        if (!next || next.done) continue;
        const path = [...current.path, nextKey];
        if (next.release) {
          impacted.add(nextKey);
          if (path.length > longest.length) longest = path;
        }
        queue.push({ key: nextKey, path });
      }
    }
    if (impacted.size || cycle) {
      const crossTeam = [...impacted].some(
        (key) => issues.get(key)!.team !== blocker.team,
      );
      risks.push({
        id: `risk:${blocker.key}`,
        blocker: blocker.key,
        impacted: [...impacted].sort(),
        path: longest.length ? longest : [blocker.key],
        crossTeam,
        cycle,
        title: cycle
          ? `Dependency cycle involving ${blocker.key}`
          : `${blocker.key} puts ${impacted.size} release item${impacted.size === 1 ? "" : "s"} at risk`,
        evidence: [...new Set([blocker.key, ...longest])].map((key) => {
          const i = issues.get(key)!;
          return {
            label: key,
            url: i.url,
            excerpt: `${i.title} · ${i.team} · ${i.status}`,
          };
        }),
      });
    }
  }
  const release = graph.issues.filter((i) => i.release);
  const drifty = new Set(drifts.map((d) => d.issueKey));
  const impacted = new Set(risks.flatMap((r) => r.impacted));
  const covered = release.filter((i) =>
    i.specIds.some(
      (id) => latest.has(id) && latest.get(id)!.requirements.length > 0,
    ),
  ).length;
  const code = graph.changes.filter((c) =>
    c.issueKeys.some((k) => release.some((i) => i.key === k)),
  );
  const cleanCode = code.filter(
    (c) => c.state === "merged" && c.checks === "passing",
  ).length;
  const breakdown = [
    {
      key: "alignment",
      label: "Spec alignment",
      weight: 35,
      value:
        release.length && covered
          ? clamp(100 * (1 - drifty.size / release.length))
          : 0,
      reason: `${drifty.size} of ${release.length} release tickets contradict a linked decision`,
    },
    {
      key: "dependencies",
      label: "Dependency health",
      weight: 30,
      value: release.length
        ? clamp(100 * (1 - impacted.size / release.length))
        : 0,
      reason: `${impacted.size} release tickets have unresolved upstream work`,
    },
    {
      key: "delivery",
      label: "Delivery signals",
      weight: 20,
      value: release.length
        ? clamp(
            (50 * release.filter((i) => i.done).length) / release.length +
              (code.length ? (50 * cleanCode) / code.length : 0),
          )
        : 0,
      reason: `${release.filter((i) => i.done).length}/${release.length} done; ${cleanCode}/${code.length} linked PRs merged with passing checks`,
    },
    {
      key: "evidence",
      label: "Evidence coverage",
      weight: 15,
      value: release.length
        ? clamp(
            (100 * covered) /
              release.length /
              (1 + graph.warnings.length * 0.25),
          )
        : 0,
      reason: `${covered}/${release.length} tickets linked to readable requirement clauses; ${graph.warnings.length} collection warnings`,
    },
  ];
  const score = clamp(
    breakdown.reduce((sum, part) => sum + (part.weight * part.value) / 100, 0),
  );
  const checklist = [
    ...drifts.map((d) => `Align ${d.issueKey}: ${d.explanation}`),
    ...risks.map(
      (r) =>
        `Resolve ${r.blocker}; confirm ${r.impacted.join(", ") || "cycle"} with the owning team.`,
    ),
    ...code
      .filter((c) => c.state !== "merged" || c.checks !== "passing")
      .map((c) => `Verify code: ${c.title} (${c.state}, checks ${c.checks}).`),
    ...(covered < release.length
      ? ["Link readable specifications to every release ticket."]
      : []),
    ...graph.warnings.map((w) => `Review context gap: ${w}`),
    "Obtain release owner sign-off after all evidence is refreshed.",
  ];
  const recommendations: Recommendation[] = drifts.map((d) => ({
    id: `comment:${d.id}`,
    kind: "comment",
    issueKey: d.issueKey,
    title: `Flag drift on ${d.issueKey}`,
    body: `ContextPilot found a requirement conflict. ${d.explanation}\n${d.evidence.map((e) => `${e.label}: ${e.url}\n${e.excerpt}`).join("\n")}\nPlease reconcile the ticket with the latest decision before release.`,
    evidence: d.evidence,
  }));
  for (const risk of risks) {
    // Only propose missing transitive links. Existing direct blocker links are already represented.
    const target = risk.impacted.find(
      (key) =>
        !issues.get(risk.blocker)!.blocks.includes(key) && key !== risk.blocker,
    );
    if (target)
      recommendations.push({
        id: `link:${risk.blocker}:${target}`,
        kind: "link-blocker",
        issueKey: target,
        blockerKey: risk.blocker,
        title: `Link ${risk.blocker} → ${target}`,
        body: `Expose the hidden dependency: ${risk.path.join(" → ")}.`,
        evidence: risk.evidence,
      });
  }
  if (release[0])
    recommendations.push({
      id: `checklist:${release[0].key}`,
      kind: "checklist",
      issueKey: release[0].key,
      title: "Generate release checklist",
      body: `ContextPilot release checklist · ${graph.releaseName}\nRelease Confidence Score: ${score}/100 (heuristic, not a probability)\n${checklist.map((item) => `[ ] ${item}`).join("\n")}`,
      evidence: [] as Citation[],
    });
  return {
    graph,
    drifts,
    risks,
    score,
    verdict:
      !release.length || !covered
        ? "Insufficient context"
        : score >= 85
          ? "Ready"
          : score >= 65
            ? "Needs attention"
            : "At risk",
    breakdown,
    recommendations,
    checklist,
  };
}
