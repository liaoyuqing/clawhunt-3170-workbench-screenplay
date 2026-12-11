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

function shot(segment, seconds, narration) {
  return `| ${segment}-1 | 画面 | 操作 | ${narration} | 字幕 | ${seconds} |`;
}

function validScreenplay(secondsPerSegment = 20) {
  const lines = ['# 脚本', ''];
  for (let index = 1; index <= 7; index += 1) {
    const extra = index === 5 ? ' 折扣超出权限触发主管审批' : index === 6 ? ' 草稿进入复核队列，AI 输出不得直接对外发送' : '';
    lines.push(`## 第 ${index} 段 · 主题 ${index}`, '');
    lines.push('| 镜头序号 | 画面 | 操作 | 旁白全文 | 字幕要点 | 时长（秒） |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    lines.push(shot(index, secondsPerSegment, '旁白内容完整' + extra));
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
    '| RT-01 | 标准工位（虚构） |',
    '| RT-02 | 独立办公室（虚构） |',
    '| Q-2026-001 | 报价（虚构） |',
  ].join('\n');
}

test('repository documents pass all four acceptance checks', () => {
  const result = evaluateRepository(root);
  assert.equal(result.ok, true);
  assert.equal(result.total, 193);
  assert.equal(result.segments.length, 7);
  assert.equal(result.demo.leadCount, 4);
  assert.equal(result.demo.roomCount, 2);
  assert.equal(result.demo.quoteCount, 1);
});

test('duration outside 120-240 seconds fails AC1', () => {
  const dir = makeRepo(validScreenplay(40), validDemo());
  const result = evaluateRepository(dir);
  assert.equal(result.total, 280);
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, false);
  assert.equal(result.ok, false);
});

test('missing approval keyword in segment 5 fails AC2', () => {
  const screenplay = validScreenplay().replace(' 折扣超出权限触发主管审批', ' 普通折扣');
  const result = evaluateRepository(makeRepo(screenplay, validDemo()));
  assert.equal(result.checks.find((check) => check.id === 'AC2').ok, false);
  assert.equal(result.checks.find((check) => check.id === 'AC1').ok, true);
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
  const text = ['## 总览', '| 段 | 主题 | 秒 |', '| 1 | 线索 | 28 |', '', '## 第 1 段 · 线索', '| 1-1 | a | b | c | d | 9 |', '| 1-2 | a | b | c | d | 11 |', '段合计：20 秒。'].join('\n');
  const segments = parseScreenplay(text);
  assert.equal(segments.length, 1);
  assert.equal(segments[0].total, 20);
  assert.equal(segments[0].shots[1].id, '1-2');
});

test('demo parser returns unique identifiers', () => {
  const demo = readDemoData(validDemo() + '\n再次引用 L-001 与 RT-01。');
  assert.deepEqual(demo.leadIds, ['L-001', 'L-002', 'L-003', 'L-004']);
  assert.equal(demo.roomCount, 2);
});
