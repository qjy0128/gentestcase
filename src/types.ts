export interface TestCase {
  id: string;
  module: string;
  title: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  precondition: string | string[];
  steps: string | string[];
  expected: string | string[];
  testData?: string;
  testType?: '功能测试' | '接口测试' | '性能测试' | '自动化测试' | 'UI测试';
  autoMark?: boolean;
  autoDifficulty?: '低' | '中' | '高';
  relatedReq?: string;
  remark?: string;
}

export interface ApiTestCase extends TestCase {
  apiName: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  headers?: Record<string, string>;
  params?: string;
  statusCode: number;
  expectedResponse: string;
}

export interface PerformanceTestCase extends TestCase {
  scenario: string;
  concurrentUsers: number;
  duration: string;
  throughputTarget: string;
  responseTimeTarget: string;
  errorRateTarget: string;
}

export type OutputFormat = 'table' | 'feishu' | 'xmind' | 'excel';
export type InputFormat = 'table' | 'feishu' | 'json' | 'swagger' | 'postman';

export interface XmindTopic {
  id: string;
  title: string;
  labels?: string[];
  markers?: Array<{ markerId: string }>;
  children?: {
    attached: XmindTopic[];
  };
}

export interface XmindSheet {
  id: string;
  class: string;
  title: string;
  rootTopic: XmindTopic;
}
