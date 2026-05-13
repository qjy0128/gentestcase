import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import type { TestCase, XmindSheet, XmindTopic } from './types.js';

export function writeXmindFile(cases: TestCase[], outputPath: string, title: string): void {
  const workDir = mkdtempSync(join(tmpdir(), 'testcasecrafter-xmind-'));
  try {
    writeFileSync(join(workDir, 'content.json'), JSON.stringify([createSheet(cases, title)], null, 2), 'utf-8');
    writeFileSync(join(workDir, 'metadata.json'), JSON.stringify(createMetadata(), null, 2), 'utf-8');
    writeFileSync(join(workDir, 'manifest.json'), JSON.stringify(createManifest(), null, 2), 'utf-8');
    mkdirSync(join(workDir, 'Thumbnails'), { recursive: true });
    zipDirectory(workDir, outputPath);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function createSheet(cases: TestCase[], title: string): XmindSheet {
  return {
    id: 'sheet-root',
    class: 'sheet',
    title,
    rootTopic: {
      id: 'root-topic',
      title,
      children: {
        attached: Object.entries(groupByModule(cases)).map(([moduleName, moduleCases], index) => ({
          id: `module-${index}`,
          title: moduleName,
          children: {
            attached: moduleCases.map((tc, tcIndex) => createCaseTopic(tc, index, tcIndex)),
          },
        })),
      },
    },
  };
}

function createCaseTopic(tc: TestCase, moduleIndex: number, caseIndex: number): XmindTopic {
  return {
    id: `case-${moduleIndex}-${caseIndex}`,
    title: `${tc.id}-${tc.title}`,
    labels: [tc.priority, tc.testType || '测试用例'],
    markers: [{ markerId: priorityMarker(tc.priority) }],
    children: {
      attached: [
        attrTopic('优先级', tc.priority, moduleIndex, caseIndex, 'priority'),
        attrTopic('前置条件', toText(tc.precondition), moduleIndex, caseIndex, 'precondition'),
        attrTopic('测试步骤', toText(tc.steps), moduleIndex, caseIndex, 'steps'),
        attrTopic('测试数据', tc.testData || '无', moduleIndex, caseIndex, 'data'),
        attrTopic('预期结果', toText(tc.expected), moduleIndex, caseIndex, 'expected'),
      ],
    },
  };
}

function attrTopic(label: string, value: string, moduleIndex: number, caseIndex: number, key: string): XmindTopic {
  return {
    id: `attr-${moduleIndex}-${caseIndex}-${key}`,
    title: `${label}: ${value}`,
  };
}

function groupByModule(cases: TestCase[]): Record<string, TestCase[]> {
  return cases.reduce<Record<string, TestCase[]>>((acc, tc) => {
    const moduleName = tc.module || '功能测试';
    return {
      ...acc,
      [moduleName]: [...(acc[moduleName] || []), tc],
    };
  }, {});
}

function priorityMarker(priority: TestCase['priority']): string {
  const markers: Record<TestCase['priority'], string> = {
    P0: 'priority-1',
    P1: 'priority-2',
    P2: 'priority-3',
    P3: 'priority-4',
  };
  return markers[priority];
}

function toText(value: string | string[]): string {
  return Array.isArray(value) ? value.join('; ') : value;
}

function createMetadata(): Record<string, unknown> {
  return {
    creator: {
      name: 'testcasecrafter',
      version: '2.0.0',
    },
    created: new Date().toISOString(),
  };
}

function createManifest(): Record<string, unknown> {
  return {
    'file-entries': {
      'content.json': {},
      'metadata.json': {},
      'manifest.json': {},
      'Thumbnails/': {},
    },
  };
}

function zipDirectory(sourceDir: string, outputPath: string): void {
  if (process.platform === 'win32') {
    const zipPath = `${outputPath}.zip`;
    try {
      execFileSync('powershell.exe', [
        '-NoProfile',
        '-Command',
        '& { param($sourceDir, $zipPath) $items = Get-ChildItem -LiteralPath $sourceDir | ForEach-Object { $_.FullName }; Compress-Archive -LiteralPath $items -DestinationPath $zipPath -Force }',
        sourceDir,
        zipPath,
      ], { stdio: 'pipe' });
    } catch (err) {
      const msg = err instanceof Error && 'stderr' in err
        ? String((err as { stderr: Buffer }).stderr)
        : String(err);
      throw new Error(`XMind 压缩失败: ${msg}`);
    }
    try {
      copyFileSync(zipPath, outputPath);
    } finally {
      rmSync(zipPath, { force: true });
    }
    return;
  }

  try {
    execFileSync('zip', ['-qr', outputPath, '.'], {
      cwd: sourceDir,
      stdio: 'pipe',
    });
  } catch (err) {
    const msg = err instanceof Error && 'stderr' in err
      ? String((err as { stderr: Buffer }).stderr)
      : String(err);
    throw new Error(`XMind 压缩失败: ${msg}`);
  }
}
