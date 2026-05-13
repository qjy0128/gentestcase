#!/usr/bin/env node
import { parseArgs } from 'util';
import { readFileSync, writeFileSync } from 'fs';
import { parse as parseYaml } from 'yaml';
import type { ApiTestCase } from './types.js';
import { stripBom } from './text.js';

interface OpenApiDoc {
  info?: { title?: string };
  paths?: Record<string, OpenApiPathItem>;
  components?: { schemas?: Record<string, JsonSchema> };
}

interface OpenApiPathItem {
  parameters?: OpenApiParam[];
  [method: string]: OpenApiEndpoint | OpenApiParam[] | undefined;
}

interface OpenApiEndpoint {
  summary?: string;
  operationId?: string;
  parameters?: OpenApiParam[];
  requestBody?: { content?: Record<string, { schema?: JsonSchema | { $ref?: string } }> };
  responses?: Record<string, { description?: string }>;
}

interface OpenApiParam {
  name?: string;
  in?: string;
  required?: boolean;
  schema?: JsonSchema;
  description?: string;
}

interface JsonSchema {
  type?: string;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  format?: string;
  $ref?: string;
  allOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
}

interface EndpointInfo {
  path: string;
  method: ApiTestCase['method'];
  name: string;
  params: OpenApiParam[];
  bodyFields: OpenApiParam[];
  responses?: Record<string, { description?: string }>;
}

function main(): void {
  try {
    const { values } = parseArgs({
      options: {
        input: { type: 'string', short: 'i', required: true },
        output: { type: 'string', short: 'o' },
      },
    });

    if (!values.input) {
      console.error('错误: 必须指定 --input 参数');
      console.error('用法: npx tsx src/generator.ts --input <文件> [--output <输出文件>]');
      process.exit(1);
    }

    const inputPath = values.input as string;
    const content = readFileSync(inputPath, 'utf-8');
    const parsed = parseDocument(content, inputPath);
    const endpoints = parseEndpoints(parsed);
    const cases = generateCases(endpoints);
    const title = inferTitle(parsed);
    const outPath = values.output || `${sanitizeFilename(title)}.md`;
    writeFileSync(outPath, toMarkdown(cases), 'utf-8');
    console.log(`✓ 已生成 ${cases.length} 条用例到 ${outPath}`);
  } catch (error) {
    console.error(`错误: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

function parseEndpoints(data: unknown): EndpointInfo[] {
  if (isPostmanCollection(data)) return parsePostmanEndpoints(data);
  if (isOpenApiDoc(data)) return parseOpenApiEndpoints(data);
  throw new Error('不支持的接口文档格式，请提供 OpenAPI/Swagger JSON/YAML 或 Postman Collection JSON');
}

function parseDocument(content: string, inputPath: string): unknown {
  try {
    const normalized = stripBom(content);
    if (/\.ya?ml$/i.test(inputPath)) return parseYaml(normalized);
    return JSON.parse(normalized);
  } catch (error) {
    throw new Error(`接口文档解析失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function inferTitle(data: unknown): string {
  if (isOpenApiDoc(data)) return data.info?.title || 'API测试用例';
  if (isPostmanCollection(data)) return isRecord(data.info) ? text(data.info.name) || 'Postman接口测试用例' : 'Postman接口测试用例';
  return 'API测试用例';
}

function parseOpenApiEndpoints(doc: OpenApiDoc): EndpointInfo[] {
  const schemas = doc.components?.schemas || {};
  return Object.entries(doc.paths || {}).flatMap(([path, pathItem]) => {
    const pathLevelParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];
    const implicitPathParams = pathParams(path);

    return Object.entries(pathItem)
      .filter(([method, endpoint]) => isHttpMethod(method) && isRecord(endpoint))
      .map(([method, endpointValue]) => {
        const endpoint = endpointValue as OpenApiEndpoint;
        const resolvedBody = resolveRequestBody(endpoint.requestBody, schemas);
        return {
          path,
          method: method.toUpperCase() as ApiTestCase['method'],
          name: endpoint.summary || endpoint.operationId || `${method.toUpperCase()} ${path}`,
          params: mergePathAndOperationParams([...implicitPathParams, ...pathLevelParams], endpoint.parameters || []),
          bodyFields: extractBodyFields(resolvedBody),
          responses: endpoint.responses,
        };
      });
  });
}

function resolveRequestBody(
  requestBody: OpenApiEndpoint['requestBody'],
  schemas: Record<string, JsonSchema>,
): OpenApiEndpoint['requestBody'] {
  if (!requestBody) return undefined;
  const content = requestBody.content;
  if (!content) return requestBody;

  const resolvedContent: Record<string, { schema?: JsonSchema }> = {};
  for (const [mediaType, part] of Object.entries(content)) {
    if (!part.schema) { resolvedContent[mediaType] = part; continue; }
    const s = part.schema as JsonSchema;
    if ('$ref' in s && s.$ref) {
      const resolved = resolveRef(s.$ref, schemas, new Set<string>());
      resolvedContent[mediaType] = { schema: resolved };
    } else if (typeof s === 'object') {
      resolvedContent[mediaType] = { schema: resolveSchema(s, schemas, new Set<string>()) };
    } else {
      resolvedContent[mediaType] = part;
    }
  }
  return { ...requestBody, content: resolvedContent };
}

function resolveRef($ref: string, schemas: Record<string, JsonSchema>, seen: Set<string>): JsonSchema {
  if (seen.has($ref)) return { type: 'object' };
  seen.add($ref);
  const match = $ref.match(/^#\/components\/schemas\/(.+)$/);
  if (!match) return { type: 'object' };
  const name = match[1];
  const schema = schemas[name];
  if (!schema) return { type: 'object' };
  return resolveSchema(schema, schemas, seen);
}

function resolveSchema(schema: JsonSchema, schemas: Record<string, JsonSchema>, seen: Set<string>): JsonSchema {
  if (schema.$ref) return resolveRef(schema.$ref, schemas, new Set(seen));
  if (schema.allOf) return mergeSchemas(schema.allOf.map(s => resolveSchema(s, schemas, new Set(seen))), schemas, seen);
  if (schema.anyOf) return schema.anyOf.length > 0 ? resolveSchema(schema.anyOf[0], schemas, new Set(seen)) : { type: 'object' };
  if (schema.oneOf) return schema.oneOf.length > 0 ? resolveSchema(schema.oneOf[0], schemas, new Set(seen)) : { type: 'object' };
  if (schema.properties) {
    return {
      ...schema,
      properties: Object.fromEntries(
        Object.entries(schema.properties).map(([k, v]) => [k, resolveSchema(v, schemas, new Set(seen))]),
      ),
    };
  }
  return schema;
}

function mergeSchemas(parts: JsonSchema[], schemas: Record<string, JsonSchema>, seen: Set<string>): JsonSchema {
  const merged: JsonSchema = { type: 'object' };
  for (const part of parts) {
    const resolved = resolveSchema(part, schemas, seen);
    if (resolved.properties) {
      merged.properties = { ...(merged.properties || {}), ...resolved.properties };
    }
    if (resolved.required) {
      merged.required = [...(merged.required || []), ...resolved.required];
    }
  }
  return merged;
}

function pathParams(path: string): OpenApiParam[] {
  const params: OpenApiParam[] = [];
  const re = /\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(path)) !== null) {
    params.push({ name: m[1], in: 'path', required: true, schema: { type: 'string' } });
  }
  return params;
}

function mergePathAndOperationParams(pathParams: OpenApiParam[], opParams: OpenApiParam[]): OpenApiParam[] {
  const byLocationAndName = new Map<string, OpenApiParam>();
  for (const p of pathParams) byLocationAndName.set(paramKey(p), p);
  for (const p of opParams) {
    const key = paramKey(p);
    if (!byLocationAndName.has(key)) byLocationAndName.set(key, p);
  }
  return [...byLocationAndName.values()];
}

function paramKey(param: OpenApiParam): string {
  return `${param.in || 'query'}:${param.name || ''}`;
}

function parsePostmanEndpoints(collection: Record<string, unknown>): EndpointInfo[] {
  return flattenPostmanItems(collection.item).map(item => {
    const request = item.request as Record<string, unknown>;
    const method = text(request.method).toUpperCase();
    const url = request.url;
    return {
      path: postmanUrlPath(url),
      method: isHttpMethod(method) ? method as ApiTestCase['method'] : 'GET',
      name: text(item.name) || `${method} ${postmanUrlPath(url)}`,
      params: postmanQueryParams(url),
      bodyFields: postmanBodyFields(request.body),
      responses: { '200': { description: '请求成功' } },
    };
  });
}

function generateCases(endpoints: EndpointInfo[]): ApiTestCase[] {
  let seq = 1;
  const cases: ApiTestCase[] = [];

  for (const endpoint of endpoints) {
    const module = extractModule(endpoint.path);
    const allParams = [...endpoint.params, ...endpoint.bodyFields];
    const requiredParams = allParams.filter(p => p.required);

    cases.push(createCase(seq++, endpoint, module, endpoint.name, 'P0', buildSteps(endpoint, allParams), '返回成功状态码，响应结构和业务字段正确', successStatusCode(endpoint), successResponse(endpoint)));

    for (const param of requiredParams) {
      cases.push(createCase(
        seq++,
        endpoint,
        module,
        `${endpoint.name} - ${param.name}为空`,
        'P1',
        [`构造请求，${param.name}为空`, `发送${endpoint.method}请求到${endpoint.path}`],
        `返回4xx错误，提示${param.name}不能为空或参数非法`,
        400,
        `{"code": 400, "msg": "${param.name}不能为空"}`,
      ));
    }

    for (const param of allParams) {
      cases.push(createCase(
        seq++,
        endpoint,
        module,
        `${endpoint.name} - ${param.name}类型或格式错误`,
        'P1',
        [`构造请求，${param.name}传入非法${schemaLabel(param.schema)}`, `发送${endpoint.method}请求`],
        '返回4xx错误，错误信息明确',
        400,
        '{"code": 400, "msg": "参数格式错误"}',
      ));

      if (hasBoundary(param.schema)) {
        cases.push(createCase(
          seq++,
          endpoint,
          module,
          `${endpoint.name} - ${param.name}边界值校验`,
          'P2',
          [`构造${param.name}的最小值、最大值、边界外数据`, `发送${endpoint.method}请求`],
          '边界内通过，边界外返回明确错误',
          400,
          '{"code": 400, "msg": "参数超出范围"}',
        ));
      }

      if (param.schema?.enum) {
        cases.push(createCase(
          seq++,
          endpoint,
          module,
          `${endpoint.name} - ${param.name}枚举值越界`,
          'P1',
          [`设置${param.name}为枚举值之外的值`, `发送${endpoint.method}请求`],
          '返回4xx错误，拒绝非法枚举值',
          400,
          '{"code": 400, "msg": "非法枚举值"}',
        ));
      }
    }

    cases.push(createCase(
      seq++,
      endpoint,
      module,
      `${endpoint.name} - 未授权访问`,
      'P1',
      ['不携带认证信息或携带无效token', `发送${endpoint.method}请求到${endpoint.path}`],
      '返回401或业务未授权错误，不泄露敏感信息',
      401,
      '{"code": 401, "msg": "unauthorized"}',
    ));
  }

  return cases;
}

function createCase(seq: number, endpoint: EndpointInfo, module: string, title: string, priority: ApiTestCase['priority'], steps: string[], expected: string, statusCode: number, response: string): ApiTestCase {
  return {
    id: `TC_API_${String(seq).padStart(3, '0')}`,
    module,
    title,
    priority,
    apiName: endpoint.name,
    method: endpoint.method,
    path: endpoint.path,
    precondition: '服务正常运行',
    steps,
    expected,
    statusCode,
    expectedResponse: response,
    testType: '接口测试',
  };
}

function extractBodyFields(requestBody: OpenApiEndpoint['requestBody']): OpenApiParam[] {
  const raw = requestBody?.content?.['application/json']?.schema
    || Object.values(requestBody?.content || {})[0]?.schema;
  if (!raw || typeof raw !== 'object') return [];
  const schema = raw as JsonSchema;
  if (!schema.properties) return [];
  const required = new Set(schema.required || []);
  return Object.entries(schema.properties).map(([name, fieldSchema]) => ({
    name,
    in: 'body',
    required: required.has(name),
    schema: fieldSchema,
  }));
}

function buildSteps(endpoint: EndpointInfo, params: OpenApiParam[]): string[] {
  return [
    '构造合法请求',
    ...params.map(param => `设置${param.name || '参数'}(${param.in || 'body'})`),
    `发送${endpoint.method}请求到${endpoint.path}`,
    '校验状态码、响应体和关键业务字段',
  ];
}

function flattenPostmanItems(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!isRecord(item)) return [];
    if (isRecord(item.request)) return [item];
    return flattenPostmanItems(item.item);
  });
}

function postmanUrlPath(value: unknown): string {
  if (typeof value === 'string') {
    return pathFromRawUrl(value);
  }
  if (isRecord(value)) {
    if (Array.isArray(value.path)) {
      const path = value.path.map(text).filter(Boolean).join('/');
      return path ? `/${path.replace(/^\/+/, '')}` : '/';
    }
    const raw = text(value.raw);
    if (raw) return pathFromRawUrl(raw);
  }
  return '/';
}

function postmanQueryParams(value: unknown): OpenApiParam[] {
  const params: OpenApiParam[] = [];
  if (typeof value === 'string') {
    params.push(...queryParamsFromRawUrl(value));
  }
  if (isRecord(value)) {
    if (Array.isArray(value.query)) {
      params.push(...value.query.filter(isRecord).map(query => ({
        name: text(query.key),
        in: 'query',
        required: false,
        schema: { type: 'string' },
      })));
    }
    const raw = text(value.raw);
    if (raw) params.push(...queryParamsFromRawUrl(raw));
  }
  return uniqueParams(params);
}

function pathFromRawUrl(raw: string): string {
  try {
    return new URL(raw).pathname || '/';
  } catch {
    const path = raw.split('?')[0] || '/';
    return path.startsWith('/') ? path : `/${path}`;
  }
}

function queryParamsFromRawUrl(raw: string): OpenApiParam[] {
  const query = rawQuery(raw);
  if (!query) return [];
  return [...new URLSearchParams(query).keys()].map(name => ({
    name,
    in: 'query',
    required: false,
    schema: { type: 'string' },
  }));
}

function rawQuery(raw: string): string {
  try {
    return new URL(raw).search.slice(1);
  } catch {
    const queryStart = raw.indexOf('?');
    if (queryStart === -1) return '';
    const hashStart = raw.indexOf('#', queryStart);
    return raw.slice(queryStart + 1, hashStart === -1 ? undefined : hashStart);
  }
}

function uniqueParams(params: OpenApiParam[]): OpenApiParam[] {
  const byLocationAndName = new Map<string, OpenApiParam>();
  for (const param of params) {
    if (!param.name) continue;
    byLocationAndName.set(paramKey(param), param);
  }
  return [...byLocationAndName.values()];
}

function postmanBodyFields(value: unknown): OpenApiParam[] {
  if (!isRecord(value)) return [];

  // Handle raw JSON body
  const raw = text(value.raw);
  if (raw) {
    try {
      const body = JSON.parse(raw) as unknown;
      if (isRecord(body)) {
        return Object.keys(body).map(name => ({
          name,
          in: 'body',
          required: true,
          schema: { type: String(typeof body[name]) },
        }));
      }
    } catch {
      return [{ name: 'body', in: 'body', required: true, schema: { type: 'string' } }];
    }
  }

  // Handle formdata mode
  if (Array.isArray(value.formdata)) {
    return value.formdata.filter(isRecord).map(item => ({
      name: text(item.key),
      in: 'formdata',
      required: item.disabled !== true,
      schema: { type: String(item.type || 'string') },
    }));
  }

  // Handle urlencoded mode
  if (Array.isArray(value.urlencoded)) {
    return value.urlencoded.filter(isRecord).map(item => ({
      name: text(item.key),
      in: 'urlencoded',
      required: item.disabled !== true,
      schema: { type: 'string' },
    }));
  }

  return [];
}

function toMarkdown(cases: ApiTestCase[]): string {
  const headers = ['用例编号', '接口名称', '请求方法', '路径', '用例标题', '优先级', '测试步骤', '预期状态码', '预期响应'];
  const rows = cases.map(tc => [
    tc.id,
    tc.apiName,
    tc.method,
    tc.path,
    tc.title,
    tc.priority,
    Array.isArray(tc.steps) ? tc.steps.join('; ') : tc.steps,
    String(tc.statusCode),
    tc.expectedResponse,
  ].map(escapeCell));

  return [
    '# API测试用例\n',
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function successStatusCode(endpoint: EndpointInfo): number {
  const keys = Object.keys(endpoint.responses || {});
  if (keys.includes('201')) return 201;
  if (keys.includes('200')) return 200;
  if (keys.includes('202')) return 202;
  if (keys.includes('204')) return 204;
  return 200;
}

function successResponse(endpoint: EndpointInfo): string {
  const response = endpoint.responses?.['200']
    || endpoint.responses?.['201']
    || endpoint.responses?.['202']
    || endpoint.responses?.['204'];
  return response?.description || '{"code": 0, "message": "success"}';
}

function extractModule(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return parts[0] || '通用模块';
}

function schemaLabel(schema: JsonSchema | undefined): string {
  if (!schema) return '参数';
  if (schema.enum) return '枚举值';
  return schema.format || schema.type || '参数';
}

function hasBoundary(schema: JsonSchema | undefined): boolean {
  if (!schema) return false;
  return [schema.minLength, schema.maxLength, schema.minimum, schema.maximum].some(value => value !== undefined) || schema.type === 'array';
}

function sanitizeFilename(value: string): string {
  const sanitized = value.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return sanitized || 'API测试用例';
}

function isOpenApiDoc(value: unknown): value is OpenApiDoc {
  return isRecord(value) && isRecord(value.paths);
}

function isPostmanCollection(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && isRecord(value.info) && Array.isArray(value.item);
}

function isHttpMethod(value: string): value is ApiTestCase['method'] | Lowercase<ApiTestCase['method']> {
  return ['get', 'post', 'put', 'delete', 'patch', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
}

function escapeCell(value: string): string {
  return htmlEscape(value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>'));
}

function htmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

main();
