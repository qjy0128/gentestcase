import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function withTempDir(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'testcasecrafter-test-'));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runCli(script: string, args: string[]): string {
  return execFileSync(process.execPath, ['--import', 'tsx', script, ...args], {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

test('converter accepts JSON testcase input with UTF-8 BOM', () => {
  withTempDir(dir => {
    const input = join(dir, 'cases.json');
    const output = join(dir, 'cases.md');
    writeFileSync(input, `\uFEFF${JSON.stringify([{
      id: 'TC_BOM_001',
      module: '登录',
      title: '正常登录',
      priority: 'P0',
      precondition: '已注册账号',
      steps: '输入账号; 输入密码',
      expected: '登录成功',
    }])}`, 'utf8');

    runCli('src/converter.ts', ['-i', input, '-o', output, '-f', 'table']);

    const result = readFileSync(output, 'utf8');
    assert.match(result, /TC_BOM_001/);
    assert.match(result, /正常登录/);
  });
});

test('converter accepts Excel template JSON with UTF-8 BOM', () => {
  withTempDir(dir => {
    const input = join(dir, 'cases.md');
    const template = join(dir, 'template.json');
    const output = join(dir, 'cases.csv');
    writeFileSync(input, [
      '| 用例编号 | 模块 | 用例标题 | 优先级 | 前置条件 | 测试步骤 | 预期结果 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      '| TC_TEMPLATE_001 | 登录 | 正常登录 | P0 | 已注册账号 | 输入账号 | 登录成功 |',
    ].join('\n'), 'utf8');
    writeFileSync(template, `\uFEFF${JSON.stringify(['用例编号', '用例名称'])}`, 'utf8');

    runCli('src/converter.ts', ['-i', input, '-o', output, '-f', 'excel', '--template', template]);

    const result = readFileSync(output, 'utf8');
    assert.match(result, /用例编号,用例名称/);
    assert.match(result, /TC_TEMPLATE_001,正常登录/);
  });
});

test('Markdown table conversion preserves literal backslashes', () => {
  withTempDir(dir => {
    const input = join(dir, 'cases.md');
    const output = join(dir, 'out.md');
    writeFileSync(input, [
      '| 用例编号 | 模块 | 用例标题 | 优先级 | 前置条件 | 测试步骤 | 预期结果 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      '| TC_PATH_001 | 文件 | Windows路径 | P1 | C:\\Users\\demo | 输入路径 C:\\tmp\\a.txt | 保存成功 |',
    ].join('\n'), 'utf8');

    runCli('src/converter.ts', ['-i', input, '-o', output, '-f', 'table']);

    const result = readFileSync(output, 'utf8');
    assert.match(result, /C:\\Users\\demo/);
    assert.match(result, /C:\\tmp\\a\.txt/);
  });
});

test('generator accepts OpenAPI JSON with UTF-8 BOM', () => {
  withTempDir(dir => {
    const input = join(dir, 'openapi.json');
    const output = join(dir, 'api-cases.md');
    writeFileSync(input, `\uFEFF${JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Demo API', version: '1.0.0' },
      paths: {
        '/users/{id}': {
          get: {
            summary: '查询用户',
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    })}`, 'utf8');

    runCli('src/generator.ts', ['-i', input, '-o', output]);

    const result = readFileSync(output, 'utf8');
    assert.match(result, /查询用户/);
    assert.match(result, /id为空/);
  });
});

test('generator includes OpenAPI path-level parameters', () => {
  withTempDir(dir => {
    const input = join(dir, 'openapi.json');
    const output = join(dir, 'api-cases.md');
    writeFileSync(input, JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Path Param Demo', version: '1.0.0' },
      paths: {
        '/search': {
          parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }],
          get: { summary: '搜索', responses: { 200: { description: 'ok' } } },
        },
      },
    }), 'utf8');

    runCli('src/generator.ts', ['-i', input, '-o', output]);

    const result = readFileSync(output, 'utf8');
    assert.match(result, /设置q\(query\)/);
    assert.match(result, /q为空/);
  });
});

test('generator normalizes Postman raw URL objects and extracts raw query params', () => {
  withTempDir(dir => {
    const input = join(dir, 'postman.json');
    const output = join(dir, 'postman-cases.md');
    writeFileSync(input, JSON.stringify({
      info: { name: 'Demo' },
      item: [{
        name: '列表',
        request: {
          method: 'GET',
          url: { raw: 'https://api.example.com/users?active=true' },
        },
      }],
    }), 'utf8');

    runCli('src/generator.ts', ['-i', input, '-o', output]);

    const result = readFileSync(output, 'utf8');
    assert.doesNotMatch(result, /\/https:\/\/api\.example\.com/);
    assert.match(result, /\| GET \| \/users \|/);
    assert.match(result, /设置active\(query\)/);
    assert.match(result, /active类型或格式错误/);
  });
});
