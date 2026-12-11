#!/usr/bin/env node
/**
 * Validate the 7-segment screenplay and the fictional demo dataset.
 * AC1 is read literally: every segment duration column total must be 120-240 seconds.
 * Zero runtime dependencies: Node.js 18+ only.
 * Exit codes: 0 pass, 1 validation failure, 2 usage failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SEGMENT_LIMITS = Object.freeze({ min: 120, max: 240 });
export const MIN_SHOTS = 3;

export function parseScreenplay(text) {
  const segments = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(/^##\s+第\s*(\d+)\s*段/);
    if (heading) {
      current = {
        index: Number(heading[1]),
        heading: line,
        text: line,
        shots: [],
        declaredTotal: null,
      };
      segments.push(current);
      continue;
    }
    if (/^##\s+/.test(line)) {
      current = null;
      continue;
    }
    if (!current) continue;
    current.text += "\n" + line;
    const footer = line.match(/^段合计[：:]\s*(\d+)\s*秒/);
    if (footer) {
      current.declaredTotal = Number(footer[1]);
      continue;
    }
    if (line.startsWith("|")) {
      const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
      if (cells.length === 6 && /^S\d+-\d{2}$/.test(cells[0]) && /^\d+$/.test(cells[5])) {
        current.shots.push({
          id: cells[0],
          screen: cells[1],
          action: cells[2],
          narration: cells[3],
          caption: cells[4],
          seconds: Number(cells[5]),
        });
      }
    }
  }
  for (const segment of segments) {
    segment.total = segment.shots.reduce((sum, shot) => sum + shot.seconds, 0);
  }
  return segments;
}

export function readDemoData(text) {
  const amountLines = text.split(/\r?\n/).filter((line) => line.includes("¥"));
  const unlabeledAmountLines = amountLines.filter((line) => !line.includes("虚构"));
  const ids = (pattern) => {
    const found = new Set();
    for (const match of text.matchAll(pattern)) found.add(match[0]);
    return found;
  };
  const leadIds = ids(/L-\d{3}/g);
  const roomIds = ids(/RT-\d{2}/g);
  const quoteIds = ids(/Q-\d{4}-\d{3}/g);
  const leadRows = text.split(/\r?\n/).filter((line) => /^\|\s*L-\d{3}\s*\|/.test(line));
  const leadRowsAllFictional = leadRows.every((line) => line.includes("虚构"));
  return {
    leadCount: leadIds.size,
    roomCount: roomIds.size,
    quoteCount: quoteIds.size,
    leadIds: [...leadIds].sort(),
    roomIds: [...roomIds].sort(),
    quoteIds: [...quoteIds].sort(),
    leadRows: leadRows.length,
    leadRowsAllFictional,
    amountLines: amountLines.length,
    unlabeledAmountLines,
  };
}

export function evaluateRepository(root, limits = SEGMENT_LIMITS) {
  const screenplayPath = path.join(root, "docs", "screenplay.md");
  const demoPath = path.join(root, "docs", "demo-data.md");
  const checks = [];
  let segments = [];
  let demo = null;
  const notes = [];

  try {
    segments = parseScreenplay(fs.readFileSync(screenplayPath, "utf8"));
  } catch (error) {
    checks.push({ id: "AC1", name: "读取脚本", expected: "docs/screenplay.md 可读", actual: error.message, ok: false });
  }
  try {
    demo = readDemoData(fs.readFileSync(demoPath, "utf8"));
  } catch (error) {
    checks.push({ id: "AC4", name: "读取演示数据清单", expected: "docs/demo-data.md 可读", actual: error.message, ok: false });
  }

  const total = segments.reduce((sum, segment) => sum + segment.total, 0);
  const shotCount = segments.reduce((sum, segment) => sum + segment.shots.length, 0);
  const ordered = segments.length === 7 && segments.every((segment, index) => segment.index === index + 1);
  const allHaveShots = segments.length > 0 && segments.every((segment) => segment.shots.length > 0);
  const footerMatches = segments.every((segment) => segment.declaredTotal === null || segment.declaredTotal === segment.total);
  const everySegmentInRange = allHaveShots && segments.every((segment) => segment.total >= limits.min && segment.total <= limits.max);
  const cellsComplete = segments.every((segment) => segment.shots.every((shot) =>
    shot.screen && shot.action && shot.narration && shot.caption && shot.narration.length >= 40,
  ));
  const segmentSummary = segments.map((segment) => segment.total).join(" / ");
  checks.push({
    id: "AC1",
    name: "每段时长列合计",
    expected: "7 段按序，每段 " + limits.min + "–" + limits.max + " 秒",
    actual: segments.length + " 段：" + segmentSummary + "，合计 " + total + " 秒；" + shotCount + " 个镜头",
    ok: ordered && allHaveShots && everySegmentInRange && footerMatches && cellsComplete,
  });

  const segmentText = (index) => (segments.find((segment) => segment.index === index)?.text ?? "");
  const text5 = segmentText(5);
  const ac2 = text5.includes("超出权限") && text5.includes("主管审批") && text5.includes("AI 不参与计算") && !text5.includes("AI 计算金额");
  checks.push({
    id: "AC2",
    name: "第 5 段折扣超权限审批镜头",
    expected: "含「超出权限」「主管审批」「AI 不参与计算」，且无「AI 计算金额」",
    actual: ac2 ? "四个判据全部命中" : "判据缺失或出现反向表述",
    ok: ac2,
  });

  const text6 = segmentText(6);
  const ac3 = ["复核队列", "待复核", "不能直接对外发送", "确认发送"].every((word) => text6.includes(word));
  checks.push({
    id: "AC3",
    name: "第 6 段 AI 草稿复核队列镜头",
    expected: "含「复核队列」「待复核」「不能直接对外发送」「确认发送」",
    actual: ac3 ? "四个关键词均命中" : "关键词缺失",
    ok: ac3,
  });

  const demoCountsOk = demo !== null && demo.leadCount === 4 && demo.roomCount === 2 && demo.quoteCount === 1;
  const allLeadRowsFictional = demo !== null && demo.leadRows === 4 && demo.leadRowsAllFictional;
  const allAmountsLabeled = demo !== null && demo.amountLines > 0 && demo.unlabeledAmountLines.length === 0;
  const screenplayAmountLines = segments
    .flatMap((segment) => segment.text.split(/\r?\n/))
    .filter((line) => line.includes("¥"));
  const screenplayAmountsOk = screenplayAmountLines.every((line) => line.includes("虚构"));
  checks.push({
    id: "AC4",
    name: "演示数据全部虚构且金额标注虚构",
    expected: "4 条线索、2 种房型、1 份报价单；所有金额行含「虚构」",
    actual: demo === null
      ? "演示数据不可读"
      : demo.leadCount + " 条线索 / " + demo.roomCount + " 种房型 / " + demo.quoteCount + " 份报价单；线索行 " + demo.leadRows + " 条全部带虚构 " + (demo.leadRowsAllFictional ? "是" : "否") + "；金额行 " + demo.amountLines + " 条，未标注 " + demo.unlabeledAmountLines.length + " 条；脚本金额行 " + screenplayAmountLines.length + " 条",
    ok: demoCountsOk && allLeadRowsFictional && allAmountsLabeled && screenplayAmountsOk,
  });

  if (!ordered) notes.push("段编号不连续或不是 7 段");
  if (!allHaveShots) notes.push("存在没有镜头行的段落");
  if (!everySegmentInRange) notes.push("存在段合计不在 " + limits.min + "-" + limits.max + " 秒的段落");
  if (!footerMatches) notes.push("段尾「段合计」与镜头时长之和不一致");
  if (!cellsComplete) notes.push("存在空单元格或旁白过短的镜头");
  if (demo !== null && demo.unlabeledAmountLines.length > 0) {
    notes.push("演示数据金额未标注虚构：" + demo.unlabeledAmountLines.join(" / "));
  }

  return {
    ok: checks.every((check) => check.ok),
    durationPass: ordered && allHaveShots && everySegmentInRange && footerMatches,
    segments,
    shotCount,
    total,
    limits,
    demo,
    checks,
    notes,
  };
}

function csvCell(value) {
  const text = String(value);
  return '"' + text.replaceAll(String.fromCharCode(34), String.fromCharCode(34) + String.fromCharCode(34)) + '"';
}

export function buildReports(result) {
  const lines = [];
  lines.push("screenplay duration check (AC1: every segment total 120-240s)");
  lines.push("documents: docs/screenplay.md, docs/demo-data.md");
  lines.push("generated_at: " + new Date().toISOString());
  lines.push("");
  for (const segment of result.segments) {
    const topic = segment.heading.replace(/^##\s+/, "").split("·").slice(1).join("·").replace(/（\d+\s*秒）$/, "").trim();
    lines.push("segment " + segment.index + ": " + segment.total + "s / " + segment.shots.length + " shots" + (topic ? " / " + topic : ""));
  }
  lines.push("total: " + result.total + "s / " + result.shotCount + " shots; every segment must be " + result.limits.min + "-" + result.limits.max + "s => " + (result.durationPass ? "PASS" : "FAIL"));
  lines.push("");
  for (const check of result.checks) {
    lines.push(check.id + " | " + check.name + " | expected: " + check.expected + " | actual: " + check.actual + " | " + (check.ok ? "PASS" : "FAIL"));
  }
  if (result.notes.length > 0) {
    lines.push("");
    for (const note of result.notes) lines.push("note: " + note);
  }
  lines.push("");
  lines.push("RESULT: " + (result.ok ? "PASS" : "FAIL"));
  lines.push("");

  const acStates = [
    "AC | 状态项 | 期望值 | 实测值 | 证据文件",
  ];
  for (const check of result.checks) {
    acStates.push([check.id, check.name, check.expected, check.actual, "docs/checks/duration.log"].join(" | "));
  }
  acStates.push("");

  const csv = ["segment,shot,seconds,screen,action,caption,narration"];
  for (const segment of result.segments) {
    for (const shot of segment.shots) {
      csv.push([
        String(segment.index),
        shot.id,
        String(shot.seconds),
        shot.screen,
        shot.action,
        shot.caption,
        shot.narration,
      ].map(csvCell).join(","));
    }
  }
  csv.push("");

  return { durationLog: lines.join("\n"), acStates: acStates.join("\n"), shotsCsv: csv.join("\n") };
}

export function writeReports(root, result) {
  const checksDir = path.join(root, "docs", "checks");
  fs.mkdirSync(checksDir, { recursive: true });
  const reports = buildReports(result);
  fs.writeFileSync(path.join(checksDir, "duration.log"), reports.durationLog, "utf8");
  fs.writeFileSync(path.join(checksDir, "ac-states.log"), reports.acStates, "utf8");
  fs.writeFileSync(path.join(checksDir, "shots.csv"), reports.shotsCsv, "utf8");
  return reports;
}

export function run(root, options = {}) {
  const result = evaluateRepository(root, options.limits);
  if (options.write !== false) writeReports(root, result);
  return result;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write("usage: node scripts/validate-duration.mjs [repo-root] [--no-write]\n");
    process.exit(0);
  }
  const root = path.resolve(args.find((arg) => !arg.startsWith("--")) ?? ".");
  const result = run(root, { write: !args.includes("--no-write") });
  for (const segment of result.segments) {
    process.stdout.write("segment " + segment.index + ": " + segment.total + "s\n");
  }
  process.stdout.write("total: " + result.total + "s / " + result.shotCount + " shots; every segment must be " + result.limits.min + "-" + result.limits.max + "s\n");
  for (const check of result.checks) {
    process.stdout.write(check.id + ": " + (check.ok ? "PASS" : "FAIL") + " - " + check.actual + "\n");
  }
  process.stdout.write("RESULT: " + (result.ok ? "PASS" : "FAIL") + "\n");
  process.exit(result.ok ? 0 : 1);
}
