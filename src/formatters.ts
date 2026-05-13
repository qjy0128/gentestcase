import type { TestCase } from './types.js';

interface MindmapNode {
  id?: string;
  title: string;
  children: MindmapNode[];
}

function arr(val: string | string[] | undefined): string[] {
  if (!val) return [];
  return Array.isArray(val) ? val.filter(Boolean) : val.split(/\r?\n/).filter(Boolean);
}

function escapeCell(val: string): string {
  return htmlEscape(val.replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|'));
}

function htmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export function toTable(cases: TestCase[]): string {
  const headers = ['用例编号', '模块', '用例标题', '优先级', '自动化难度', '前置条件', '测试步骤', '预期结果'];
  const rows = cases.map(tc => [
    tc.id,
    tc.module,
    tc.title,
    tc.priority,
    tc.autoDifficulty || '',
    arr(tc.precondition).join('; '),
    arr(tc.steps).join('; '),
    arr(tc.expected).join('; '),
  ].map(escapeCell));

  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map(r => `| ${r.join(' | ')} |`),
  ].join('\n');
}

export function toFeishu(cases: TestCase[], title: string): string {
  const lines: string[] = [`# ${escapeListText(title)}\n`];

  const categories = groupByCategory(cases);
  for (const [cat, tcs] of Object.entries(categories)) {
    lines.push(`- ${escapeListText(cat)}`);
    for (const tc of tcs) {
      lines.push(`  - ${escapeListText(`${tc.id}-${tc.title}`)}`);
      lines.push(`    - 优先级`);
      lines.push(`      - ${escapeListText(tc.priority)}`);
      lines.push(`    - 前置条件`);
      for (const p of arr(tc.precondition)) {
        lines.push(`      - ${escapeListText(p)}`);
      }
      lines.push(`    - 执行步骤`);
      for (const s of arr(tc.steps)) {
        lines.push(`      - ${escapeListText(s)}`);
      }
      lines.push(`    - 预期结果`);
      for (const e of arr(tc.expected)) {
        lines.push(`      - ${escapeListText(e)}`);
      }
    }
  }

  return lines.join('\n');
}

function escapeListText(val: string): string {
  return htmlEscape(val.replace(/\r?\n/g, ' ')).replace(/^([\s]*[-*+]\s)/, '\\$1');
}

export function toXmindJson(cases: TestCase[], title: string): string {
  const categories = groupByCategory(cases);
  const root: MindmapNode = { id: 'root', title, children: [] };

  for (const [cat, tcs] of Object.entries(categories)) {
    const catNode: MindmapNode = { id: `cat_${cat}`, title: cat, children: [] };
    for (const tc of tcs) {
      const tcNode = {
        id: `tc_${tc.id}`,
        title: `${tc.id}-${tc.title}`,
        children: [
          { title: `优先级: ${tc.priority}`, children: [] },
          { title: `前置条件: ${arr(tc.precondition).join('; ')}`, children: [] },
          { title: `测试步骤: ${arr(tc.steps).join('; ')}`, children: [] },
          { title: `预期结果: ${arr(tc.expected).join('; ')}`, children: [] },
        ],
      };
      catNode.children.push(tcNode);
    }
    root.children.push(catNode);
  }

  return JSON.stringify(root, null, 2);
}

function groupByCategory(cases: TestCase[]): Record<string, TestCase[]> {
  const map: Record<string, TestCase[]> = {};
  for (const tc of cases) {
    const cat = tc.module || '功能测试';
    if (!map[cat]) map[cat] = [];
    map[cat].push(tc);
  }
  return map;
}
