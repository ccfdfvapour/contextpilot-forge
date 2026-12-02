export type Mode = "demo" | "live";
export type Scenario = "at-risk" | "aligned" | "no-context";
export type Requirement = { key: string; value: string; excerpt: string };
export interface Issue {
  key: string;
  id: string;
  title: string;
  description: string;
  status: string;
  done: boolean;
  team: string;
  updated: string;
  url: string;
  requirements: Requirement[];
  specIds: string[];
  blocks: string[];
  release: boolean;
}
export interface Spec {
  id: string;
  title: string;
  version: number;
  updated: string;
  url: string;
  requirements: Requirement[];
  text: string;
}
export interface CodeChange {
  id: string;
  title: string;
  url: string;
  issueKeys: string[];
  state: "merged" | "open" | "unknown";
  checks: "passing" | "failing" | "unknown";
  commit?: string;
}
export interface ContextGraph {
  projectKey: string;
  releaseName: string;
  collectedAt: string;
  mode: Mode;
  issues: Issue[];
  specs: Spec[];
  changes: CodeChange[];
  warnings: string[];
}
export interface Citation {
  label: string;
  url: string;
  excerpt: string;
}
export interface Drift {
  id: string;
  issueKey: string;
  specId: string;
  requirement: string;
  severity: "critical" | "warning";
  title: string;
  explanation: string;
  evidence: Citation[];
}
export interface DependencyRisk {
  id: string;
  blocker: string;
  impacted: string[];
  path: string[];
  crossTeam: boolean;
  cycle: boolean;
  title: string;
  evidence: Citation[];
}
export type ActionKind = "comment" | "link-blocker" | "checklist";
export interface Recommendation {
  id: string;
  kind: ActionKind;
  issueKey: string;
  blockerKey?: string;
  title: string;
  body: string;
  evidence: Citation[];
}
export interface ScorePart {
  key: string;
  label: string;
  weight: number;
  value: number;
  reason: string;
}
export interface Analysis {
  graph: ContextGraph;
  drifts: Drift[];
  risks: DependencyRisk[];
  score: number;
  verdict: "Ready" | "Needs attention" | "At risk" | "Insufficient context";
  breakdown: ScorePart[];
  recommendations: Recommendation[];
  checklist: string[];
}
export interface ActionResult {
  mode: Mode;
  message: string;
  url?: string;
  body: string;
}
