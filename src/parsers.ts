import type { TestCase } from './types.js';
import { stripBom } from './text.js';

type RawRecord = Record<string, unknown>;

export function parseTable(content: string): TestCase[] {
  const lines = stripBom(content).trim().split('\n');
  let headers: string[] = [];
  const cases: TestCase[] = [];

  for (const line of lines) {
    if (!line.includes('|')) continue;
    const cells = splitMarkdownRow(line);
    if (cells.every(cell => /^:?-+:?$/.test(cell))) continue;

    if (!headers.length) {
      headers = cells;
      continue;
    }

    const tc = headers.reduce<RawRecord>((acc, header, index) => ({
      ...acc,
      [header]: cells[index] || '',
    }), {});
    cases.push(normalize(tc));
  }

  return cases;
}

export function parseFeishu(content: string): TestCase[] {
  const cases: TestCase[] = [];
  let currentCategory = '功能测试';
  let currentTc: RawRecord | null = null;
  let currentAttr: string | null = null;

  for (const line of stripBom(content).split('\n')) {
    const stripped = line.trimStart();
    if (!stripped || stripped.startsWith('#')) continue;

    const indent = Math.floor((line.length - stripped.length) / 2);
    const text = stripped.startsWith('- ') ? stripped.slice(2) : stripped;

    if (indent === 0) {
      currentCategory = text;
    } else if (indent === 1) {
      if (currentTc) cases.push(normalize(currentTc));
      const match = text.match(/^(TC[_-]?\w*)[-：:](.+)/);
      if (match) {
        currentTc = { id: match[1], title: match[2], module: currentCategory };
        currentAttr = null;
      } else {
        // Not a TC line — don't leak previous TC state
        currentTc = null;
      }
    } else if (indent === 2 && currentTc) {
      if (text.includes('优先级')) currentAttr = 'priority';
      else if (text.includes('前置')) currentAttr = 'precondition';
      else if (text.includes('步骤')) currentAttr = 'steps';
      else if (text.includes('预期')) currentAttr = 'expected';
      else if (text.includes('测试数据')) currentAttr = 'testData';
    } else if (indent === 3 && currentTc && currentAttr) {
      if (currentAttr === 'priority') {
        currentTc.priority = text;
      } else {
        const previous = Array.isArray(currentTc[currentAttr]) ? currentTc[currentAttr] as string[] : [];
        currentTc[currentAttr] = [...previous, text];
      }
    }
  }

  if (currentTc) cases.push(normalize(currentTc));
  return cases;
}

export function parseJson(content: string): TestCase[] {
  let data: unknown;
  try {
    data = JSON.parse(stripBom(content));
  } catch (error) {
    throw new Error(`JSON解析失败: ${error instanceof Error ? error.message : String(error)}`);
  }

  const list = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.testcases)
      ? data.testcases
      : isRecord(data) && Array.isArray(data.cases)
        ? data.cases
        : [data];

  return list.filter(isRecord).map(normalize);
}

function splitMarkdownRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let escaped = false;

  for (const char of trimmed) {
    if (escaped) {
      current += char === '|' || char === '\\' ? char : `\\${char}`;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  if (escaped) current += '\\';
  cells.push(current.trim());
  return cells;
}

function normalize(tc: RawRecord): TestCase {
  return {
    id: text(tc.id) || text(tc.用例编号) || text(tc.case_id),
    module: text(tc.module) || text(tc.模块) || text(tc.category) || '功能测试',
    title: text(tc.title) || text(tc.用例标题) || text(tc.case_name),
    priority: normalizePriority(text(tc.priority) || text(tc.优先级) || 'P2'),
    precondition: normalizeArray(tc.precondition || tc.前置条件 || tc.pre_condition),
    steps: normalizeArray(tc.steps || tc.测试步骤 || tc.test_steps),
    expected: normalizeArray(tc.expected || tc.预期结果 || tc.expected_result),
    testData: text(tc.testData) || text(tc.测试数据) || text(tc.test_data) || undefined,
    testType: normalizeTestType(text(tc.testType) || text(tc.测试类型)),
    autoMark: normalizeAutoMark(tc.autoMark ?? tc.自动化标记),
    autoDifficulty: normalizeDifficulty(text(tc.autoDifficulty) || text(tc.自动化难度)),
    relatedReq: text(tc.relatedReq) || text(tc.关联需求) || undefined,
    remark: text(tc.remark) || text(tc.备注) || undefined,
  };
}

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
}

function normalizePriority(p: string): TestCase['priority'] {
  if (/P0/i.test(p)) return 'P0';
  if (/P1/i.test(p)) return 'P1';
  if (/P3/i.test(p)) return 'P3';
  return 'P2';
}

function normalizeArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(text).filter(Boolean);
  // Prefer newline split; semicolon only when no newlines present (avoids splitting embedded semicolons)
  const str = text(value);
  const lines = str.split(/\r?\n/).filter(Boolean);
  return lines.length > 1 ? lines : str.split(/;/).map(s => s.trim()).filter(Boolean);
}

function normalizeTestType(value: string): TestCase['testType'] | undefined {
  const supported = ['功能测试', '接口测试', '性能测试', '自动化测试', 'UI测试'] as const;
  return supported.find(type => value.includes(type));
}

function normalizeDifficulty(value: string): TestCase['autoDifficulty'] | undefined {
  if (value.includes('低')) return '低';
  if (value.includes('中')) return '中';
  if (value.includes('高')) return '高';
  return undefined;
}

function normalizeAutoMark(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  const normalized = text(value).trim().toLowerCase();
  if (['y', 'yes', 'true', '✓', '是'].includes(normalized)) return true;
  if (['n', 'no', 'false', '✗', '否'].includes(normalized)) return false;
  return undefined;
}
