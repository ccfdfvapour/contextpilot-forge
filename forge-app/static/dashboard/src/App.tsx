import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Command,
  Database,
  ExternalLink,
  FileCheck2,
  FileText,
  GitBranch,
  GitPullRequest,
  Layers3,
  Link2,
  LoaderCircle,
  MousePointerClick,
  Network,
  Orbit,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  SquareCheckBig,
  TriangleAlert,
  Workflow,
  X,
} from "lucide-react";
import type {
  ActionResult,
  Analysis,
  Citation,
  Issue,
  Recommendation,
} from "../../../src/core/types";
import {
  initialContext,
  loadAnalysis,
  openEvidence,
  performAction,
  remoteAssessment,
  type Query,
} from "./client";

type Tab = "Overview" | "Drift alerts" | "Dependencies" | "Release checklist";
const tabs: Tab[] = [
  "Overview",
  "Drift alerts",
  "Dependencies",
  "Release checklist",
];
const tabCopy: Record<Tab, { title: string; lede: string }> = {
  Overview: {
    title: "See the whole picture.",
    lede: "Turn scattered decisions into a release you can stand behind.",
  },
  "Drift alerts": {
    title: "Drift alerts",
    lede: "Where the ticket and the latest decision no longer agree — with both sources side by side.",
  },
  Dependencies: {
    title: "Dependencies",
    lede: "Multi-hop blocker chains, traced across team and project boundaries.",
  },
  "Release checklist": {
    title: "Release checklist",
    lede: "An evidence-specific plan you can review here and capture in Jira.",
  },
};

type Tone = "good" | "warn" | "risk";
const toneOf = (value: number): Tone =>
  value >= 85 ? "good" : value >= 65 ? "warn" : "risk";
const toneColor: Record<Tone, string> = {
  good: "#12a67c",
  warn: "#e08a0b",
  risk: "#e2553a",
};
const segmentColors = ["#6d5df6", "#2f8cf0", "#0ea5b7", "#18a874", "#c26cf0"];

function ActionPreview({
  result,
  onClose,
}: {
  result: ActionResult;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    panel?.querySelector<HTMLButtonElement>("button")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        event.preventDefault();
        panel?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [onClose]);
  const demo = result.mode === "demo";
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-result-title"
        className="drawer action-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="drawer-close"
          aria-label="Close action result"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <div className="drawer-hero">
          <span className={`drawer-kind ${demo ? "kind-demo" : "kind-live"}`}>
            {demo ? <Sparkles size={20} /> : <CheckCircle2 size={20} />}
          </span>
          <div>
            <span className="drawer-eyebrow">
              {demo ? "SIMULATED ACTION" : "JIRA ACTION COMPLETED"}
            </span>
            <h2 id="action-result-title">
              {demo ? "Your prepared action." : "Evidence captured in Jira."}
            </h2>
          </div>
        </div>
        <p className="drawer-lede">{result.message}</p>
        <div className="action-steps" aria-hidden="true">
          <span className="done">
            <Check size={12} /> Recomputed
          </span>
          <i />
          <span className="done">
            <Check size={12} /> Evidence cited
          </span>
          <i />
          <span className={demo ? "pending" : "done"}>
            {demo ? <CircleDot size={12} /> : <Check size={12} />}
            {demo ? "Preview only" : "Written as you"}
          </span>
        </div>
        <div className="comment-preview">
          <div className="comment-head">
            <span className="comment-avatar">
              <Orbit size={15} />
            </span>
            <div>
              <strong>ContextPilot</strong>
              <small>{demo ? "Jira comment preview" : "Jira comment"}</small>
            </div>
          </div>
          <pre className="action-body">{result.body}</pre>
        </div>
        <p className="drawer-foot">
          <ShieldCheck size={14} />
          {demo
            ? "Demo actions never call Jira and never change the score."
            : "Written with your Jira permissions. Findings stay open until resolved at the source."}
        </p>
      </section>
    </div>
  );
}

function Evidence({ items }: { items: Citation[] }) {
  return (
    <div className="evidence-list">
      {items.map((e, index) => (
        <button
          key={`${e.label}-${index}`}
          onClick={() => void openEvidence(e.url)}
          className="evidence"
        >
          <span>
            <BookOpen size={13} />
            {e.label}
            <ExternalLink size={11} />
          </span>
          <q>{e.excerpt}</q>
        </button>
      ))}
    </div>
  );
}

function DriftCompare({ items }: { items: Citation[] }) {
  if (items.length !== 2) return <Evidence items={items} />;
  const [ticket, decision] = items;
  return (
    <div className="drift-compare">
      <button
        className="compare-side ticket"
        onClick={() => void openEvidence(ticket.url)}
      >
        <span className="compare-label">
          <SquareCheckBig size={13} /> Jira ticket says
        </span>
        <q>{ticket.excerpt}</q>
        <span className="compare-source">
          {ticket.label} <ExternalLink size={11} />
        </span>
      </button>
      <span className="compare-vs" aria-hidden="true">
        ≠
      </span>
      <button
        className="compare-side decision"
        onClick={() => void openEvidence(decision.url)}
      >
        <span className="compare-label">
          <FileText size={13} /> Latest decision says
        </span>
        <q>{decision.excerpt}</q>
        <span className="compare-source">
          {decision.label} <ExternalLink size={11} />
        </span>
      </button>
    </div>
  );
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}
function arcPath(r: number, from: number, to: number) {
  const a = polar(100, 100, r, from);
  const b = polar(100, 100, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}
const GAUGE_START = -125;
const GAUGE_SWEEP = 250;
const angleFor = (v: number) => GAUGE_START + (GAUGE_SWEEP * v) / 100;

function Gauge({ score }: { score: number }) {
  const tone = toneOf(score);
  const color = toneColor[tone];
  const end = angleFor(Math.max(score, 0.5));
  const knob = polar(100, 100, 80, end);
  const ticks = Array.from({ length: 26 }, (_, i) => i * 4);
  return (
    <div className={`gauge tone-${tone}`}>
      <svg viewBox="0 0 200 178" aria-hidden="true">
        <defs>
          <linearGradient id="gauge-zone" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#e2553a" />
            <stop offset="0.55" stopColor="#e08a0b" />
            <stop offset="1" stopColor="#12a67c" />
          </linearGradient>
          <filter id="gauge-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
        </defs>
        <path
          d={arcPath(92, GAUGE_START, GAUGE_START + GAUGE_SWEEP)}
          fill="none"
          stroke="url(#gauge-zone)"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        {ticks.map((t) => {
          const a = polar(100, 100, 66, angleFor(t));
          const b = polar(100, 100, t % 20 === 0 ? 60 : 63, angleFor(t));
          return (
            <line
              key={t}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={t <= score ? "tick on" : "tick"}
            />
          );
        })}
        <path
          d={arcPath(80, GAUGE_START, GAUGE_START + GAUGE_SWEEP)}
          fill="none"
          className="gauge-track"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {[65, 85].map((t) => {
          const a = polar(100, 100, 73, angleFor(t));
          const b = polar(100, 100, 87, angleFor(t));
          return (
            <line
              key={t}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="threshold"
            />
          );
        })}
        <path
          d={arcPath(80, GAUGE_START, end)}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          filter="url(#gauge-glow)"
          opacity="0.35"
        />
        <path
          d={arcPath(80, GAUGE_START, end)}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          className="gauge-value"
          pathLength={100}
        />
        <circle
          cx={knob.x}
          cy={knob.y}
          r="7.5"
          fill="#fff"
          stroke={color}
          strokeWidth="3.5"
        />
      </svg>
      <div className="gauge-readout">
        <strong>{score}</strong>
        <span>out of 100</span>
      </div>
    </div>
  );
}

function Score({ data }: { data: Analysis }) {
  const tone = toneOf(data.score);
  const contributions = data.breakdown.map((p, i) => ({
    ...p,
    points: (p.value * p.weight) / 100,
    color: segmentColors[i % segmentColors.length],
  }));
  const earned = contributions.reduce((sum, p) => sum + p.points, 0);
  const unrealized = Math.max(0, 100 - earned);
  return (
    <section className={`card score-card tone-${tone}`}>
      <div className="score-glow" aria-hidden="true" />
      <div className="eyebrow">
        <span>
          <ShieldCheck size={14} /> RELEASE CONFIDENCE SCORE
        </span>
        <span className="eyebrow-meta">Weighted · explainable</span>
      </div>
      <div className="score-body">
        <Gauge score={data.score} />
        <div className="score-copy">
          <span
            className={`badge ${
              data.verdict === "Insufficient context"
                ? "neutral"
                : data.score >= 85
                  ? "green"
                  : "orange"
            }`}
          >
            <CircleDot size={12} />
            {data.verdict}
          </span>
          <h3>
            {data.verdict === "Ready"
              ? "Clearer skies ahead."
              : data.verdict === "Insufficient context"
                ? "More context needed."
                : "A few things to reconcile."}
          </h3>
          <p>
            {data.drifts.length} spec conflicts and {data.risks.length}{" "}
            dependency risks need a closer look.
          </p>
          <div className="composition">
            <div className="composition-head">
              <span>Score composition</span>
              <span>{`${unrealized.toFixed(1)} pts unrealized`}</span>
            </div>
            <div className="composition-bar">
              {contributions.map((p) => (
                <span
                  key={p.key}
                  title={`${p.label}: ${p.value}/100 × ${p.weight}% = ${p.points.toFixed(1)} pts`}
                  style={{ width: `${p.points}%`, background: p.color }}
                />
              ))}
              <span className="unrealized" style={{ width: `${unrealized}%` }} />
            </div>
            <ul className="composition-legend">
              {contributions.map((p) => (
                <li key={p.key}>
                  <i style={{ background: p.color }} />
                  {p.label}
                  <b>{`+${p.points.toFixed(1)}`}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="score-foot">
        <span className="zones" aria-hidden="true">
          <i className="z-risk" />
          {"At risk <65"}
          <i className="z-warn" />
          {"Attention 65–84"}
          <i className="z-good" />
          {"Ready ≥85"}
        </span>
        <span>
          <span className="dot" />
          Evidence-based heuristic · owner sign-off required
        </span>
      </div>
    </section>
  );
}

type MapNode = {
  id: string;
  x: number;
  y: number;
  w: number;
  row: number;
  label: string;
  sub: string;
  kind: "spec" | "issue" | "drift" | "code";
  state: "done" | "blocked" | "active" | "todo" | "neutral" | "failing";
};
type MapEdge = {
  from: string;
  to: string;
  type: "spec" | "block" | "code";
  risky: boolean;
};
type GraphFilter = "all" | "drift" | "blockers";
const NODE_H = 50;
const MAP_W = 880;
const LANE_X = 114;

function issueState(i: Issue): MapNode["state"] {
  if (i.done) return "done";
  const s = i.status.toLowerCase();
  if (s.includes("block")) return "blocked";
  if (s.includes("progress") || s.includes("review")) return "active";
  return "todo";
}
function fit(text: string, width: number, charWidth = 6.4) {
  const max = Math.max(7, Math.floor((width - 54) / charWidth));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function ContextMap({
  data,
  selected,
  onSelect,
}: {
  data: Analysis;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState<string>();
  const [filter, setFilter] = useState<GraphFilter>("all");
  const { nodes, edges, lanes, mapH } = useMemo(() => {
    const area = MAP_W - LANE_X - 18;
    const specs = data.graph.specs.slice(0, 3);
    const issues = data.graph.issues.slice(0, 7);
    const changes = data.graph.changes.slice(0, 3);
    const twoRows = issues.length > 4;
    const specY = 30;
    const issueRow1Y = 128;
    const issueRow2Y = 204;
    const codeY = twoRows ? 308 : 234;
    const computedH = codeY + NODE_H + 34;
    const computedLanes = [
      {
        y: specY - 14,
        h: NODE_H + 28,
        title: "DECISIONS",
        sub: "Confluence",
        empty: specs.length === 0 ? "No linked Confluence decisions" : "",
      },
      {
        y: issueRow1Y - 14,
        h: twoRows ? issueRow2Y - issueRow1Y + NODE_H + 28 : NODE_H + 28,
        title: "WORK ITEMS",
        sub: "Jira",
        empty: issues.length === 0 ? "No Jira work items loaded" : "",
      },
      {
        y: codeY - 14,
        h: NODE_H + 28,
        title: "DELIVERY",
        sub: "Pull requests",
        empty: changes.length === 0 ? "No linked pull requests" : "",
      },
    ];

    const out: MapNode[] = [];
    const specSlot = area / Math.max(specs.length, 1);
    const specW = Math.min(226, specSlot - 18);
    specs.forEach((s, i) =>
      out.push({
        id: s.id,
        x: LANE_X + specSlot * i + (specSlot - specW) / 2,
        y: specY,
        w: specW,
        row: 0,
        label: s.title,
        sub: `Version ${s.version} · latest`,
        kind: "spec",
        state: "neutral",
      }),
    );

    const row1Count = twoRows ? 4 : Math.max(issues.length, 1);
    const row2Count = Math.max(issues.length - 4, 1);
    const issueW = Math.min(168, area / row1Count - 16);
    issues.forEach((t, i) => {
      const isSecond = twoRows && i >= 4;
      const idx = isSecond ? i - 4 : i;
      const count = isSecond ? row2Count : row1Count;
      const slot = area / count;
      const x = isSecond
        ? LANE_X + (area - (count * issueW + (count - 1) * 28)) / 2 + idx * (issueW + 28)
        : LANE_X + slot * idx + (slot - issueW) / 2;
      out.push({
        id: t.key,
        x,
        y: isSecond ? issueRow2Y : issueRow1Y,
        w: issueW,
        row: isSecond ? 2 : 1,
        label: t.key,
        sub: `${t.team} · ${t.status}`,
        kind: data.drifts.some((d) => d.issueKey === t.key) ? "drift" : "issue",
        state: issueState(t),
      });
    });

    const codeSlot = area / Math.max(changes.length, 1);
    const codeW = Math.min(204, codeSlot - 22);
    changes.forEach((c, i) => {
      out.push({
        id: c.id,
        x: LANE_X + codeSlot * i + (codeSlot - codeW) / 2,
        y: codeY,
        w: codeW,
        row: 3,
        label: c.id.replace("pr-", "PR #"),
        sub: `${c.state} · checks ${c.checks}`,
        kind: "code",
        state:
          c.checks === "failing"
            ? "failing"
            : c.state === "merged"
              ? "done"
              : "active",
      });
    });

    const list: MapEdge[] = [];
    for (const issue of data.graph.issues) {
      for (const specId of issue.specIds)
        list.push({ from: specId, to: issue.key, type: "spec", risky: false });
      for (const target of issue.blocks)
        list.push({
          from: issue.key,
          to: target,
          type: "block",
          risky: !issue.done,
        });
    }
    for (const c of data.graph.changes)
      for (const key of c.issueKeys)
        list.push({
          from: key,
          to: c.id,
          type: "code",
          risky: c.checks === "failing",
        });
    return { nodes: out, edges: list, lanes: computedLanes, mapH: computedH };
  }, [data]);
  const total =
    data.graph.issues.length +
    data.graph.specs.length +
    data.graph.changes.length;
  const focus = hovered ?? selected;
  const hasFilter = filter !== "all";
  const linked = new Set<string>();
  if (focus) {
    linked.add(focus);
    for (const e of edges) {
      if (e.from === focus) linked.add(e.to);
      if (e.to === focus) linked.add(e.from);
    }
  } else if (filter === "drift") {
    for (const d of data.drifts) {
      linked.add(d.issueKey);
      linked.add(d.specId);
    }
    for (const e of edges) {
      if (e.type === "code" && linked.has(e.from)) linked.add(e.to);
    }
  } else if (filter === "blockers") {
    for (const e of edges) {
      if (e.type === "block" && e.risky) {
        linked.add(e.from);
        linked.add(e.to);
      }
    }
  }
  const activeDimMode = Boolean(focus || hasFilter);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const focusNode = focus ? byId.get(focus) : undefined;
  return (
    <section className="card graph-card">
      <div className="card-heading">
        <div>
          <span className="card-kicker">
            <Workflow size={13} /> TEAMWORK GRAPH
          </span>
          <h2>The context behind the confidence</h2>
          <p>Decisions, delivery, and the dependencies in between.</p>
        </div>
        <div className="graph-tools">
          <div className="graph-filters" role="group" aria-label="Highlight graph layer">
            {(
              [
                ["all", "All"],
                ["drift", "Drift"],
                ["blockers", "Blockers"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={filter === id ? "filter-pill active" : "filter-pill"}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="subtle-chip">
            <Network size={13} />
            {nodes.length < total ? `${nodes.length} of ` : ""}
            {total} nodes · {edges.length} links
          </span>
        </div>
      </div>
      <div className="graph-viewport">
        <svg
          viewBox={`0 0 ${MAP_W} ${mapH}`}
          className={`context-map${activeDimMode ? " has-focus" : ""}`}
          role="group"
          aria-label="Interactive context graph. Select a node to inspect its evidence."
        >
          <defs>
            <pattern
              id="map-dots"
              width="16"
              height="16"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="0.9" fill="#dfe3ee" />
            </pattern>
            <marker
              id="arrow-risk"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="#e2553a" />
            </marker>
            <marker
              id="arrow-calm"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="#a9b1c6" />
            </marker>
          </defs>
          <rect width={MAP_W} height={mapH} fill="url(#map-dots)" />
          {lanes.map((lane, i) => (
            <g key={lane.title} className="lane">
              <rect
                x="8"
                y={lane.y}
                width={MAP_W - 16}
                height={lane.h}
                rx="14"
                className={`lane-band lane-${i}`}
              />
              <text x="24" y={lane.y + 34} className="lane-title">
                {lane.title}
              </text>
              <text x="24" y={lane.y + 49} className="lane-sub">
                {lane.sub}
              </text>
              {lane.empty && (
                <text
                  x={(LANE_X + MAP_W - 18) / 2}
                  y={lane.y + lane.h / 2 + 4}
                  textAnchor="middle"
                  className="lane-empty"
                >
                  {lane.empty}
                </text>
              )}
            </g>
          ))}
          {edges.map((edge, i) => {
            const a = byId.get(edge.from);
            const b = byId.get(edge.to);
            if (!a || !b) return null;
            const active = focus
              ? edge.from === focus || edge.to === focus
              : hasFilter
                ? linked.has(edge.from) &&
                  linked.has(edge.to) &&
                  (filter === "blockers" ? edge.type === "block" : true)
                : false;
            const cls = `edge edge-${edge.type}${edge.risky ? " risky" : ""}${
              active ? " active" : ""
            }`;
            let d: string;
            if (edge.type === "block") {
              if (a.row === b.row) {
                const adjacent = Math.abs(a.x - b.x) < a.w + 48;
                if (adjacent) {
                  const leftToRight = a.x < b.x;
                  const ax = leftToRight ? a.x + a.w : a.x;
                  const bx = leftToRight ? b.x - 3 : b.x + b.w + 3;
                  const ay = a.y + NODE_H / 2;
                  d = `M${ax} ${ay} L${bx} ${ay}`;
                } else {
                  const ax = a.x + a.w / 2;
                  const bx = b.x + b.w / 2;
                  const y = a.y + NODE_H;
                  const dip = 22;
                  d = `M${ax} ${y} C${ax} ${y + dip}, ${bx} ${y + dip}, ${bx} ${y + 3}`;
                }
              } else {
                const ax = a.x + a.w / 2;
                const ay = a.y + NODE_H;
                const bx = b.x + b.w / 2;
                const by = b.y - 3;
                const mid = (ay + by) / 2;
                d = `M${ax} ${ay} C${ax} ${mid}, ${bx} ${mid}, ${bx} ${by}`;
              }
            } else {
              const ax = a.x + a.w / 2;
              const ay = a.y + NODE_H;
              const bx = b.x + b.w / 2;
              const by = b.y;
              const mid = (ay + by) / 2;
              d = `M${ax} ${ay} C${ax} ${mid}, ${bx} ${mid}, ${bx} ${by}`;
            }
            return (
              <path
                key={i}
                d={d}
                className={cls}
                markerEnd={
                  edge.type === "block"
                    ? `url(#${edge.risky ? "arrow-risk" : "arrow-calm"})`
                    : undefined
                }
              />
            );
          })}
          {nodes.map((n) => {
            const dim = activeDimMode && !linked.has(n.id);
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${n.label}`}
                onClick={() => onSelect(n.id)}
                onMouseEnter={() => setHovered(n.id)}
                onMouseLeave={() => setHovered(undefined)}
                onFocus={() => setHovered(n.id)}
                onBlur={() => setHovered(undefined)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(n.id);
                  }
                }}
                className={`map-node ${n.kind} state-${n.state}${
                  dim ? " dim" : ""
                }${selected === n.id ? " selected" : ""}`}
                transform={`translate(${n.x.toFixed(1)}, ${n.y})`}
              >
                <title>{`${n.label} — ${n.sub}`}</title>
                {n.kind === "drift" && (
                  <rect
                    className="drift-halo"
                    x="-4"
                    y="-4"
                    width={n.w + 8}
                    height={NODE_H + 8}
                    rx="14"
                  />
                )}
                <rect
                  className="node-card"
                  width={n.w}
                  height={NODE_H}
                  rx="11"
                />
                <rect
                  className="node-icon-bg"
                  x="10"
                  y="11"
                  width="28"
                  height="28"
                  rx="8"
                />
                <g className="node-glyph" transform="translate(17 18)">
                  {n.kind === "spec" ? (
                    <path d="M2 0h8l4 4v10H2z M10 0v4h4 M5 8h6 M5 11h4" />
                  ) : n.kind === "code" ? (
                    <path d="M4 2v10 M4 12a2 2 0 1 0 0 .1 M4 2a2 2 0 1 0 0 .1 M12 4a2 2 0 1 0 0 .1 M12 6c0 4-8 2-8 6" />
                  ) : (
                    <path d="M1 1h12v12H1z M4 7l2.2 2.2L10.5 4.8" />
                  )}
                </g>
                <text x="46" y="22" className="node-label">
                  {fit(n.label, n.w, 6.8)}
                </text>
                <text x="46" y="37" className="node-sub">
                  {fit(n.sub, n.w, 5.4)}
                </text>
                {n.kind !== "spec" && (
                  <circle
                    className="node-state"
                    cx={n.w - 11}
                    cy="12"
                    r="3.8"
                  />
                )}
                {n.kind === "drift" && (
                  <g transform={`translate(${n.w - 2}, -2)`}>
                    <circle r="8.5" className="drift-pin" />
                    <text y="3.6" textAnchor="middle" className="drift-pin-text">
                      !
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        <div className={`graph-hint${focusNode || hasFilter ? " live" : ""}`} aria-hidden="true">
          {focusNode ? (
            <>
              <span className={`hint-dot ${focusNode.kind}`} />
              <strong>{focusNode.label}</strong>
              <span>{linked.size - 1} connected</span>
              <span className="hint-cta">Click to inspect evidence</span>
            </>
          ) : hasFilter ? (
            <>
              <span className={`hint-dot ${filter === "drift" ? "drift" : "issue"}`} />
              <strong>
                {filter === "drift"
                  ? "Highlighting spec-drift path"
                  : "Highlighting open blocker chain"}
              </strong>
              <span>{linked.size} nodes in focus</span>
              <span className="hint-cta">Click any node for details</span>
            </>
          ) : (
            <>
              <MousePointerClick size={13} />
              Hover to trace connections · click a node to open its evidence
            </>
          )}
        </div>
      </div>
      <div className="graph-legend">
        <span>
          <i className="legend-dot purple" />
          Confluence decision
        </span>
        <span>
          <i className="legend-dot blue" />
          Jira work item
        </span>
        <span>
          <i className="legend-dot mint" />
          Code signal
        </span>
        <span>
          <i className="legend-dot coral" />
          Spec drift
        </span>
        <span>
          <i className="legend-line" />
          Open dependency
        </span>
      </div>
    </section>
  );
}

export default function App() {
  const [query, setQuery] = useState<Query>({
    mode: "demo",
    scenario: "at-risk",
    projectKey: "CP",
  });
  const [projectInput, setProjectInput] = useState("CP");
  const [data, setData] = useState<Analysis>();
  const [tab, setTab] = useState<Tab>("Overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<string>();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [actionResult, setActionResult] = useState<ActionResult>();
  const [remote, setRemote] = useState<{
    summary: string;
    reasoning: string;
    stages: { name: string; detail: string }[];
  }>();
  const requestId = useRef(0);
  useEffect(() => {
    let active = true;
    initialContext()
      .then((c) => {
        if (active && c.projectKey) {
          setProjectInput(c.projectKey);
          setQuery((q) => ({ ...q, ...c, projectKey: c.projectKey! }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function refresh() {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    setNotice("");
    setSelected(undefined);
    setActionResult(undefined);
    setRemote(undefined);
    setData(undefined);
    setChecked(new Set());
    setCompleted(new Set());
    try {
      const result = await loadAnalysis(query);
      if (id === requestId.current) setData(result);
    } catch (e) {
      if (id === requestId.current)
        setError(
          e instanceof Error ? e.message : "Unable to load context. Try again.",
        );
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    return () => {
      requestId.current++;
    };
  }, [query]);
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(undefined);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);
  async function act(action: Recommendation) {
    setBusy(action.id);
    setError("");
    try {
      const result = await performAction(query, action.id);
      setNotice(result.message);
      setActionResult(result);
      setCompleted((old) => new Set([...old, action.id]));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy("");
    }
  }
  async function runRemote() {
    setBusy("remote");
    setError("");
    try {
      setRemote(await remoteAssessment(query));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Remote unavailable.");
    } finally {
      setBusy("");
    }
  }
  const selectedIssue = data?.graph.issues.find((i) => i.key === selected);
  const selectedSpec = data?.graph.specs.find((s) => s.id === selected);
  const selectedCode = data?.graph.changes.find((c) => c.id === selected);
  const actions = data?.recommendations ?? [];
  const issueByKey = new Map((data?.graph.issues ?? []).map((i) => [i.key, i]));
  const criticalCount =
    data?.drifts.filter((d) => d.severity === "critical").length ?? 0;
  const checklistProgress = data?.checklist.length
    ? Math.round((checked.size / data.checklist.length) * 100)
    : 0;
  const copy = tabCopy[tab];
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          aria-label="ContextPilot home"
          onClick={(e) => {
            e.preventDefault();
            setTab("Overview");
          }}
        >
          <span className="brand-icon">
            <Orbit size={22} />
          </span>
          <span>
            ContextPilot<small>RELEASE INTELLIGENCE</small>
          </span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace">
          <span className="workspace-avatar">
            {query.mode === "demo" ? "O" : query.projectKey[0]}
          </span>
          <div>
            {query.mode === "demo"
              ? "Orbit workspace"
              : `${query.projectKey} workspace`}
            <small>
              {query.mode === "demo"
                ? "Engineering & product"
                : "Jira connected context"}
            </small>
          </div>
          <ChevronDown size={14} />
        </div>
        <div className="workspace-label section-label">INTELLIGENCE</div>
        <nav aria-label="Main navigation">
          {tabs.map((t, i) => {
            const Icon = [Layers3, Activity, GitBranch, FileCheck2][i];
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={tab === t ? "nav-item active" : "nav-item"}
                aria-current={tab === t ? "page" : undefined}
              >
                <Icon size={17} />
                {t}
                {t === "Drift alerts" && !!data?.drifts.length && (
                  <span className="nav-count">{data.drifts.length}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="source-stack">
            <span className="source-title">CONNECTED SOURCES</span>
            <span>
              <i className="src jira" />
              Jira work items
            </span>
            <span>
              <i className="src conf" />
              Confluence decisions
            </span>
            <span>
              <i className="src code" />
              Teamwork Graph PRs
            </span>
          </div>
          <div className="agent-status">
            <span className="agent-avatar">
              <Bot size={17} />
            </span>
            <div>
              ContextPilot agent
              <small>
                <span className="dot pulse" />
                Ready to investigate
              </small>
            </div>
          </div>
          <span className="forge-label">
            <Command size={11} />
            POWERED BY ATLASSIAN FORGE
          </span>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            {query.mode === "demo"
              ? "Orbit workspace"
              : `${query.projectKey} workspace`}{" "}
            <span>/</span> Release intelligence
            <span>/</span> <b>{tab}</b>
          </div>
          <div className="topbar-right">
            <span
              className={`status-indicator ${query.mode === "demo" ? "demo" : "live"}`}
            >
              <span className="dot pulse" />
              {query.mode === "demo" ? "Demo workspace" : "Live workspace"}
            </span>
            <span className="profile">
              {query.mode === "demo" ? "JD" : "CP"}
            </span>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <div className="page-eyebrow">
                <span className="tiny-line" />
                YOUR RELEASE, IN CONTEXT
              </div>
              <h1>{tab === "Overview" ? copy.title : tab}</h1>
              <p>{copy.lede}</p>
            </div>
            <button
              className="button primary"
              onClick={() => void refresh()}
              disabled={loading || !!busy}
            >
              <RefreshCw size={15} className={loading ? "spin" : ""} />
              Refresh context
            </button>
          </div>
          <div className="release-toolbar">
            <div className="release-title">
              <span className="release-icon">
                <Orbit size={18} />
              </span>
              <div>
                <strong>{data?.graph.releaseName ?? "Release assessment"}</strong>
                <small>
                  {data
                    ? `${data.graph.issues.length} work items · ${data.graph.specs.length} decisions · ${data.graph.changes.length} code signals`
                    : "Collecting context"}
                </small>
              </div>
              <span className="badge neutral">
                {query.mode === "demo"
                  ? "Sample release"
                  : (query.issueKey ?? query.projectKey)}
              </span>
            </div>
            <div className="controls">
              <label className="select-wrap">
                <span className="sr-only">Data mode</span>
                <Database size={13} className="select-lead" />
                <select
                  aria-label="Data mode"
                  value={query.mode}
                  disabled={!!busy}
                  onChange={(e) =>
                    setQuery((q) => ({
                      ...q,
                      mode: e.target.value as Query["mode"],
                    }))
                  }
                >
                  <option value="demo">Demo data</option>
                  <option value="live">Live Jira data</option>
                </select>
                <ChevronDown size={13} className="select-caret" aria-hidden="true" />
              </label>
              {query.mode === "demo" ? (
                <label className="select-wrap">
                  <Layers3 size={13} className="select-lead" />
                  <select
                    aria-label="Demo scenario"
                    value={query.scenario}
                    disabled={!!busy}
                    onChange={(e) =>
                      setQuery((q) => ({
                        ...q,
                        scenario: e.target.value as Query["scenario"],
                      }))
                    }
                  >
                    <option value="at-risk">At-risk release</option>
                    <option value="aligned">Aligned release</option>
                    <option value="no-context">Missing context</option>
                  </select>
                  <ChevronDown size={13} className="select-caret" aria-hidden="true" />
                </label>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (/^[A-Z][A-Z0-9_]{1,19}$/.test(projectInput))
                      setQuery((q) => ({
                        ...q,
                        projectKey: projectInput,
                        issueKey: undefined,
                      }));
                    else
                      setError(
                        "Enter an uppercase Jira project key, such as CP.",
                      );
                  }}
                >
                  <input
                    aria-label="Jira project key"
                    value={projectInput}
                    onChange={(e) =>
                      setProjectInput(e.target.value.toUpperCase())
                    }
                    maxLength={20}
                  />
                  <button className="button" type="submit" disabled={!!busy}>
                    Load
                  </button>
                </form>
              )}
            </div>
          </div>
          {error && (
            <div role="alert" className="banner error">
              <TriangleAlert size={17} />
              <span>{error}</span>
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div role="status" className="banner success">
              <CheckCircle2 size={17} />
              <span>{notice}</span>
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loading && (
            <div role="status" className="loading">
              <div className="loading-orbit" aria-hidden="true">
                <LoaderCircle className="spin" size={26} />
              </div>
              <h2>Connecting the dots…</h2>
              <p>Collecting decisions, dependencies, and delivery signals.</p>
              <div className="skeleton-grid" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
          {!loading && data && (
            <div className="tab-panel" key={`${tab}-${query.scenario}`}>
              {tab === "Overview" && (
                <>
                  <div className="summary-grid">
                    <Score data={data} />
                    <div className="signal-stack">
                      <section className="card signal-card">
                        <span className="signal-icon peach">
                          <Activity size={18} />
                        </span>
                        <div className="signal-main">
                          <span className="metric">{data.drifts.length}</span>
                          <div>
                            <h3>Spec drift alerts</h3>
                            <p>Where implementation and intent part ways.</p>
                          </div>
                        </div>
                        <div className="signal-foot">
                          <span className="mini-chip coral">
                            {`${criticalCount} critical`}
                          </span>
                          <button
                            className="text-button"
                            onClick={() => setTab("Drift alerts")}
                          >
                            Review conflicts <ArrowRight size={14} />
                          </button>
                        </div>
                      </section>
                      <section className="card signal-card">
                        <span className="signal-icon lilac">
                          <GitBranch size={18} />
                        </span>
                        <div className="signal-main">
                          <span className="metric">
                            {data.risks.filter((r) => r.crossTeam).length}
                          </span>
                          <div>
                            <h3>Cross-team risks</h3>
                            <p>Upstream work with downstream impact.</p>
                          </div>
                        </div>
                        <div className="signal-foot">
                          <span className="mini-chip violet">
                            {`${data.risks.length} blocker paths`}
                          </span>
                          <button
                            className="text-button"
                            onClick={() => setTab("Dependencies")}
                          >
                            Trace dependencies <ArrowRight size={14} />
                          </button>
                        </div>
                      </section>
                      <section className="card signal-card">
                        <span className="signal-icon mintbg">
                          <Link2 size={18} />
                        </span>
                        <div className="signal-main">
                          <span className="metric">
                            {data.graph.issues.length +
                              data.graph.specs.length +
                              data.graph.changes.length}
                          </span>
                          <div>
                            <h3>Linked artifacts</h3>
                            <p>Evidence the score is built from.</p>
                          </div>
                        </div>
                        <div className="source-bars" aria-hidden="true">
                          <span
                            className="sb jira"
                            style={{ flex: data.graph.issues.length || 0.001 }}
                          />
                          <span
                            className="sb conf"
                            style={{ flex: data.graph.specs.length || 0.001 }}
                          />
                          <span
                            className="sb code"
                            style={{ flex: data.graph.changes.length || 0.001 }}
                          />
                        </div>
                      </section>
                    </div>
                  </div>
                  <div className="middle-grid">
                    <ContextMap
                      data={data}
                      selected={selected}
                      onSelect={setSelected}
                    />
                    <section className="card breakdown-card">
                      <div className="card-heading">
                        <div>
                          <span className="card-kicker">
                            <ShieldCheck size={13} /> EXPLAINABILITY
                          </span>
                          <h2>What makes the score?</h2>
                          <p>Transparent signals. No black boxes.</p>
                        </div>
                      </div>
                      <div className="breakdown-list">
                        {data.breakdown.map((part, i) => (
                          <div
                            className={`breakdown-item tone-${toneOf(part.value)}`}
                            key={part.key}
                          >
                            <div>
                              <span>
                                <i
                                  style={{
                                    background:
                                      segmentColors[i % segmentColors.length],
                                  }}
                                />
                                {part.label}
                              </span>
                              <strong>
                                {part.value}
                                <small>/100</small>
                              </strong>
                            </div>
                            <div className="bar-track">
                              <div
                                style={{
                                  width: `${part.value}%`,
                                  background: toneColor[toneOf(part.value)],
                                }}
                              />
                            </div>
                            <p>{part.reason}</p>
                            <span className="weight">
                              {part.weight}% of score
                              <b>{`+${((part.value * part.weight) / 100).toFixed(1)} pts`}</b>
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="explain-note">
                        <ShieldCheck size={15} />
                        <span>
                          A weighted readiness signal, not a probability of
                          success.
                        </span>
                      </div>
                    </section>
                  </div>
                </>
              )}
              {(tab === "Overview" || tab === "Drift alerts") && (
                <section className="card alerts-card">
                  <div className="card-heading">
                    <div>
                      <span className="card-kicker">
                        <TriangleAlert size={13} /> SPEC DRIFT
                      </span>
                      <div className="heading-with-badge">
                        <h2>When the spec moved, the ticket didn’t.</h2>
                        <span className="badge orange">
                          {data.drifts.length} conflicts
                        </span>
                      </div>
                      <p>
                        Every finding comes with the decision that explains it.
                      </p>
                    </div>
                    {tab === "Overview" && (
                      <button
                        className="text-button"
                        onClick={() => setTab("Drift alerts")}
                      >
                        View all <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                  {!data.drifts.length && (
                    <div className="empty-state">
                      <CheckCircle2 size={25} />
                      <h3>
                        {data.graph.specs.length
                          ? "No explicit requirement conflicts found"
                          : "No specification evidence to compare"}
                      </h3>
                      <p>
                        {data.graph.specs.length
                          ? "Review context coverage before signing off."
                          : "Link a Confluence PRD or ADR to a Jira ticket to start."}
                      </p>
                    </div>
                  )}
                  <div className="drift-grid">
                    {data.drifts.map((d) => {
                      const action = actions.find(
                        (a) =>
                          a.kind === "comment" && a.id === `comment:${d.id}`,
                      );
                      return (
                        <article
                          className={`drift-row sev-${d.severity}`}
                          key={d.id}
                        >
                          <div className="drift-head">
                            <span className="alert-icon">
                              <TriangleAlert size={17} />
                            </span>
                            <div className="drift-title">
                              <button
                                className="issue-key"
                                onClick={() => setSelected(d.issueKey)}
                              >
                                {d.issueKey}
                              </button>
                              <span
                                className={`badge ${d.severity === "critical" ? "coral" : "orange"}`}
                              >
                                {d.severity}
                              </span>
                              <span className="req-chip">{d.requirement}</span>
                            </div>
                            {action && (
                              <button
                                className="button action-button"
                                disabled={!!busy || completed.has(action.id)}
                                onClick={() => void act(action)}
                              >
                                {completed.has(action.id) ? (
                                  <>
                                    <Check size={14} />
                                    Comment{" "}
                                    {query.mode === "demo"
                                      ? "previewed"
                                      : "posted"}
                                  </>
                                ) : (
                                  <>
                                    {busy === action.id ? (
                                      <LoaderCircle className="spin" size={14} />
                                    ) : (
                                      <Sparkles size={14} />
                                    )}
                                    Flag in Jira
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <div className="drift-detail">
                            <h3>{d.title}</h3>
                            <p>{d.explanation}</p>
                            <DriftCompare items={d.evidence} />
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
              {tab === "Dependencies" && (
                <section className="card deps-card">
                  <div className="card-heading">
                    <div>
                      <span className="card-kicker">
                        <GitBranch size={13} /> DEPENDENCY CHAINS
                      </span>
                      <h2>Follow the ripple effect.</h2>
                      <p>
                        Direct and transitive blockers, across team boundaries.
                      </p>
                    </div>
                    <div className="deps-stats" aria-hidden="true">
                      <span>
                        <b>{data.risks.length}</b>paths
                      </span>
                      <span>
                        <b>{data.risks.filter((r) => r.crossTeam).length}</b>
                        cross-team
                      </span>
                      <span>
                        <b>{data.risks.filter((r) => r.cycle).length}</b>cycles
                      </span>
                    </div>
                  </div>
                  {data.risks.length === 0 && (
                    <div className="empty-state">
                      <CheckCircle2 size={28} />
                      <h3>No unresolved dependency paths found</h3>
                      <p>Based on the visible issue neighborhood.</p>
                    </div>
                  )}
                  {data.risks.map((r) => (
                    <article className="risk-row" key={r.id}>
                      <div className="heading-with-badge">
                        <h3>{r.title}</h3>
                        <span
                          className={`badge ${r.cycle ? "coral" : r.crossTeam ? "purple-badge" : "neutral"}`}
                        >
                          {r.cycle
                            ? "Cycle"
                            : r.crossTeam
                              ? "Cross-team"
                              : "Same team"}
                        </span>
                      </div>
                      <div className="dependency-path">
                        {r.path.map((key, i) => {
                          const item = issueByKey.get(key);
                          const role =
                            key === r.blocker
                              ? "blocker"
                              : r.impacted.includes(key)
                                ? "impacted"
                                : "via";
                          return (
                            <span className="chain-step" key={`${key}-${i}`}>
                              {i > 0 && (
                                <span className="chain-link" aria-hidden="true">
                                  <span>blocks</span>
                                  <ArrowRight size={14} />
                                </span>
                              )}
                              <button
                                className={`chain-node role-${role}${item?.done ? " is-done" : ""}`}
                                onClick={() => setSelected(key)}
                              >
                                <span className="chain-top">
                                  <b>{key}</b>
                                  {role !== "via" && (
                                    <em>
                                      {role === "blocker"
                                        ? "Blocker"
                                        : "Release item"}
                                    </em>
                                  )}
                                </span>
                                {item && (
                                  <>
                                    <span className="chain-title">
                                      {item.title}
                                    </span>
                                    <span className="chain-meta">
                                      <i className={`st st-${issueState(item)}`} />
                                      {item.team} · {item.status}
                                    </span>
                                  </>
                                )}
                              </button>
                            </span>
                          );
                        })}
                      </div>
                      <div className="risk-foot">
                        <Evidence items={r.evidence} />
                        {actions
                          .filter(
                            (a) =>
                              a.kind === "link-blocker" &&
                              a.blockerKey === r.blocker,
                          )
                          .map((a) => (
                            <button
                              key={a.id}
                              className="button"
                              disabled={!!busy || completed.has(a.id)}
                              onClick={() => void act(a)}
                            >
                              <GitBranch size={14} />
                              {completed.has(a.id) ? "Link recorded" : a.title}
                            </button>
                          ))}
                      </div>
                    </article>
                  ))}
                </section>
              )}
              {tab === "Release checklist" && (
                <section className="card checklist-card">
                  <div className="card-heading">
                    <div>
                      <span className="card-kicker">
                        <FileCheck2 size={13} /> GO / NO-GO
                      </span>
                      <h2>A clear path to release.</h2>
                      <p>
                        Work through the evidence, then capture your plan in
                        Jira.
                      </p>
                    </div>
                    <div className="checklist-progress">
                      <span className="badge neutral">
                        {checked.size}/{data.checklist.length} reviewed
                      </span>
                      <div className="progress-track" aria-hidden="true">
                        <span style={{ width: `${checklistProgress}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="checklist-list">
                    {data.checklist.map((item, i) => (
                      <label
                        className={`checklist-item${checked.has(item) ? " is-checked" : ""}`}
                        key={item}
                      >
                        <input
                          type="checkbox"
                          checked={checked.has(item)}
                          onChange={() =>
                            setChecked((old) => {
                              const next = new Set(old);
                              next.has(item)
                                ? next.delete(item)
                                : next.add(item);
                              return next;
                            })
                          }
                        />
                        <span>
                          <small>STEP {String(i + 1).padStart(2, "0")}</small>
                          {item}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="checklist-footer">
                    {actions
                      .filter((a) => a.kind === "checklist")
                      .map((a) => (
                        <button
                          key={a.id}
                          className="button primary"
                          disabled={!!busy || completed.has(a.id)}
                          onClick={() => void act(a)}
                        >
                          <FileCheck2 size={16} />
                          {completed.has(a.id)
                            ? "Checklist captured"
                            : "Post checklist to Jira"}
                        </button>
                      ))}
                    <span>Review progress is local to this session.</span>
                  </div>
                </section>
              )}
              {!!data.graph.warnings.length && (
                <section className="context-warning">
                  <TriangleAlert size={18} />
                  <div>
                    <h3>Context has a few gaps</h3>
                    <ul>
                      {data.graph.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
              <section className="agent-strip">
                <span className="agent-avatar">
                  <Sparkles size={20} />
                </span>
                <div>
                  <h3>A second perspective, grounded in the same evidence.</h3>
                  <p>
                    Run the remote agent’s Context → Drift → Action pipeline.
                  </p>
                </div>
                <div className="pipeline-chips" aria-hidden="true">
                  <span>Context</span>
                  <ArrowRight size={12} />
                  <span>Drift</span>
                  <ArrowRight size={12} />
                  <span>Action</span>
                </div>
                <button
                  className="button"
                  disabled={!!busy}
                  onClick={() => void runRemote()}
                >
                  {busy === "remote" ? (
                    <LoaderCircle size={15} className="spin" />
                  ) : (
                    <Sparkles size={15} />
                  )}
                  Ask ContextPilot
                </button>
              </section>
              {remote && (
                <section className="card remote-result" role="status">
                  <span className="badge purple-badge">{remote.reasoning}</span>
                  <h2>Agent assessment</h2>
                  <p>{remote.summary}</p>
                  <ol>
                    {remote.stages.map((s) => (
                      <li key={s.name}>
                        <strong>{s.name}</strong>
                        <span>{s.detail}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <footer className="page-footer">
                <span>
                  <ShieldCheck size={13} />
                  {query.mode === "demo"
                    ? "Deterministic demo · simulated actions"
                    : "Live context · actions use your Jira permissions"}
                </span>
                <span>
                  Collected {new Date(data.graph.collectedAt).toLocaleString()}{" "}
                  · ContextPilot
                </span>
              </footer>
            </div>
          )}
          {selected && data && (
            <div
              className="drawer-backdrop"
              onClick={() => setSelected(undefined)}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="evidence-title"
                className="drawer"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSelected(undefined);
                }}
              >
                <button
                  className="drawer-close"
                  aria-label="Close evidence"
                  autoFocus
                  onClick={() => setSelected(undefined)}
                >
                  <X size={18} />
                </button>
                <div className="drawer-hero">
                  <span
                    className={`drawer-kind ${
                      selectedSpec
                        ? "kind-spec"
                        : selectedCode
                          ? "kind-code"
                          : "kind-issue"
                    }`}
                  >
                    {selectedSpec ? (
                      <FileText size={20} />
                    ) : selectedCode ? (
                      <GitPullRequest size={20} />
                    ) : (
                      <SquareCheckBig size={20} />
                    )}
                  </span>
                  <div>
                    <span className="drawer-eyebrow">CONNECTED EVIDENCE</span>
                    <h2 id="evidence-title">
                      {selectedIssue?.title ??
                        selectedSpec?.title ??
                        selectedCode?.title}
                    </h2>
                  </div>
                </div>
                {selectedIssue && (
                  <>
                    <div className="drawer-meta">
                      <span className="badge neutral">
                        {selectedIssue.key} · {selectedIssue.status}
                      </span>
                      <span className="meta-team">{selectedIssue.team}</span>
                      {data.drifts.some(
                        (d) => d.issueKey === selectedIssue.key,
                      ) && (
                        <span className="badge coral">
                          {`${data.drifts.filter((d) => d.issueKey === selectedIssue.key).length} drift findings`}
                        </span>
                      )}
                    </div>
                    <p className="drawer-text">{selectedIssue.description}</p>
                    <h3>Requirement clauses</h3>
                    <ul className="clause-list">
                      {selectedIssue.requirements.map((r) => (
                        <li
                          key={r.key}
                          className={
                            data.drifts.some(
                              (d) =>
                                d.issueKey === selectedIssue.key &&
                                d.requirement === r.key,
                            )
                              ? "conflict"
                              : ""
                          }
                        >
                          {r.excerpt}
                        </li>
                      ))}
                    </ul>
                    <h3>Connections</h3>
                    <div className="connections">
                      {selectedIssue.specIds.map((id) => {
                        const s = data.graph.specs.find((x) => x.id === id);
                        return s ? (
                          <button key={id} onClick={() => setSelected(id)}>
                            <FileText size={13} />
                            <span>{s.title}</span>
                            <em>decision</em>
                          </button>
                        ) : null;
                      })}
                      {data.graph.issues
                        .filter((i) => i.blocks.includes(selectedIssue.key))
                        .map((i) => (
                          <button key={i.key} onClick={() => setSelected(i.key)}>
                            <GitBranch size={13} />
                            <span>{i.key}</span>
                            <em>blocked by</em>
                          </button>
                        ))}
                      {selectedIssue.blocks.map((k) => (
                        <button key={k} onClick={() => setSelected(k)}>
                          <GitBranch size={13} />
                          <span>{k}</span>
                          <em>blocks</em>
                        </button>
                      ))}
                      {data.graph.changes
                        .filter((c) => c.issueKeys.includes(selectedIssue.key))
                        .map((c) => (
                          <button key={c.id} onClick={() => setSelected(c.id)}>
                            <GitPullRequest size={13} />
                            <span>{c.id.replace("pr-", "PR #")}</span>
                            <em>code</em>
                          </button>
                        ))}
                    </div>
                    <button
                      className="text-button"
                      onClick={() => void openEvidence(selectedIssue.url)}
                    >
                      Open Jira issue <ExternalLink size={13} />
                    </button>
                  </>
                )}
                {selectedSpec && (
                  <>
                    <div className="drawer-meta">
                      <span className="badge purple-badge">
                        Confluence · version {selectedSpec.version}
                      </span>
                    </div>
                    <p className="drawer-text">{selectedSpec.text}</p>
                    <h3>Implemented by</h3>
                    <div className="connections">
                      {data.graph.issues
                        .filter((i) => i.specIds.includes(selectedSpec.id))
                        .map((i) => (
                          <button key={i.key} onClick={() => setSelected(i.key)}>
                            <SquareCheckBig size={13} />
                            <span>{i.key}</span>
                            <em>{i.status}</em>
                          </button>
                        ))}
                    </div>
                    <button
                      className="text-button"
                      onClick={() => void openEvidence(selectedSpec.url)}
                    >
                      Read decision <ExternalLink size={13} />
                    </button>
                  </>
                )}
                {selectedCode && (
                  <>
                    <div className="drawer-meta">
                      <span
                        className={`badge ${selectedCode.checks === "failing" ? "coral" : "green"}`}
                      >
                        {selectedCode.state} · checks {selectedCode.checks}
                      </span>
                    </div>
                    <p className="drawer-text">
                      Commit{" "}
                      <code>
                        {selectedCode.commit ?? "not provided by connector"}
                      </code>
                    </p>
                    <h3>Linked work items</h3>
                    <div className="connections">
                      {selectedCode.issueKeys.map((k) => (
                        <button key={k} onClick={() => setSelected(k)}>
                          <SquareCheckBig size={13} />
                          <span>{k}</span>
                          <em>work item</em>
                        </button>
                      ))}
                    </div>
                    <button
                      className="text-button"
                      onClick={() => void openEvidence(selectedCode.url)}
                    >
                      Open pull request <ExternalLink size={13} />
                    </button>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
      {actionResult && (
        <ActionPreview
          result={actionResult}
          onClose={() => setActionResult(undefined)}
        />
      )}
    </div>
  );
}
