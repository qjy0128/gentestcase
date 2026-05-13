# TestcaseCrafter

一键生成测试用例工具 — 作为 Claude Code skill 生成测试用例，并提供 CLI 完成常用文本格式转换与接口规范解析。

## 功能特点

### 输入支持

| 类型 | 格式 |
|------|------|
| Skill 输入 | PRD文本、接口说明、设计截图、可访问在线文档 |
| CLI 用例输入 | Markdown表格、飞书列表Markdown、JSON用例 |
| CLI 接口规范 | OpenAPI/Swagger (.json, .yaml), Postman Collection (.json) |

### 输出支持

| 格式 | 说明 |
|------|------|
| Markdown表格 | 导入测试管理系统（Jira、禅道等） |
| Excel兼容CSV | 可用Excel直接打开，也便于平台导入 |
| 飞书思维导图 | 直接粘贴到飞书思维笔记 |
| XMind | 生成可打开的 .xmind 文件 |

### 测试类型

- 功能测试用例
- 接口测试用例
- 性能测试用例
- 自动化测试用例
- UI测试用例

## 快速开始

### 根据文档生成用例

```
请根据这份PRD生成测试用例，输出飞书格式
[上传 PRD.docx]
```

### 根据接口文档生成

```
根据这个Swagger文档生成接口测试用例
[上传 swagger.json]
```

### 格式转换

```
把这个测试用例转成飞书思维导图格式
[粘贴测试用例]
```

## 工具脚本

### 安装依赖

```bash
npm install
```

### 格式转换

```bash
# 表格 → 飞书
npx tsx src/converter.ts -i cases.md -o feishu.md -f feishu

# 表格 → XMind 文件
npx tsx src/converter.ts -i cases.md -o cases.xmind -f xmind

# 表格 → Excel 兼容 CSV
npx tsx src/converter.ts -i cases.md -o cases.csv -f excel

# 使用 JSON 模板指定 Excel 列映射
npx tsx src/converter.ts -i cases.md -o cases.csv -f excel --template excel-template.json

# 飞书 → 表格
npx tsx src/converter.ts -i feishu.md -o cases.md -f table
```

### Excel 模板

`--template` 接收 JSON 文件，支持两种写法：

```json
["用例编号", "用例名称", "优先级", "测试步骤", "预期结果"]
```

或自定义平台列名到字段名的映射：

```json
{
  "Case ID": "id",
  "Summary": "title",
  "Priority": "priority",
  "Steps": "steps",
  "Expected": "expected"
}
```

支持字段：`id`、`module`、`title`、`priority`、`precondition`、`steps`、`expected`、`testData`、`testType`、`autoMark`、`autoDifficulty`、`relatedReq`、`remark`、`actualResult`。

### CLI 路径说明

CLI 会按传入的 `--input`、`--output`、`--template` 路径读取或写入本地文件。请只在可信工作目录中运行，不要把来自不可信来源的路径直接交给脚本，避免覆盖非预期文件。

### Swagger生成用例

```bash
# OpenAPI / Swagger JSON
npx tsx src/generator.ts -i swagger.json -o cases.md

# OpenAPI YAML
npx tsx src/generator.ts -i openapi.yaml -o cases.md

# Postman Collection
npx tsx src/generator.ts -i postman_collection.json -o cases.md
```

## 目录结构

```
TestcaseCrafter/
├── SKILL.md                      # 技能说明
├── README.md                     # 本文件
├── package.json                  # Node.js配置
├── references/                   # 参考标准
│   ├── testcase-standard.md     # 测试用例标准
│   ├── feishu-format.md        # 飞书格式规范
│   └── xmind-format.md         # XMind格式规范
├── src/                         # 工具脚本
│   ├── types.ts                # 类型定义
│   ├── converter.ts            # 格式转换器
│   ├── formatters.ts           # Markdown/飞书格式化
│   ├── parsers.ts              # 输入解析器
│   ├── xmind.ts                # XMind文件打包
│   ├── excel.ts                # Excel兼容CSV导出
│   └── generator.ts            # 用例生成器
└── templates/                   # 模板文件
    ├── table-template.md        # 表格模板
    └── mindmap-template.md      # 思维导图模板
```

## 版本

- **版本**: 2.0.0
- **更新日期**: 2026-05-12
