#!/usr/bin/env node
import { parseArgs } from 'util';
import { readFileSync, writeFileSync } from 'fs';
import type { TestCase, OutputFormat } from './types.js';
import { toTable, toFeishu } from './formatters.js';
import { parseTable, parseFeishu, parseJson } from './parsers.js';
import { writeXmindFile } from './xmind.js';
import { parseExcelTemplate, writeExcelCompatibleCsv } from './excel.js';

const SUPPORTED_FORMATS: OutputFormat[] = ['table', 'feishu', 'xmind', 'excel'];

function main(): void {
  try {
    const { values } = parseArgs({
      options: {
        input: { type: 'string', short: 'i' },
        output: { type: 'string', short: 'o' },
        format: { type: 'string', short: 'f' },
        title: { type: 'string', short: 't', default: '测试用例' },
        template: { type: 'string' },
      },
    });

    const input = values.input as string | undefined;
    const output = values.output as string | undefined;
    const format = values.format as string | undefined;

    if (!input || !output || !format) {
      console.error('错误: --input、--output、--format 三个参数均为必填');
      console.error('用法: npx tsx src/converter.ts --input <文件> --output <文件> --format <table|feishu|xmind|excel> [--title <标题>] [--template <Excel模板JSON>]');
      process.exit(1);
    }

    if (!SUPPORTED_FORMATS.includes(format as OutputFormat)) {
      console.error(`错误: 不支持的格式 "${format}"，支持的格式: ${SUPPORTED_FORMATS.join(', ')}`);
      process.exit(1);
    }

    const content = readFileSync(input, 'utf-8');
    const cases = parseInput(content, input);
    const fmt = format as OutputFormat;
    const title = values.title as string;

    switch (fmt) {
      case 'table':
        writeFileSync(output, toTable(cases), 'utf-8');
        break;
      case 'feishu':
        writeFileSync(output, toFeishu(cases, title), 'utf-8');
        break;
      case 'xmind':
        writeXmindFile(cases, output, title);
        break;
      case 'excel': {
        const columns = values.template
          ? parseExcelTemplate(readFileSync(values.template as string, 'utf-8'))
          : undefined;
        writeExcelCompatibleCsv(cases, output, columns);
        break;
      }
    }

    console.log(`✓ 已导出 ${cases.length} 条用例到 ${output}`);
  } catch (error) {
    console.error(`错误: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

function parseInput(content: string, filename: string): TestCase[] {
  if (filename.endsWith('.json')) {
    return parseJson(content);
  }
  // Detect Feishu list structure before falling back to table detection
  if (looksLikeFeishu(content)) {
    return parseFeishu(content);
  }
  if (content.includes('|')) {
    return parseTable(content);
  }
  return parseFeishu(content);
}

function looksLikeFeishu(content: string): boolean {
  const lines = content.split('\n').slice(0, 20);
  let listLineCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^[-*]\s/.test(trimmed)) listLineCount++;
  }
  return listLineCount >= 3;
}

main();
