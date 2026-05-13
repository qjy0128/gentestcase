import { writeFileSync } from 'fs';
import type { TestCase } from './types.js';
import { stripBom } from './text.js';

type ExcelField = keyof TestCase | 'actualResult';

interface ExcelColumn {
  header: string;
  field: ExcelField;
}

const defaultColumns: ExcelColumn[] = [
  { header: '用例编号', field: 'id' },
  { header: '用例名称', field: 'title' },
  { header: '所属模块', field: 'module' },
  { header: '前置条件', field: 'precondition' },
  { header: '测试步骤', field: 'steps' },
  { header: '预期结果', field: 'expected' },
  { header: '测试数据', field: 'testData' },
  { header: '优先级', field: 'priority' },
  { header: '测试类型', field: 'testType' },
  { header: '自动化标记', field: 'autoMark' },
  { header: '自动化难度', field: 'autoDifficulty' },
  { header: '实际结果', field: 'actualResult' },
];

const headerFieldMap = new Map(defaultColumns.map(column => [column.header, column.field]));

export function parseExcelTemplate(content: string): ExcelColumn[] {
  const data = JSON.parse(stripBom(content)) as unknown;
  if (Array.isArray(data)) {
    return data.map(item => {
      const header = String(item);
      return { header, field: headerFieldMap.get(header) || 'remark' };
    });
  }

  if (isRecord(data)) {
    return Object.entries(data).map(([header, field]) => ({
      header,
      field: normalizeField(field),
    }));
  }

  throw new Error('Excel模板格式错误：请使用列名数组或 {"列名":"字段名"} 对象');
}

export function writeExcelCompatibleCsv(
  cases: TestCase[],
  outputPath: string,
  columns: ExcelColumn[] = defaultColumns,
): void {
  const csv = [
    columns.map(column => escapeCsv(column.header)).join(','),
    ...cases.map(tc => columns.map(column => escapeCsv(getFieldValue(tc, column.field))).join(',')),
  ].join('\n');

  writeFileSync(outputPath, `﻿${csv}`, 'utf-8');
}

function getFieldValue(tc: TestCase, field: ExcelField): string {
  if (field === 'actualResult') return '';
  if (field === 'autoMark') return tc.autoMark === undefined ? '' : tc.autoMark ? 'Y' : 'N';
  const value = tc[field];
  if (value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Y' : 'N';
  return Array.isArray(value) ? value.join('\n') : String(value);
}

function normalizeField(value: unknown): ExcelField {
  const field = String(value);
  const fields: ExcelField[] = [
    'id',
    'module',
    'title',
    'priority',
    'precondition',
    'steps',
    'expected',
    'testData',
    'testType',
    'autoMark',
    'autoDifficulty',
    'relatedReq',
    'remark',
    'actualResult',
  ];
  if (fields.includes(field as ExcelField)) return field as ExcelField;
  throw new Error(`Excel模板字段不支持: ${field}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function escapeCsv(value: string): string {
  const normalized = value.replace(/\r?\n/g, '\n');
  const safe = /^[\s]*[=+\-@]/.test(normalized) ? `'${normalized}` : normalized;
  if ([',', '"', '\n'].some(token => safe.includes(token))) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
