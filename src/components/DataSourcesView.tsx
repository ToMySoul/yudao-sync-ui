import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Database,
  Globe,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiAuthType,
  ApiProtocol,
  DataSource,
  DataSourceCategory,
  DbEngine,
  HmacAlgorithm,
} from '../types/sync';

interface DataSourcesViewProps {
  dataSources: DataSource[];
  taskCountBySource: Record<string, number>;
  onSave: (ds: DataSource, isEdit: boolean) => void;
  onDelete: (id: string) => void;
  onTestConnection: (id: string) => Promise<{ ok: boolean; latencyMs: number; message: string }>;
  openCreateSignal: number;
}

type FilterTab = 'all' | 'database' | 'HTTPS' | 'HTTP';

const DB_ENGINES: DbEngine[] = ['MySQL', 'PostgreSQL', 'Oracle', 'SQLServer', 'Dameng'];
const DEFAULT_PORTS: Record<DbEngine, number> = {
  MySQL: 3306,
  PostgreSQL: 5432,
  Oracle: 1521,
  SQLServer: 1433,
  Dameng: 5236,
};

const AUTH_LABELS: Record<ApiAuthType, string> = {
  none: '无鉴权（内网专线）',
  bearer: 'Bearer Token',
  api_key: 'API Key（Header）',
  basic: 'Basic Auth',
  oauth2: 'OAuth 2.0',
  hmac: 'HMAC 签名',
};

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  dataSources,
  taskCountBySource,
  onSave,
  onDelete,
  onTestConnection,
  openCreateSignal,
}) => {
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [originFilter, setOriginFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formTesting, setFormTesting] = useState(false);
  const [formTestFeedback, setFormTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [inspectSourceId, setInspectSourceId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const inspectSource = useMemo(
    () => (inspectSourceId ? dataSources.find((d) => d.id === inspectSourceId) ?? null : null),
    [inspectSourceId, dataSources],
  );

  // Form state
  const [category, setCategory] = useState<DataSourceCategory>('database');
  const [dataOrigin, setDataOrigin] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [environment, setEnvironment] = useState<DataSource['environment']>('生产环境');
  const [description, setDescription] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(15000);
  // DB fields
  const [dbEngine, setDbEngine] = useState<DbEngine>('MySQL');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(3306);
  const [databaseName, setDatabaseName] = useState('');
  const [schemaName, setSchemaName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [useSsl, setUseSsl] = useState(true);
  const [maxPoolSize, setMaxPoolSize] = useState(16);
  // API fields
  const [protocol, setProtocol] = useState<ApiProtocol>('HTTPS');
  const [baseUrl, setBaseUrl] = useState('');
  const [authType, setAuthType] = useState<ApiAuthType>('bearer');
  const [authHeaderKey, setAuthHeaderKey] = useState('Authorization');
  const [authCredential, setAuthCredential] = useState('');
  const [oauthTokenUrl, setOauthTokenUrl] = useState('');
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [oauthScope, setOauthScope] = useState('');
  const [hmacAppKey, setHmacAppKey] = useState('');
  const [hmacAppSecret, setHmacAppSecret] = useState('');
  const [hmacAlgorithm, setHmacAlgorithm] = useState<HmacAlgorithm>('HMAC-SHA256');
  const [verifyTls, setVerifyTls] = useState(true);
  const [headers, setHeaders] = useState<Array<{ key: string; value: string }>>([
    { key: 'Accept', value: 'application/json' },
  ]);

  const openCreateForm = React.useCallback(() => {
    setEditingId(null);
    setCategory('database');
    setDataOrigin('');
    setName('');
    setCode('');
    setEnvironment('生产环境');
    setDescription('');
    setTimeoutMs(15000);
    setDbEngine('MySQL');
    setHost('10.24.18.');
    setPort(3306);
    setDatabaseName('');
    setSchemaName('public');
    setUsername('sync_readonly');
    setPassword('');
    setUseSsl(true);
    setMaxPoolSize(16);
    setProtocol('HTTPS');
    setBaseUrl('https://api.example.internal/v1');
    setAuthType('bearer');
    setAuthHeaderKey('Authorization');
    setAuthCredential('');
    setOauthTokenUrl('');
    setOauthClientId('');
    setOauthClientSecret('');
    setOauthScope('');
    setHmacAppKey('');
    setHmacAppSecret('');
    setHmacAlgorithm('HMAC-SHA256');
    setVerifyTls(true);
    setHeaders([{ key: 'Accept', value: 'application/json' }]);
    setFormTestFeedback(null);
    setDrawerOpen(true);
  }, []);

  React.useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateForm();
    }
  }, [openCreateSignal, openCreateForm]);

  const openEditForm = (ds: DataSource) => {
    setEditingId(ds.id);
    setCategory(ds.category);
    setDataOrigin(ds.dataOrigin ?? '');
    setName(ds.name);
    setCode(ds.code);
    setEnvironment(ds.environment);
    setDescription(ds.description);
    setTimeoutMs(ds.timeoutMs);
    setDbEngine(ds.dbEngine ?? 'MySQL');
    setHost(ds.host ?? '');
    setPort(ds.port ?? 3306);
    setDatabaseName(ds.databaseName ?? '');
    setSchemaName(ds.schemaName ?? '');
    setUsername(ds.username ?? '');
    setPassword(ds.passwordMask ?? '••••••••');
    setUseSsl(Boolean(ds.useSsl));
    setMaxPoolSize(ds.maxPoolSize ?? 16);
    setProtocol(ds.protocol ?? 'HTTPS');
    setBaseUrl(ds.baseUrl ?? '');
    setAuthType(ds.authType ?? 'bearer');
    setAuthHeaderKey(ds.authHeaderKey ?? 'Authorization');
    setAuthCredential(ds.authCredentialMask ?? '');
    setOauthTokenUrl(ds.oauthTokenUrl ?? '');
    setOauthClientId(ds.oauthClientId ?? '');
    setOauthClientSecret(ds.oauthClientSecretMask ?? '');
    setOauthScope(ds.oauthScope ?? '');
    setHmacAppKey(ds.hmacAppKey ?? '');
    setHmacAppSecret(ds.hmacAppSecretMask ?? '');
    setHmacAlgorithm(ds.hmacAlgorithm ?? 'HMAC-SHA256');
    setVerifyTls(ds.verifyTls ?? true);
    setHeaders(ds.defaultHeaders?.length ? ds.defaultHeaders : [{ key: 'Accept', value: 'application/json' }]);
    setFormTestFeedback(null);
    setDrawerOpen(true);
  };

  const handleFormTestConnection = async () => {
    setFormTesting(true);
    setFormTestFeedback(null);
    await new Promise((r) => window.setTimeout(r, 380));
    const ok =
      category === 'database'
        ? Boolean(host.trim().length >= 4 && port > 0 && databaseName.trim())
        : Boolean(/^https?:\/\/.+/i.test(baseUrl.trim()));
    const ms = category === 'database' ? 16 + Math.floor(Math.random() * 24) : 32 + Math.floor(Math.random() * 48);
    setFormTestFeedback(
      ok
        ? { ok: true, text: `连通正常 · 耗时 ${ms}ms` }
        : {
            ok: false,
            text: category === 'database' ? '请检查主机、端口与数据库名' : '地址需以 http:// 或 https:// 开头',
          },
    );
    setFormTesting(false);
  };

  const handleProtocolChange = (nextProtocol: ApiProtocol) => {
    setProtocol(nextProtocol);
    setVerifyTls(nextProtocol === 'HTTPS');
    if (baseUrl.startsWith('http://') && nextProtocol === 'HTTPS') {
      setBaseUrl(baseUrl.replace(/^http:\/\//i, 'https://'));
    } else if (baseUrl.startsWith('https://') && nextProtocol === 'HTTP') {
      setBaseUrl(baseUrl.replace(/^https:\/\//i, 'http://'));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dataOrigin.trim()) return;
    const existing = editingId ? dataSources.find((d) => d.id === editingId) : undefined;
    const normalizedCode =
      code.trim() ||
      `DS_${category === 'database' ? dbEngine.toUpperCase() : protocol}_${Date.now().toString().slice(-4)}`;

    const payload: DataSource = {
      id: existing?.id ?? `ds-${Date.now().toString(36)}`,
      name: name.trim(),
      code: normalizedCode,
      category,
      dataOrigin: dataOrigin.trim(),
      environment,
      timeoutMs,
      description: description.trim() || '用于企业数据集成同步任务接入。',
      status: existing?.status ?? 'online',
      lastTestedAt: existing?.lastTestedAt ?? '尚未探测',
      lastLatencyMs: existing?.lastLatencyMs ?? 0,
      createdAt: existing?.createdAt ?? new Date().toISOString().slice(0, 19).replace('T', ' '),
      updatedBy: '陈明远',
      ...(category === 'database'
        ? {
            dbEngine,
            host: host.trim(),
            port,
            databaseName: databaseName.trim(),
            schemaName: schemaName.trim() || databaseName.trim(),
            username: username.trim(),
            passwordMask: '••••••••••••',
            useSsl,
            charset: dbEngine === 'MySQL' ? 'utf8mb4' : 'UTF8',
            maxPoolSize,
            tables: existing?.tables ?? [
              {
                tableName: 't_business_records',
                comment: '默认业务主表',
                rowEstimate: 24500,
                columns: [
                  { name: 'id', type: 'BIGINT', nullable: false, isPrimaryKey: true, comment: '主键ID' },
                  { name: 'biz_code', type: 'VARCHAR(64)', nullable: false, comment: '业务编码' },
                  { name: 'biz_name', type: 'VARCHAR(128)', nullable: false, comment: '业务名称' },
                  { name: 'status', type: 'TINYINT', nullable: false, comment: '状态' },
                  { name: 'updated_at', type: 'DATETIME', nullable: false, comment: '更新时间' },
                ],
              },
            ],
          }
        : {
            protocol,
            baseUrl: baseUrl.trim(),
            authType,
            authHeaderKey:
              authType === 'oauth2'
                ? 'Authorization'
                : authType === 'hmac'
                  ? 'X-Signature'
                  : authHeaderKey.trim() || 'Authorization',
            authCredentialMask:
              authType === 'oauth2'
                ? oauthClientId
                  ? `OAuth2 (${oauthClientId})`
                  : 'OAuth2'
                : authType === 'hmac'
                  ? hmacAppKey
                    ? `${hmacAlgorithm} (${hmacAppKey})`
                    : hmacAlgorithm
                  : authCredential
                    ? `${authCredential.slice(0, 6)}••••••`
                    : '未配置密钥',
            ...(authType === 'oauth2'
              ? {
                  oauthTokenUrl: oauthTokenUrl.trim(),
                  oauthClientId: oauthClientId.trim(),
                  oauthClientSecretMask: oauthClientSecret
                    ? `${oauthClientSecret.slice(0, 4)}••••••`
                    : existing?.oauthClientSecretMask ?? '',
                  oauthScope: oauthScope.trim(),
                }
              : {}),
            ...(authType === 'hmac'
              ? {
                  hmacAppKey: hmacAppKey.trim(),
                  hmacAppSecretMask: hmacAppSecret
                    ? `${hmacAppSecret.slice(0, 4)}••••••`
                    : existing?.hmacAppSecretMask ?? '',
                  hmacAlgorithm,
                }
              : {}),
            verifyTls: protocol === 'HTTPS' ? verifyTls : false,
            defaultHeaders: headers.filter((h) => h.key.trim()),
            sampleEndpoints: existing?.sampleEndpoints ?? [
              {
                method: 'GET',
                path: '/records/list',
                summary: '标准分页数据拉取接口',
                dataPath: '$.data.records',
                sampleFields: [
                  { path: '$.id', type: 'STRING', sample: 'REC-10001' },
                  { path: '$.name', type: 'STRING', sample: '标准业务记录' },
                  { path: '$.updatedAt', type: 'STRING', sample: '2026-12-01 09:30:00' },
                ],
              },
            ],
          }),
    };

    onSave(payload, Boolean(editingId));
    setDrawerOpen(false);
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    await onTestConnection(id);
    setTestingId(null);
  };

  const originOptions = useMemo(() => {
    return Array.from(new Set(dataSources.map((ds) => ds.dataOrigin).filter(Boolean)));
  }, [dataSources]);

  const filtered = useMemo(() => {
    return dataSources.filter((ds) => {
      if (filterTab === 'database' && ds.category !== 'database') return false;
      if (filterTab === 'HTTPS' && !(ds.category === 'api' && ds.protocol === 'HTTPS')) return false;
      if (filterTab === 'HTTP' && !(ds.category === 'api' && ds.protocol === 'HTTP')) return false;
      if (originFilter !== 'all' && ds.dataOrigin !== originFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${ds.name} ${ds.code} ${ds.dataOrigin} ${ds.host ?? ''} ${ds.baseUrl ?? ''} ${ds.dbEngine ?? ''} ${ds.protocol ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dataSources, filterTab, originFilter, searchQuery]);

  const dbCount = dataSources.filter((d) => d.category === 'database').length;
  const httpsCount = dataSources.filter((d) => d.category === 'api' && d.protocol === 'HTTPS').length;
  const httpCount = dataSources.filter((d) => d.category === 'api' && d.protocol === 'HTTP').length;
  const onlineCount = dataSources.filter((d) => d.status === 'online').length;
  const abnormalCount = dataSources.filter((d) => d.status !== 'online').length;
  const referencedCount = dataSources.filter((d) => (taskCountBySource[d.id] ?? 0) > 0).length;

  return (
    <div className="space-y-4">
      {/* Top 4 compact single-line Chinese stat indicators */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] grid grid-cols-4 divide-x divide-slate-200/80">
        <div className="px-5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">总数据源</span>
          <span className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
            {dataSources.length}
          </span>
        </div>
        <div className="px-5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">可用连接</span>
          <span className="text-lg font-semibold text-emerald-700 font-mono tabular-nums">
            {onlineCount}
          </span>
        </div>
        <div className="px-5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">停用/异常</span>
          <span
            className={`text-lg font-semibold font-mono tabular-nums ${
              abnormalCount > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {abnormalCount}
          </span>
        </div>
        <div className="px-5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">任务引用中</span>
          <span className="text-lg font-semibold text-blue-700 font-mono tabular-nums">
            {referencedCount}
          </span>
        </div>
      </div>

      {/* Main data panel */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-lg">
            {(
              [
                { id: 'all', label: '全部', count: dataSources.length },
                { id: 'database', label: '数据库源', count: dbCount },
                { id: 'HTTPS', label: 'HTTPS 接口', count: httpsCount },
                { id: 'HTTP', label: 'HTTP 接口', count: httpCount },
              ] as Array<{ id: FilterTab; label: string; count: number }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                  filterTab === tab.id
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono tabular-nums text-[11px] ${filterTab === tab.id ? 'text-blue-600' : 'text-slate-400'}`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value)}
                aria-label="按数据来源筛选"
                className="pl-7 pr-7 py-1.5 text-xs bg-slate-50/70 focus:bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors max-w-[190px]"
              >
                <option value="all">全部数据来源</option>
                {originOptions.map((origin) => (
                  <option key={origin} value={origin}>
                    {origin}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索名称、数据来源或地址..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50/70 focus:bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="清除搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Database className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {dataSources.length === 0 ? '暂无数据源' : '未找到匹配的数据源'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {dataSources.length === 0
                ? '请先新增数据库或 HTTP/HTTPS 接口数据源，随后即可在数据同步中引用。'
                : '当前筛选条件或关键词下没有记录，可重置筛选或新增数据源。'}
            </p>
            <div className="mt-4 inline-flex items-center gap-2">
              {dataSources.length > 0 &&
                (filterTab !== 'all' || originFilter !== 'all' || searchQuery.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterTab('all');
                      setOriginFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    重置筛选
                  </button>
                )}
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新增数据源</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">数据源名称</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">数据来源</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">部署环境</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">接入协议</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">连接地址</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">鉴权方式</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">连通状态</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">响应耗时</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">关联任务</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap sticky right-0 z-10 bg-slate-50/95 border-l border-slate-200/60">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((ds) => {
                  const isTesting = testingId === ds.id;
                  const taskCount = taskCountBySource[ds.id] ?? 0;
                  return (
                    <tr key={ds.id} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 align-middle max-w-[190px]">
                        <div className="text-sm font-semibold text-slate-900 truncate" title={ds.name}>{ds.name}</div>
                        <div className="mt-0.5 text-xs text-slate-400 font-mono truncate">{ds.code}</div>
                      </td>
                      <td className="py-3.5 px-3 align-middle max-w-[175px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span
                            className="text-[13px] font-medium text-slate-800 truncate"
                            title={ds.dataOrigin}
                          >
                            {ds.dataOrigin || '-'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-xs text-slate-600">
                        {ds.environment}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <div
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium ${
                            ds.category === 'database'
                              ? 'bg-blue-50 text-blue-700'
                              : ds.protocol === 'HTTPS'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {ds.category === 'database' ? (
                            <Database className="w-3 h-3 shrink-0" />
                          ) : (
                            <Globe className="w-3 h-3 shrink-0" />
                          )}
                          <span>{ds.category === 'database' ? ds.dbEngine : `${ds.protocol} API`}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle max-w-[210px]">
                        <div
                          className="font-mono text-xs text-slate-800 truncate"
                          title={ds.category === 'database' ? `${ds.host}:${ds.port}/${ds.databaseName}` : ds.baseUrl}
                        >
                          {ds.category === 'database'
                            ? `${ds.host}:${ds.port}/${ds.databaseName}`
                            : ds.baseUrl}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-xs text-slate-600">
                        {ds.category === 'database'
                          ? ds.username || '-'
                          : AUTH_LABELS[ds.authType ?? 'none']}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <span
                          className={`text-[13px] font-semibold ${
                            ds.status === 'online'
                              ? 'text-emerald-700'
                              : ds.status === 'error'
                                ? 'text-red-600'
                                : 'text-slate-500'
                          }`}
                        >
                          {ds.status === 'online' ? '连通正常' : ds.status === 'error' ? '连接异常' : '已离线'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        {ds.lastLatencyMs > 0 ? `${ds.lastLatencyMs}ms` : '-'}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono tabular-nums text-[13px] font-semibold text-slate-800">
                        {taskCount}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50/95 border-l border-slate-100/90 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.12)]">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleTest(ds.id)}
                            disabled={isTesting}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors disabled:opacity-50"
                          >
                            {isTesting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PlugZap className="w-3.5 h-3.5" />
                            )}
                            <span>测试连接</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectSourceId(ds.id)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Table2 className="w-3.5 h-3.5" />
                            <span>{ds.category === 'database' ? '表结构' : '接口探测'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(ds)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>编辑</span>
                          </button>
                          {confirmDeleteId === ds.id ? (
                            <span className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDelete(ds.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                              >
                                确认
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-md"
                              >
                                取消
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ds.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              title="删除数据源"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Schema / Endpoint Inspector Drawer */}
      {inspectSource && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200/90 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900 truncate">
                    {inspectSource.name}
                  </h3>
                  {inspectSource.dataOrigin && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 shrink-0">
                      <Building2 className="w-3 h-3 text-slate-400" />
                      <span>{inspectSource.dataOrigin}</span>
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500 font-mono truncate tabular-nums">
                  {inspectSource.category === 'database'
                    ? `${inspectSource.dbEngine} · ${inspectSource.host}:${inspectSource.port}/${inspectSource.databaseName}`
                    : `${inspectSource.protocol} · ${inspectSource.baseUrl}`}
                  {` · ${inspectSource.lastLatencyMs > 0 ? `${inspectSource.lastLatencyMs}ms` : '-'} · ${inspectSource.lastTestedAt}`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={testingId === inspectSource.id}
                  onClick={() => handleTest(inspectSource.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {testingId === inspectSource.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>重新探测</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectSourceId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {inspectSource.category === 'database' ? (
                (inspectSource.tables ?? []).map((tbl) => (
                  <div key={tbl.tableName} className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-mono text-sm font-semibold text-slate-900">{tbl.tableName}</span>
                        <span className="ml-2 text-xs text-slate-500">{tbl.comment}</span>
                      </div>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        估算 {tbl.rowEstimate.toLocaleString()} 行 · {tbl.columns.length} 列
                      </span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500">
                          <th className="py-2 pl-4 pr-3 font-medium">列名</th>
                          <th className="py-2 px-3 font-medium">数据类型</th>
                          <th className="py-2 px-3 font-medium">约束</th>
                          <th className="py-2 pl-3 pr-4 font-medium">字段说明</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tbl.columns.map((col) => (
                          <tr key={col.name}>
                            <td className="py-2 pl-4 pr-3 font-mono text-slate-900">{col.name}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{col.type}</td>
                            <td className="py-2 px-3 text-slate-500">
                              {col.isPrimaryKey ? '主键 / NOT NULL' : col.nullable ? '可空' : 'NOT NULL'}
                            </td>
                            <td className="py-2 pl-3 pr-4 text-slate-600">{col.comment}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4 text-xs border-b border-slate-200 pb-5">
                    <div>
                      <div className="text-slate-500">传输协议与证书校验</div>
                      <div className="mt-1 font-medium text-slate-900">
                        {inspectSource.protocol} · {inspectSource.verifyTls ? '开启 TLS 证书验证' : '未启用 TLS 验证'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">认证鉴权方式</div>
                      <div className="mt-1 font-medium text-slate-900">
                        {AUTH_LABELS[inspectSource.authType ?? 'none']}
                        {inspectSource.authType === 'hmac' && inspectSource.hmacAlgorithm
                          ? ` (${inspectSource.hmacAlgorithm})`
                          : inspectSource.authType === 'oauth2' && inspectSource.oauthClientId
                            ? ` (${inspectSource.oauthClientId})`
                            : inspectSource.authHeaderKey
                              ? ` (${inspectSource.authHeaderKey})`
                              : ''}
                      </div>
                    </div>
                    {inspectSource.authType === 'oauth2' && inspectSource.oauthTokenUrl && (
                      <div className="col-span-2">
                        <div className="text-slate-500">Token 获取地址</div>
                        <div className="mt-1 font-mono text-slate-800 break-all">
                          {inspectSource.oauthTokenUrl}
                          {inspectSource.oauthScope ? ` · Scope: ${inspectSource.oauthScope}` : ''}
                        </div>
                      </div>
                    )}
                    {inspectSource.authType === 'hmac' && inspectSource.hmacAppKey && (
                      <div className="col-span-2">
                        <div className="text-slate-500">HMAC AppKey / 算法</div>
                        <div className="mt-1 font-mono text-slate-800">
                          {inspectSource.hmacAppKey} · {inspectSource.hmacAlgorithm ?? 'HMAC-SHA256'}
                        </div>
                      </div>
                    )}
                  </div>

                  {(inspectSource.sampleEndpoints ?? []).map((ep) => (
                    <div key={ep.path} className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span className="font-semibold text-blue-700">{ep.method}</span>
                          <span className="text-slate-900">{ep.path}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">数据根路径 {ep.dataPath}</span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">{ep.summary}</div>
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-500">
                            <th className="py-2 pl-4 pr-3 font-medium">JSONPath 路径</th>
                            <th className="py-2 px-3 font-medium">推断类型</th>
                            <th className="py-2 pl-3 pr-4 font-medium">采样示例值</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ep.sampleFields.map((sf) => (
                            <tr key={sf.path}>
                              <td className="py-2 pl-4 pr-3 font-mono text-slate-900">{sf.path}</td>
                              <td className="py-2 px-3 font-mono text-slate-600">{sf.type}</td>
                              <td className="py-2 pl-3 pr-4 font-mono text-slate-600">{sf.sample}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Data Source Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
          <div className="w-full max-w-xl bg-white h-full border-l border-slate-200/90 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? '编辑数据源配置' : '注册新数据源'}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Category switcher */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">数据源类别</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCategory('database')}
                    className={`flex items-center gap-2.5 p-3 rounded-lg border text-left transition-colors ${
                      category === 'database'
                        ? 'border-blue-600 bg-blue-50/50 text-blue-900'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Database className="w-4 h-4 shrink-0 text-blue-600" />
                    <div className="text-sm font-semibold">关系型数据库</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory('api')}
                    className={`flex items-center gap-2.5 p-3 rounded-lg border text-left transition-colors ${
                      category === 'api'
                        ? 'border-blue-600 bg-blue-50/50 text-blue-900'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0 text-blue-600" />
                    <div className="text-sm font-semibold">HTTP / HTTPS 接口</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">数据来源 *</label>
                <input
                  required
                  value={dataOrigin}
                  onChange={(e) => setDataOrigin(e.target.value)}
                  placeholder="请输入所属组织或合作企业名称，如：华信财务共享服务有限公司"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">数据源名称 *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：供应链核心库 / 外部物流接口"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">唯一编码</label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="如 DS_SCM_MYSQL"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">部署环境</label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value as DataSource['environment'])}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="生产环境">生产环境</option>
                    <option value="预发环境">预发环境</option>
                    <option value="测试环境">测试环境</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">连接超时 (ms)</label>
                  <input
                    type="number"
                    min={1000}
                    max={120000}
                    value={timeoutMs}
                    onChange={(e) => setTimeoutMs(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              {category === 'database' ? (
                <div className="space-y-4 pt-3 border-t border-slate-200">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">数据库引擎</label>
                      <select
                        value={dbEngine}
                        onChange={(e) => {
                          const eng = e.target.value as DbEngine;
                          setDbEngine(eng);
                          setPort(DEFAULT_PORTS[eng]);
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        {DB_ENGINES.map((eng) => (
                          <option key={eng} value={eng}>
                            {eng}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">主机地址 / IP *</label>
                      <input
                        required
                        value={host}
                        onChange={(e) => setHost(e.target.value)}
                        placeholder="10.24.18.62"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">端口 *</label>
                      <input
                        type="number"
                        required
                        value={port}
                        onChange={(e) => setPort(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">数据库名 / SID *</label>
                      <input
                        required
                        value={databaseName}
                        onChange={(e) => setDatabaseName(e.target.value)}
                        placeholder="erp_trade_core"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Schema</label>
                      <input
                        value={schemaName}
                        onChange={(e) => setSchemaName(e.target.value)}
                        placeholder="public"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">只读同步账号 *</label>
                      <input
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">访问密码（AES加密存储）</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="输入数据库访问密钥"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useSsl}
                        onChange={(e) => setUseSsl(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>启用 SSL / TLS 传输通道加密</span>
                    </label>
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <span>最大连接池</span>
                      <input
                        type="number"
                        min={2}
                        max={100}
                        value={maxPoolSize}
                        onChange={(e) => setMaxPoolSize(Number(e.target.value))}
                        className="w-16 px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 pt-3 border-t border-slate-200">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">网络协议 *</label>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                        {(['HTTPS', 'HTTP'] as ApiProtocol[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleProtocolChange(p)}
                            className={`py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                              protocol === p ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">接口基础地址 (Base URL) *</label>
                      <input
                        required
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder={protocol === 'HTTPS' ? 'https://open-api.example.com/v2' : 'http://192.168.10.20:8080/api'}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className={authType === 'none' || authType === 'oauth2' || authType === 'hmac' ? 'col-span-2' : ''}>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">鉴权方式</label>
                      <select
                        value={authType}
                        onChange={(e) => setAuthType(e.target.value as ApiAuthType)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        {Object.entries(AUTH_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(authType === 'bearer' || authType === 'api_key' || authType === 'basic') && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">鉴权 Header 键名</label>
                        <input
                          value={authHeaderKey}
                          onChange={(e) => setAuthHeaderKey(e.target.value)}
                          placeholder="Authorization 或 X-API-Key"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                    )}
                  </div>

                  {(authType === 'bearer' || authType === 'api_key' || authType === 'basic') && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">令牌 / 密钥凭证</label>
                      <input
                        type="password"
                        value={authCredential}
                        onChange={(e) => setAuthCredential(e.target.value)}
                        placeholder="输入 Token、API Key 或密码"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}

                  {authType === 'oauth2' && (
                    <div className="space-y-3 p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-lg">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Token 获取地址 *</label>
                        <input
                          required
                          value={oauthTokenUrl}
                          onChange={(e) => setOauthTokenUrl(e.target.value)}
                          placeholder="https://open-api.example.com/oauth2/token"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">Client ID *</label>
                          <input
                            required
                            value={oauthClientId}
                            onChange={(e) => setOauthClientId(e.target.value)}
                            placeholder="client_id"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">Client Secret *</label>
                          <input
                            required
                            type="password"
                            value={oauthClientSecret}
                            onChange={(e) => setOauthClientSecret(e.target.value)}
                            placeholder="client_secret"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Scope</label>
                        <input
                          value={oauthScope}
                          onChange={(e) => setOauthScope(e.target.value)}
                          placeholder="可选，如 read:all"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  {authType === 'hmac' && (
                    <div className="space-y-3 p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-lg">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">AppKey *</label>
                          <input
                            required
                            value={hmacAppKey}
                            onChange={(e) => setHmacAppKey(e.target.value)}
                            placeholder="app_key"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">AppSecret *</label>
                          <input
                            required
                            type="password"
                            value={hmacAppSecret}
                            onChange={(e) => setHmacAppSecret(e.target.value)}
                            placeholder="app_secret"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">签名算法</label>
                        <select
                          value={hmacAlgorithm}
                          onChange={(e) => setHmacAlgorithm(e.target.value as HmacAlgorithm)}
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="HMAC-SHA256">HMAC-SHA256</option>
                          <option value="HMAC-MD5">HMAC-MD5</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {protocol === 'HTTPS' && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={verifyTls}
                        onChange={(e) => setVerifyTls(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>开启 HTTPS 服务端 TLS 证书合法性校验</span>
                    </label>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-slate-700">公共请求头 (Default Headers)</label>
                      <button
                        type="button"
                        onClick={() => setHeaders([...headers, { key: '', value: '' }])}
                        className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                      >
                        + 添加请求头
                      </button>
                    </div>
                    <div className="space-y-2">
                      {headers.map((h, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            value={h.key}
                            onChange={(e) =>
                              setHeaders(headers.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)))
                            }
                            placeholder="Header Key"
                            className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                          />
                          <input
                            value={h.value}
                            onChange={(e) =>
                              setHeaders(headers.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)))
                            }
                            placeholder="Header Value"
                            className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                          />
                          <button
                            type="button"
                            onClick={() => setHeaders(headers.filter((_, i) => i !== idx))}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">用途说明</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="简要描述数据源所属业务域及同步用途"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleFormTestConnection}
                    disabled={formTesting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    {formTesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PlugZap className="w-3.5 h-3.5 text-blue-600" />
                    )}
                    <span>测试连接</span>
                  </button>
                  {formTestFeedback && (
                    <span
                      className={`text-xs font-medium ${
                        formTestFeedback.ok ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formTestFeedback.text}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingId ? '保存修改' : '确认注册'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
