import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateRepository, parseScreenplay, readDemoData } from '../scripts/validate-duration.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeRepo(screenplay, demoData) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screenplay-'));
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'screenplay.md'), screenplay, 'utf8');
  fs.writeFileSync(path.join(dir, 'docs', 'demo-data.md'), demoData, 'utf8');
  return dir;
}

const filler = '旁白内容完整，用于覆盖时长与校验逻辑，确保镜头表六列齐全且信息密度符合录制要求。';

function shot(segment, seconds, narration) {
  return `| S${segment}-01 | 画面描述 | 操作步骤 | ${filler}${narration} | 字幕 | ${seconds} |`;
}

function validScreenplay(secondsPerSegment = 150) {
  const lines = ['# 脚本', ''];
  for (let index = 1; index <= 7; index += 1) {
    const extra = index === 5
      ? ' 金额由价目表计算，AI 不参与计算；折扣超出权限需主管审批。'
      : index === 6
        ? ' 草稿进入复核队列，状态待复核，不能直接对外发送，确认发送后才可用。'
        : '';
    lines.push(`## 第 ${index} 段 · 主题 ${index}`, '');
    lines.push('| 镜头序号 | 画面 | 操作 | 旁白全文 | 字幕要点 | 时长（秒） |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    lines.push(shot(index, secondsPerSegment, extra));
    lines.push('');
    lines.push(`段合计：${secondsPerSegment} 秒。`, '');
  }
  return lines.join('\n');
}

function validDemo() {
  return [
    '# 演示数据',
    '| L-001 | 企业甲（虚构） | ¥1,200（虚构） |',
    '| L-002 | 企业乙（虚构） | ¥1,200（虚构） |',
    '| L-003 | 企业丙（虚构） | ¥1,200（虚构） |',
    '| L-004 | 企业丁（虚构） | ¥1,200（虚构） |',
    '| RT-01 | 工位-开放区（虚构） |',
    '| RT-02 | 办公室-12 人间（虚构） |',
    '| Q-2026-001 | 报价（虚构） |',
  ].join('\n');
}

test('repository documents pass all four acceptance checks', () => {
  const result = evaluateRepository(root);
  assert.equal(result.ok, true);
  assert.equal(result.total, 1175);
  assert.equal(result.shotCount, 30);
  assert.equal(result.segments.length, 7);
  assert.deepEqual(result.segments.map((segment) => segment.total), [150, 180, 160, 170, 200, 165, 150]);
  assert.equal(result.demo.leadCount, 4);
  assert.equal(result.demo.roomCount, 2);
  assert.equal(result.demo.quoteCount, 1);
});

test('segment total 119 seconds fails AC1', () => {
  const result = evaluateRepository(makeRepo(validScreenplay(119), validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, false);
  assert.equal(result.ok, false);
});

test('segment total 241 seconds fails AC1', () => {
  const result = evaluateRepository(makeRepo(validScreenplay(241), validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, false);
});

test('empty screen cell fails structural check under AC1', () => {
  const screenplay = validScreenplay(150).replace('| S1-01 | 画面描述 |', '| S1-01 |  |');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, false);
});

test('missing AI-not-calculating narration fails AC2', () => {
  const screenplay = validScreenplay(150).replace('AI 不参与计算', '系统自动计算');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC2').ok, false);
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, true);
});

test('reverse phrase AI calculates amount fails AC2', () => {
  const screenplay = validScreenplay(150).replace('AI 不参与计算；', 'AI 计算金额；');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC2').ok, false);
});

test('missing confirm-send action fails AC3', () => {
  const screenplay = validScreenplay(150).replace('确认发送后才可用', '复核后才可用');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC3').ok, false);
});

test('missing do-not-send-directly narration fails AC3', () => {
  const screenplay = validScreenplay(150).replace('不能直接对外发送，', '不可直接发送，');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC3').ok, false);
});

test('demo amount without fictional label fails AC4', () => {
  const demo = validDemo() + '\n| 报价金额 | ¥9,600 |';
  const result = evaluateRepository(makeRepo(validScreenplay(), demo));
  assert.equal(result.checks.find((check) => check.id === 'AC4').ok, false);
});

test('three leads instead of four fails AC4', () => {
  const demo = validDemo().replace('| L-004 | 企业丁（虚构） | ¥1,200（虚构） |', '');
  const result = evaluateRepository(makeRepo(validScreenplay(), demo));
  assert.equal(result.demo.leadCount, 3);
  assert.equal(result.checks.find((check) => check.id === 'AC4').ok, false);
});

test('parser ignores overview tables and keeps shot order', () => {
  const text = ['## 总览', '| 段 | 主题 | 秒 |', '| 1 | 线索 | 150 |', '', '## 第 1 段 · 线索', '| S1-01 | a | b | c | d | 60 |', '| S1-02 | a | b | c | d | 90 |', '段合计：150 秒。'].join('\n');
  const segments = parseScreenplay(text);
  assert.equal(segments.length, 1);
  assert.equal(segments[0].total, 150);
  assert.equal(segments[0].shots[1].id, 'S1-02');
});

test('demo parser returns unique identifiers', () => {
  const demo = readDemoData(validDemo() + '\n再次引用 L-001 与 RT-01。');
  assert.deepEqual(demo.leadIds, ['L-001', 'L-002', 'L-003', 'L-004']);
  assert.equal(demo.roomCount, 2);
});
