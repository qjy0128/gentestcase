---
name: testcasecrafter
description: >
  一键生成测试用例工具 — 根据需求文档、接口定义、设计截图等素材，自动输出结构化、可执行的测试用例，并支持 Markdown、飞书思维导图、XMind 等多种导出格式。

  **核心能力**：
  - 多种输入：PRD文档、OpenAPI/Swagger、Postman、截图、在线文档
  - 多种输出：Markdown表格、飞书思维导图、XMind
  - 多种类型：功能测试、接口测试、性能测试、自动化测试

  **触发关键词**：
  "生成测试用例"、"测试用例思维导图"、"接口测试用例"、"PRD转测试用例"、
  "测试用例XMind"、"飞书思维导图"、"test case generation"
---

# TestcaseCrafter

一键生成测试用例 — 从需求到可执行用例的完整解决方案。

## 功能简介

作为 Claude Code skill 使用时，可根据 PRD、接口文档、设计稿等素材生成结构化、可执行的测试用例；配套 CLI 负责表格/飞书/JSON/OpenAPI/Postman 等文本格式的解析与导出。

### 核心能力

| 能力 | 说明 |
|------|------|
| **多格式输入** | Skill可理解 PRD/截图/在线文档；CLI支持 Markdown表格、飞书列表、JSON、OpenAPI/Swagger、Postman |
| **多格式输出** | Markdown表格、Excel兼容CSV、飞书思维导图、XMind文件 |
| **全类型覆盖** | 功能、接口、性能、自动化、UI测试 |
| **专业方法论** | 等价类、边界值、正反向、接口串联、性能指标、自动化评估 |
| **格式互转** | 表格↔飞书↔XMind↔Excel 互转 |

## 快速开始

### 场景一：文档生成用例

```
请根据这份PRD生成测试用例，输出飞书格式
[上传 PRD.docx]
```

### 场景二：接口文档生成用例

```
根据这个Swagger文档生成接口测试用例
[上传 swagger.json]
```

### 场景三：格式转换

```
把这个测试用例转成飞书思维导图格式
[粘贴测试用例]
```

---

## 输入格式

### Skill 输入

| 类型 | 说明 |
|------|------|
| PRD / 需求说明 | Claude 读取用户提供的文档内容后生成用例 |
| 接口说明 | Claude 根据接口字段、业务规则和错误码生成用例 |
| 设计截图 | Claude 根据可见 UI、状态和交互生成 UI 用例 |
| 在线文档 | 由 Claude Code 可访问的内容作为需求来源 |

### CLI 输入

| 格式 | 扩展名 | 说明 |
|------|--------|------|
| Markdown 表格 | .md | 标准测试用例表格 |
| 飞书列表 Markdown | .md | 纯列表结构的思维导图文本 |
| JSON 用例 | .json | testcases/cases 数组或单条用例 |

### 接口规范

| 格式 | 扩展名 | 说明 |
|------|--------|------|
| OpenAPI/Swagger | .json, .yaml | RESTful API定义 |
| Postman Collection | .json | Postman导出的接口集合 |

---

## 输出格式

### Markdown 表格

适用于导入测试管理系统（Jira、禅道、TestLink）或需要 Excel 格式的场景。

```markdown
| 用例编号 | 模块 | 用例标题 | 优先级 | 前置条件 | 测试步骤 | 预期结果 |
|---------|------|---------|-------|---------|---------|---------|
| TC001 | 登录模块 | 正常登录成功 | P0 | 用户已注册 | 1. 输入用户名 | 登录成功跳转首页 |
```

### 飞书思维导图

适用于团队使用飞书协作、需要可视化思维导图的场景。

**格式要求**：
- 纯列表结构（所有行以 `-` 开头）
- 2空格缩进
- 不使用 `##` 标题

```markdown
# 登录功能测试用例

- 功能测试
  - TC001-正常登录成功
    - 优先级
      - P0
    - 前置条件
      - 用户已注册账号
    - 执行步骤
      - 输入用户名
      - 输入密码
      - 点击登录
    - 预期结果
      - 登录成功
      - 跳转首页
```

### XMind 格式

适用于使用 XMind 工具、需要专业思维导图展示的场景。工具脚本会生成可打开的 `.xmind` 压缩包结构，包含 `content.json`、`manifest.json`、`metadata.json`。

### Excel 兼容格式

适用于需要交付 Excel 或导入测试管理系统的场景。工具脚本输出 UTF-8 BOM CSV，可直接用 Excel 打开，也可被多数测试平台识别。

---

## 测试用例结构

### 基础字段

| 字段 | 必填 | 说明 |
|------|------|------|
| 用例编号 | 是 | 唯一标识，格式：TC_模块_序号 |
| 模块 | 是 | 功能模块名称 |
| 用例标题 | 是 | 简洁描述测试点 |
| 优先级 | 是 | P0/P1/P2/P3 |
| 前置条件 | 是 | 执行前需满足的条件 |
| 测试步骤 | 是 | 详细操作步骤 |
| 预期结果 | 是 | 期望的系统行为 |

### 扩展字段

| 字段 | 说明 |
|------|------|
| 测试数据 | 具体的测试数据值 |
| 测试类型 | 功能/接口/性能/UI |
| 自动化标记 | 适合自动化(Y/N) |
| 关联需求 | 对应的需求编号 |

---

## 测试覆盖策略

### 等价类划分

将输入数据合理分组，每组选取代表性数据：

| 类型 | 说明 |
|------|------|
| 有效等价类 | 符合规则的数据 |
| 无效等价类 | 不符合规则的数据 |

**示例**（密码验证）：

| 等价类 | 示例 | 预期结果 |
|--------|------|---------|
| 有效-符合规则 | Test123456 | 通过 |
| 无效-太短 | Test12 | 提示密码太短 |
| 无效-太简单 | testtesttest | 提示强度不足 |
| 无效-含空格 | Test 1234 | 格式错误 |

### 边界值测试

| 类型 | 测试点 |
|------|--------|
| 数值边界 | 最小值、最大值、边界外 |
| 字符边界 | 空、单字符、超长 |
| 时间边界 | 最早、最晚、过期 |
| 数量边界 | 0、1、最大数量 |

### 正反向覆盖

| 类型 | 说明 |
|------|------|
| 正向测试 | 核心业务正常流程 |
| 反向测试 | 异常情况、错误处理 |

---

## 优先级定义

| 优先级 | 定义 | 建议占比 |
|--------|------|---------|
| P0 | 核心功能、主流程 | 10-15% |
| P1 | 重要功能、主流场景 | 25-30% |
| P2 | 一般功能、辅助流程 | 35-40% |
| P3 | 边缘功能、特殊场景 | 15-20% |

---

## 触发关键词

### 生成类

- "生成测试用例"、"创建测试用例"、"编写测试用例"
- "根据PRD生成"、"需求文档转测试用例"

### 转换类

- "转测试用例"、"导出测试用例"
- "格式转换"、"转成飞书格式"

### 输入类

- "接口文档"、"Swagger"、"OpenAPI"
- "PRD"、"产品需求"

### 输出类

- "表格"、"Excel" → Markdown表格
- "飞书"、"思维导图" → 飞书格式
- "XMind"、"xmind" → XMind格式

---

## 目录结构

```
testcasecrafter/
├── SKILL.md                           # 本技能说明
├── references/                        # 参考标准
│   ├── testcase-standard.md          # 测试用例编写标准
│   ├── feishu-format.md              # 飞书格式规范
│   └── xmind-format.md               # XMind格式规范
├── src/                               # 工具脚本
│   ├── converter.ts                   # 格式转换器
│   ├── parsers.ts                     # 表格/飞书/JSON解析器
│   ├── formatters.ts                  # Markdown/飞书格式化
│   ├── xmind.ts                       # XMind文件打包
│   ├── excel.ts                       # Excel兼容CSV导出
│   └── generator.ts                   # OpenAPI/Postman用例生成器
└── templates/                         # 模板文件
    ├── table-template.md              # 表格模板
    └── mindmap-template.md            # 思维导图模板
```

---

## 工具使用

### 格式转换

```bash
# 表格 → 飞书
npx tsx src/converter.ts --input cases.md --format feishu --output feishu.md

# 表格 → XMind文件
npx tsx src/converter.ts --input cases.md --format xmind --output cases.xmind

# 表格 → Excel兼容CSV
npx tsx src/converter.ts --input cases.md --format excel --output cases.csv

# 使用 JSON 模板指定 Excel 列映射
npx tsx src/converter.ts --input cases.md --format excel --output cases.csv --template excel-template.json

# 飞书 → 表格
npx tsx src/converter.ts --input feishu.md --format table --output cases.md
```

### Excel 模板

`--template` 接收 JSON 文件，可使用列名数组：

```json
["用例编号", "用例名称", "优先级", "测试步骤", "预期结果"]
```

也可使用平台列名到字段名的映射：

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

CLI 会按 `--input`、`--output`、`--template` 路径读取或写入本地文件。请只在可信工作目录中运行，不要把来自不可信来源的路径直接交给脚本，避免覆盖非预期文件。

### Swagger 生成用例

```bash
npx tsx src/generator.ts --input swagger.json --output cases.md
# 也支持 OpenAPI YAML 与 Postman Collection JSON
npx tsx src/generator.ts --input openapi.yaml --output api-cases.md
npx tsx src/generator.ts --input postman_collection.json --output postman-cases.md
```

---

## 版本信息

- **版本**: 2.0.0
- **名称**: testcasecrafter（原 TestcaseCrafter）
- **更新日期**: 2026-05-12
