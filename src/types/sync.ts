export type NavSection =
  | 'datasources'
  | 'modules_apis'
  | 'sync_rules'
  | 'sync_tasks'
  | 'field_mapping'
  | 'execution_logs';

export type IntegrationMode = 'table_mapping' | 'sql_query' | 'api_http';

export type DataSourceCategory = 'database' | 'api';

export type DbEngine = 'MySQL' | 'PostgreSQL' | 'Oracle' | 'SQLServer' | 'Dameng';

export type ApiProtocol = 'HTTPS' | 'HTTP';

export type ApiAuthType = 'none' | 'bearer' | 'api_key' | 'basic' | 'oauth2' | 'hmac';

export type HmacAlgorithm = 'HMAC-SHA256' | 'HMAC-MD5';

export interface TableColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  isPrimaryKey?: boolean;
  comment: string;
}

export interface SourceTableSchema {
  tableName: string;
  comment: string;
  rowEstimate: number;
  columns: TableColumnSchema[];
}

export interface DataSource {
  id: string;
  name: string;
  code: string;
  category: DataSourceCategory;
  dataOrigin: string;
  // Database fields
  dbEngine?: DbEngine;
  host?: string;
  port?: number;
  databaseName?: string;
  schemaName?: string;
  username?: string;
  passwordMask?: string;
  useSsl?: boolean;
  charset?: string;
  maxPoolSize?: number;
  serverVersion?: string;
  databases?: Array<{
    name: string;
    tables: SourceTableSchema[];
  }>;
  // API fields
  protocol?: ApiProtocol;
  baseUrl?: string;
  authType?: ApiAuthType;
  authHeaderKey?: string;
  authCredentialMask?: string;
  // OAuth2 fields
  oauthTokenUrl?: string;
  oauthClientId?: string;
  oauthClientSecretMask?: string;
  oauthScope?: string;
  // HMAC fields
  hmacAppKey?: string;
  hmacAppSecretMask?: string;
  hmacAlgorithm?: HmacAlgorithm;
  verifyTls?: boolean;
  defaultHeaders?: Array<{ key: string; value: string }>;
  // Shared fields
  timeoutMs: number;
  environment: '生产环境' | '预发环境' | '测试环境';
  status: 'online' | 'offline' | 'error';
  lastTestedAt: string;
  lastLatencyMs: number;
  description: string;
  createdAt: string;
  updatedBy: string;
  // Available tables (for database) or discovered endpoints (for api)
  tables?: SourceTableSchema[];
  sampleEndpoints?: Array<{
    method: 'GET' | 'POST' | 'PUT';
    path: string;
    summary: string;
    dataPath: string;
    sampleFields: Array<{ path: string; type: string; sample: string }>;
  }>;
}

export interface TargetField {
  id: string;
  name: string;
  label: string;
  type: 'VARCHAR' | 'BIGINT' | 'DECIMAL' | 'DATETIME' | 'BOOLEAN' | 'JSON' | 'INT';
  required: boolean;
  isPrimaryKey?: boolean;
  description: string;
}

export interface ModuleApiEndpoint {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  protocol: ApiProtocol;
  path: string;
  direction: '数据写入接口' | '数据查询接口' | '事件回调 Webhook';
  authMode: 'OAuth2 Bearer' | 'API Key + HMAC' | '内网免鉴权';
  rateLimitQps: number;
  idempotentKey: string;
  status: 'active' | 'deprecated';
  description: string;
}

export interface BusinessModule {
  id: string;
  name: string;
  code: string;
  owner: string;
  targetTable: string;
  category: string;
  description: string;
  status: 'active' | 'maintenance';
  fields: TargetField[];
  endpoints: ModuleApiEndpoint[];
}

export type TransformType =
  | 'direct'
  | 'trim'
  | 'date_format'
  | 'dict_map'
  | 'unit_scale'
  | 'mask_sensitive'
  | 'default_fallback'
  | 'expression';

export interface FieldMappingItem {
  id: string;
  sourceField: string;
  sourceType: string;
  targetField: string;
  targetType: string;
  transformType: TransformType;
  transformRuleText: string;
  isPrimaryKey: boolean;
  nullable: boolean;
  defaultValue: string;
}

export type ScheduleType = 'cron' | 'interval' | 'manual' | 'webhook';

export type SyncWriteMode = 'full_overwrite' | 'incremental_append' | 'incremental_upsert' | 'soft_delete';

export type ConflictPolicy = 'overwrite' | 'skip' | 'abort';

export interface SyncRule {
  id: string;
  name: string;
  code: string;
  scheduleType: ScheduleType;
  cronExpression: string;
  scheduleSummary: string;
  syncMode: SyncWriteMode;
  conflictPolicy: ConflictPolicy;
  batchSize: number;
  timeoutSec: number;
  retryCount: number;
  retryIntervalSec: number;
  dirtyThresholdCount: number;
  alertChannels?: string[];
  enabled: boolean;
  description: string;
  updatedAt: string;
}

export interface TableRowMappingSpec {
  sourceTable: string;
  selected: boolean;
  targetTable: string;
  keyMappingMode: 'default' | 'custom';
  keyColumns: string[];
  fieldMappingMode: 'default' | 'custom';
  customFieldPairs?: Array<{ source: string; target: string; enabled: boolean }>;
}

export interface TableMappingConfig {
  sourceDatabase?: string;
  targetSourceId?: string;
  targetDatabase?: string;
  sourceTable: string;
  incrementalColumn: string;
  whereFilter: string;
  primaryKey: string;
  deployMode?: 'preview' | 'deploy';
  tableMappings?: TableRowMappingSpec[];
  options?: {
    insertRecords: boolean;
    updateRecords: boolean;
    deleteRecords: boolean;
    useTransaction: boolean;
    continueOnError: boolean;
  };
}

export interface SqlQueryConfig {
  sql: string;
  params: Array<{ key: string; value: string; description: string }>;
  watermarkColumn?: string;
  fetchSize: number;
  outputColumns: Array<{ name: string; type: string }>;
}

export interface ApiIntegrationConfig {
  protocol: ApiProtocol;
  method: 'GET' | 'POST' | 'PUT';
  endpointPath: string;
  queryParams: Array<{ key: string; value: string }>;
  headers: Array<{ key: string; value: string }>;
  requestBody: string;
  paginationType: 'none' | 'page_size' | 'offset_limit' | 'cursor';
  pageParamName: string;
  sizeParamName: string;
  pageSize: number;
  dataJsonPath: string;
  successCondition?: string;
  extractedFields: Array<{ path: string; type: string; sample: string }>;
}

export interface SyncTask {
  id: string;
  name: string;
  code: string;
  integrationMode: IntegrationMode;
  sourceId: string;
  targetModuleId: string;
  ruleId: string;
  enabled: boolean;
  failureNotifyTarget?: string;
  tableConfig?: TableMappingConfig;
  sqlConfig?: SqlQueryConfig;
  apiConfig?: ApiIntegrationConfig;
  fieldMappings: FieldMappingItem[];
  lastRunAt: string;
  lastStatus: 'success' | 'partial' | 'failed' | 'running' | 'never';
  lastDurationMs: number;
  lastRowCount: number;
  totalSyncedRows: number;
  owner: string;
  description: string;
}

export interface ExecutionStep {
  name: string;
  status: 'success' | 'warning' | 'failed';
  durationMs: number;
  detail: string;
}

export interface DirtyRowSample {
  rowIndex: number;
  primaryKeyValue: string;
  fieldName: string;
  reason: string;
  rawPayload: string;
}

export interface ExecutionRecord {
  id: string;
  taskId: string;
  taskName: string;
  integrationMode: IntegrationMode;
  sourceName: string;
  targetModuleName: string;
  triggerType: '定时调度' | '手动触发' | '接口回调' | '失败重试';
  status: 'success' | 'partial' | 'failed' | 'running';
  startTime: string;
  durationMs: number;
  readCount: number;
  insertCount: number;
  updateCount: number;
  dirtyCount: number;
  checkpoint: string;
  steps: ExecutionStep[];
  logs: string[];
  dirtySamples: DirtyRowSample[];
}
