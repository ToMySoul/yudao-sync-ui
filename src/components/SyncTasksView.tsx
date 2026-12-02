import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Code2,
  GitCompareArrows,
  Globe,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  TableProperties,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiProtocol,
  BusinessModule,
  DataSource,
  IntegrationMode,
  SyncRule,
  SyncTask,
} from '../types/sync';
import { TableMappingWizard } from './TableMappingWizard';

interface SyncTasksViewProps {
  tasks: SyncTask[];
  dataSources: DataSource[];
  modules: BusinessModule[];
  syncRules: SyncRule[];
  runningTaskIds: Record<string, boolean>;
  onSaveTask: (task: SyncTask, isEdit: boolean) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onRunTask: (id: string, taskOverride?: SyncTask) => Promise<void>;
  onOpenFieldMapping: (taskId: string) => void;
  onOpenExecutionLogs: (taskName: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  createTaskRequest: { mode: IntegrationMode; nonce: number };
}

type ModeFilter = 'all' | IntegrationMode;

const MODE_META: Record<
  IntegrationMode,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    iconClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  table_mapping: {
    label: '数据表映射',
    shortLabel: '数据表映射',
    badgeClass: 'bg-blue-50 text-blue-700',
    iconClass: 'text-blue-600',
    icon: TableProperties,
  },
  sql_query: {
    label: '数据库查询 SQL',
    shortLabel: 'SQL 查询',
    badgeClass: 'bg-amber-50 text-amber-700',
    iconClass: 'text-amber-600',
    icon: Code2,
  },
  api_http: {
    label: 'API 接口集成 (HTTPS / HTTP)',
    shortLabel: 'API 接口',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    iconClass: 'text-emerald-600',
    icon: Globe,
  },
};

export const SyncTasksView: React.FC<SyncTasksViewProps> = ({
  tasks,
  dataSources,
  modules,
  syncRules,
  runningTaskIds,
  onSaveTask,
  onToggleTask,
  onDeleteTask,
  onRunTask,
  onOpenFieldMapping,
  onOpenExecutionLogs,
  onNotify,
  createTaskRequest,
}) => {
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [tableWizardOpen, setTableWizardOpen] = useState(false);
  const [tableWizardTask, setTableWizardTask] = useState<SyncTask | null>(null);

  // Task form state
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [integrationMode, setIntegrationMode] = useState<IntegrationMode>('table_mapping');
  const [sourceId, setSourceId] = useState('');
  const [targetModuleId, setTargetModuleId] = useState('');
  const [ruleId, setRuleId] = useState('');
  const [failureNotifyTarget, setFailureNotifyTarget] = useState('');
  const [description, setDescription] = useState('');

  // Mode 1: Table Mapping
  const [sourceTable, setSourceTable] = useState('');
  const [incrementalColumn, setIncrementalColumn] = useState('updated_at');
  const [primaryKey, setPrimaryKey] = useState('id');
  const [whereFilter, setWhereFilter] = useState('');

  // Mode 2: SQL Query
  const [sqlText, setSqlText] = useState('');
  const [sqlParams, setSqlParams] = useState<Array<{ key: string; value: string; description: string }>>([]);
  const [watermarkColumn, setWatermarkColumn] = useState('updated_at');
  const [fetchSize, setFetchSize] = useState(1000);
  const [sqlPreviewRows, setSqlPreviewRows] = useState<Array<Record<string, string>> | null>(null);
  const [sqlPreviewCols, setSqlPreviewCols] = useState<Array<{ name: string; type: string }>>([]);
  const [sqlRunning, setSqlRunning] = useState(false);

  // Mode 3: API HTTP / HTTPS
  const [apiProtocol, setApiProtocol] = useState<ApiProtocol>('HTTPS');
  const [apiMethod, setApiMethod] = useState<'GET' | 'POST' | 'PUT'>('GET');
  const [endpointPath, setEndpointPath] = useState('/records/incremental');
  const [queryParams, setQueryParams] = useState<Array<{ key: string; value: string }>>([]);
  const [apiHeaders, setApiHeaders] = useState<Array<{ key: string; value: string }>>([]);
  const [requestBody, setRequestBody] = useState('');
  const [paginationType, setPaginationType] = useState<'none' | 'page_size' | 'offset_limit' | 'cursor'>('cursor');
  const [pageParamName, setPageParamName] = useState('cursor');
  const [sizeParamName, setSizeParamName] = useState('limit');
  const [pageSize, setPageSize] = useState(200);
  const [dataJsonPath, setDataJsonPath] = useState('$.data.items');
  const [successCondition, setSuccessCondition] = useState('$.code == 0');
  const [apiTesting, setApiTesting] = useState(false);
  const [apiPreviewJson, setApiPreviewJson] = useState<string | null>(null);
  const [apiExtractedFields, setApiExtractedFields] = useState<
    Array<{ path: string; type: string; sample: string }>
  >([]);

  const dbSources = useMemo(() => dataSources.filter((d) => d.category === 'database'), [dataSources]);
  const apiSources = useMemo(() => dataSources.filter((d) => d.category === 'api'), [dataSources]);

  const openCreateForm = React.useCallback(
    (presetMode: IntegrationMode = 'table_mapping') => {
      if (presetMode === 'table_mapping') {
        setTableWizardTask(null);
        setTableWizardOpen(true);
        return;
      }
      setEditingId(null);
      setName('');
      setCode('');
      setIntegrationMode(presetMode);
      const defaultSource = presetMode === 'api_http' ? apiSources[0] : dbSources[0];
      setSourceId(defaultSource?.id ?? '');
      setTargetModuleId(modules[0]?.id ?? '');
      setRuleId(syncRules[0]?.id ?? '');
      setFailureNotifyTarget('');
      setDescription('');

      // Mode 1 defaults
      const firstTable = defaultSource?.tables?.[0];
      setSourceTable(firstTable?.tableName ?? '');
      setIncrementalColumn('updated_at');
      setPrimaryKey(firstTable?.columns.find((c) => c.isPrimaryKey)?.name ?? 'id');
      setWhereFilter('');

      // Mode 2 defaults
      setSqlText(
        `SELECT\n  id,\n  biz_code,\n  biz_name,\n  updated_at\nFROM ${firstTable?.tableName ?? 't_source_table'}\nWHERE updated_at >= '\${last_sync_time}'\nORDER BY updated_at ASC`,
      );
      setSqlParams([{ key: 'last_sync_time', value: '2026-12-01 00:00:00', description: '增量水位线时间' }]);
      setWatermarkColumn('updated_at');
      setFetchSize(1000);
      setSqlPreviewRows(null);
      setSqlPreviewCols([]);

      // Mode 3 defaults
      setApiProtocol(defaultSource?.protocol ?? 'HTTPS');
      setApiMethod('GET');
      setEndpointPath(defaultSource?.sampleEndpoints?.[0]?.path ?? '/records/incremental');
      setQueryParams([{ key: 'updatedAfter', value: '${last_sync_time}' }]);
      setApiHeaders([{ key: 'X-Trace-Source', value: 'DataSync-Hub' }]);
      setRequestBody('');
      setPaginationType('cursor');
      setPageParamName('cursor');
      setSizeParamName('limit');
      setPageSize(200);
      setDataJsonPath(defaultSource?.sampleEndpoints?.[0]?.dataPath ?? '$.data.items');
      setSuccessCondition('$.code == 0');
      setApiPreviewJson(null);
      setApiExtractedFields(defaultSource?.sampleEndpoints?.[0]?.sampleFields ?? []);

      setDrawerOpen(true);
    },
    [apiSources, dbSources, modules, syncRules],
  );

  React.useEffect(() => {
    if (createTaskRequest.nonce > 0) {
      openCreateForm(createTaskRequest.mode);
    }
  }, [createTaskRequest, openCreateForm]);

  const openEditForm = (task: SyncTask) => {
    if (task.integrationMode === 'table_mapping') {
      setTableWizardTask(task);
      setTableWizardOpen(true);
      return;
    }
    setEditingId(task.id);
    setName(task.name);
    setCode(task.code);
    setIntegrationMode(task.integrationMode);
    setSourceId(task.sourceId);
    setTargetModuleId(task.targetModuleId);
    setRuleId(task.ruleId);
    setFailureNotifyTarget(task.failureNotifyTarget ?? '');
    setDescription(task.description);

    setSourceTable(task.tableConfig?.sourceTable ?? '');
    setIncrementalColumn(task.tableConfig?.incrementalColumn ?? 'updated_at');
    setPrimaryKey(task.tableConfig?.primaryKey ?? 'id');
    setWhereFilter(task.tableConfig?.whereFilter ?? '');

    setSqlText(task.sqlConfig?.sql ?? '');
    setSqlParams(task.sqlConfig?.params ?? []);
    setWatermarkColumn(task.sqlConfig?.watermarkColumn ?? '');
    setFetchSize(task.sqlConfig?.fetchSize ?? 1000);
    setSqlPreviewCols(task.sqlConfig?.outputColumns ?? []);
    setSqlPreviewRows(null);

    setApiProtocol(task.apiConfig?.protocol ?? 'HTTPS');
    setApiMethod(task.apiConfig?.method ?? 'GET');
    setEndpointPath(task.apiConfig?.endpointPath ?? '/');
    setQueryParams(task.apiConfig?.queryParams ?? []);
    setApiHeaders(task.apiConfig?.headers ?? []);
    setRequestBody(task.apiConfig?.requestBody ?? '');
    setPaginationType(task.apiConfig?.paginationType ?? 'cursor');
    setPageParamName(task.apiConfig?.pageParamName ?? 'pageNo');
    setSizeParamName(task.apiConfig?.sizeParamName ?? 'pageSize');
    setPageSize(task.apiConfig?.pageSize ?? 100);
    setDataJsonPath(task.apiConfig?.dataJsonPath ?? '$.data.items');
    setSuccessCondition(task.apiConfig?.successCondition ?? '');
    setApiExtractedFields(task.apiConfig?.extractedFields ?? []);
    setApiPreviewJson(null);

    setDrawerOpen(true);
  };

  const handleModeSwitchInForm = (nextMode: IntegrationMode) => {
    if (nextMode === 'table_mapping') {
      setDrawerOpen(false);
      setTableWizardTask(null);
      setTableWizardOpen(true);
      return;
    }
    setIntegrationMode(nextMode);
    const compatibleSources = nextMode === 'api_http' ? apiSources : dbSources;
    if (!compatibleSources.some((s) => s.id === sourceId)) {
      const first = compatibleSources[0];
      setSourceId(first?.id ?? '');
      if (nextMode === 'api_http' && first) {
        setApiProtocol(first.protocol ?? 'HTTPS');
        if (first.sampleEndpoints?.[0]) {
          setEndpointPath(first.sampleEndpoints[0].path);
          setDataJsonPath(first.sampleEndpoints[0].dataPath);
          setApiExtractedFields(first.sampleEndpoints[0].sampleFields);
        }
      }
    }
  };

  const selectedSource = dataSources.find((d) => d.id === sourceId);

  // Simulated SQL preview parser
  const handleRunSqlPreview = async () => {
    setSqlRunning(true);
    await new Promise((r) => window.setTimeout(r, 380));

    // Extract SELECT column aliases or names
    const selectMatch = sqlText.match(/SELECT([\s\S]*?)FROM/i);
    let cols: Array<{ name: string; type: string }> = [];
    if (selectMatch && selectMatch[1]) {
      const rawCols = selectMatch[1]
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      cols = rawCols.map((expr) => {
        const asMatch = expr.match(/\bAS\s+([a-zA-Z0-9_]+)/i);
        const namePart = asMatch
          ? asMatch[1]
          : expr
              .split('.')
              .pop()
              ?.replace(/[^a-zA-Z0-9_]/g, '') || 'col';
        const inferredType = /amount|balance|price|amt/i.test(namePart)
          ? 'NUMERIC'
          : /time|date|at$/i.test(namePart)
            ? 'TIMESTAMP'
            : 'VARCHAR';
        return { name: namePart, type: inferredType };
      });
    }
    if (cols.length === 0) {
      cols = [
        { name: 'id', type: 'BIGINT' },
        { name: 'biz_code', type: 'VARCHAR' },
        { name: 'updated_at', type: 'TIMESTAMP' },
      ];
    }

    const mockRows = [0, 1, 2].map((idx) => {
      const row: Record<string, string> = {};
      cols.forEach((c) => {
        if (/order_no|code/i.test(c.name)) row[c.name] = `SO-20261201-00${idx + 1}`;
        else if (/cust_name|name/i.test(c.name)) row[c.name] = ['华东精工科技', '深圳智联制造', '杭州云帆供应链'][idx];
        else if (/region/i.test(c.name)) row[c.name] = ['华东大区', '华南大区', '华东大区'][idx];
        else if (/amount|balance|paid|amt/i.test(c.name)) row[c.name] = (128500 - idx * 14200).toFixed(2);
        else if (/date|time|at$/i.test(c.name)) row[c.name] = `2026-12-01 09:${20 + idx * 5}:12`;
        else row[c.name] = `VAL_${idx + 1}`;
      });
      return row;
    });

    setSqlPreviewCols(cols);
    setSqlPreviewRows(mockRows);
    setSqlRunning(false);
  };

  // Simulated HTTP/HTTPS API tester
  const handleRunApiTest = async () => {
    setApiTesting(true);
    await new Promise((r) => window.setTimeout(r, 420));

    const fields =
      selectedSource?.sampleEndpoints?.[0]?.sampleFields ??
      (apiExtractedFields.length
        ? apiExtractedFields
        : [
            { path: '$.id', type: 'STRING', sample: 'EXT-20261201-09' },
            { path: '$.title', type: 'STRING', sample: '同步采样记录' },
            { path: '$.status', type: 'INT', sample: '1' },
            { path: '$.updatedAt', type: 'STRING', sample: '2026-12-01T09:42:00+08:00' },
          ]);

    const samplePayload = {
      code: 0,
      message: 'OK',
      protocol: apiProtocol,
      requestUrl: `${selectedSource?.baseUrl ?? `${apiProtocol.toLowerCase()}://api.internal`}${endpointPath}`,
      pagination: {
        strategy: paginationType,
        pageSize,
        hasMore: true,
        nextCursor: 'eyJvZmZzZXQiOjIwMH0=',
      },
      data: {
        items: [
          Object.fromEntries(fields.map((f) => [f.path.replace(/^\$\./, ''), f.sample])),
        ],
      },
    };

    setApiExtractedFields(fields);
    setApiPreviewJson(JSON.stringify(samplePayload, null, 2));
    setApiTesting(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sourceId || !targetModuleId) return;
    const existing = editingId ? tasks.find((t) => t.id === editingId) : undefined;
    const targetMod = modules.find((m) => m.id === targetModuleId);

    // Auto-seed sensible initial field mappings when creating a brand new task
    let nextMappings = existing?.fieldMappings ?? [];
    if (!existing && targetMod) {
      const sourceCols =
        integrationMode === 'table_mapping'
          ? (selectedSource?.tables?.find((t) => t.tableName === sourceTable)?.columns ?? []).map((c) => ({
              name: c.name,
              type: c.type,
            }))
          : integrationMode === 'sql_query'
            ? sqlPreviewCols
            : apiExtractedFields.map((f) => ({ name: f.path, type: f.type }));

      nextMappings = targetMod.fields.slice(0, Math.min(targetMod.fields.length, Math.max(sourceCols.length, 3))).map((tf, i) => ({
        id: `fm-auto-${Date.now()}-${i}`,
        sourceField: sourceCols[i]?.name ?? tf.name,
        sourceType: sourceCols[i]?.type ?? tf.type,
        targetField: tf.name,
        targetType: tf.type,
        transformType: 'direct',
        transformRuleText: '原样透传',
        isPrimaryKey: Boolean(tf.isPrimaryKey),
        nullable: !tf.required,
        defaultValue: '',
      }));
    }

    const nextTask: SyncTask = {
      id: existing?.id ?? `task-${Date.now().toString(36)}`,
      name: name.trim(),
      code: code.trim() || `SYNC_${integrationMode.toUpperCase()}_${Date.now().toString().slice(-4)}`,
      integrationMode,
      sourceId,
      targetModuleId,
      ruleId: ruleId || syncRules[0]?.id || '',
      enabled: existing?.enabled ?? true,
      failureNotifyTarget: failureNotifyTarget.trim() || undefined,
      description: description.trim() || `${MODE_META[integrationMode].label}同步任务`,
      fieldMappings: nextMappings,
      lastRunAt: existing?.lastRunAt ?? '尚未执行',
      lastStatus: existing?.lastStatus ?? 'never',
      lastDurationMs: existing?.lastDurationMs ?? 0,
      lastRowCount: existing?.lastRowCount ?? 0,
      totalSyncedRows: existing?.totalSyncedRows ?? 0,
      owner: existing?.owner ?? '陈明远',
      ...(integrationMode === 'table_mapping'
        ? {
            tableConfig: {
              sourceTable: sourceTable || selectedSource?.tables?.[0]?.tableName || 't_source',
              incrementalColumn: incrementalColumn.trim() || 'updated_at',
              primaryKey: primaryKey.trim() || 'id',
              whereFilter: whereFilter.trim(),
            },
          }
        : integrationMode === 'sql_query'
          ? {
              sqlConfig: {
                sql: sqlText.trim(),
                params: sqlParams.filter((p) => p.key.trim()),
                watermarkColumn: watermarkColumn.trim() || undefined,
                fetchSize,
                outputColumns: sqlPreviewCols.length
                  ? sqlPreviewCols
                  : existing?.sqlConfig?.outputColumns ?? [{ name: 'id', type: 'BIGINT' }],
              },
            }
          : {
              apiConfig: {
                protocol: apiProtocol,
                method: apiMethod,
                endpointPath: endpointPath.trim() || '/',
                queryParams: queryParams.filter((q) => q.key.trim()),
                headers: apiHeaders.filter((h) => h.key.trim()),
                requestBody,
                paginationType,
                pageParamName,
                sizeParamName,
                pageSize,
                dataJsonPath: dataJsonPath.trim() || '$.data',
                successCondition: successCondition.trim() || undefined,
                extractedFields: apiExtractedFields,
              },
            }),
    };

    onSaveTask(nextTask, Boolean(editingId));
    setDrawerOpen(false);
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (modeFilter !== 'all' && t.integrationMode !== modeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const ds = dataSources.find((d) => d.id === t.sourceId);
        const mod = modules.find((m) => m.id === t.targetModuleId);
        const hay = `${t.name} ${t.code} ${ds?.name ?? ''} ${ds?.dataOrigin ?? ''} ${mod?.name ?? ''} ${t.tableConfig?.sourceTable ?? ''} ${t.apiConfig?.endpointPath ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, modeFilter, searchQuery, dataSources, modules]);

  const countsByMode = {
    table_mapping: tasks.filter((t) => t.integrationMode === 'table_mapping').length,
    sql_query: tasks.filter((t) => t.integrationMode === 'sql_query').length,
    api_http: tasks.filter((t) => t.integrationMode === 'api_http').length,
  };

  if (tableWizardOpen) {
    return (
      <TableMappingWizard
        dataSources={dataSources}
        modules={modules}
        syncRules={syncRules}
        editingTask={tableWizardTask}
        onClose={() => {
          setTableWizardOpen(false);
          setTableWizardTask(null);
        }}
        onSaveTask={onSaveTask}
        onRunTask={onRunTask}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Unified Sync Tasks Card: Compact Filter Bar + Full-Width Table with Sticky Actions */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-4 flex-wrap">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-lg">
            {(
              [
                { id: 'all', label: '全部', count: tasks.length },
                { id: 'table_mapping', label: '数据表映射', count: countsByMode.table_mapping },
                { id: 'sql_query', label: '数据库查询 SQL', count: countsByMode.sql_query },
                { id: 'api_http', label: 'API 接口集成', count: countsByMode.api_http },
              ] as Array<{ id: ModeFilter; label: string; count: number }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                  modeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono tabular-nums text-[11px] ${modeFilter === tab.id ? 'text-blue-600' : 'text-slate-400'}`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索任务名、数据来源、源表或路径..."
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">任务名称</th>
                <th className="py-2.5 px-3 whitespace-nowrap">对接方式</th>
                <th className="py-2.5 px-3 whitespace-nowrap">源端数据源</th>
                <th className="py-2.5 px-3 whitespace-nowrap">目标模块</th>
                <th className="py-2.5 px-3 whitespace-nowrap">调度规则</th>
                <th className="py-2.5 px-3 whitespace-nowrap">最近状态</th>
                <th className="py-2.5 px-3 whitespace-nowrap">最近执行时间</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">累计行数</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">调度</th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap sticky right-0 z-10 bg-slate-50/95 border-l border-slate-200/60">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center">
                    <p className="text-sm font-medium text-slate-900">未找到匹配的同步任务</p>
                    <div className="mt-4 inline-flex items-center gap-2">
                      {(modeFilter !== 'all' || searchQuery.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            setModeFilter('all');
                            setSearchQuery('');
                          }}
                          className="px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                        >
                          重置筛选
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openCreateForm(modeFilter === 'all' ? 'table_mapping' : modeFilter)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>新建同步任务</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const ds = dataSources.find((d) => d.id === task.sourceId);
                  const mod = modules.find((m) => m.id === task.targetModuleId);
                  const rule = syncRules.find((r) => r.id === task.ruleId);
                  const isRunning = Boolean(runningTaskIds[task.id]);
                  const modeMeta = MODE_META[task.integrationMode];
                  const ModeIcon = modeMeta.icon;

                  const modeDetail =
                    task.integrationMode === 'table_mapping'
                      ? task.tableConfig?.sourceTable ?? '-'
                      : task.integrationMode === 'sql_query'
                        ? `${task.sqlConfig?.params.length ?? 0} 个动态参数`
                        : `${task.apiConfig?.method ?? 'GET'} ${task.apiConfig?.endpointPath ?? '/'}`;

                  const statusText = isRunning
                    ? '执行中'
                    : task.lastStatus === 'success'
                      ? '执行成功'
                      : task.lastStatus === 'partial'
                        ? '部分成功'
                        : task.lastStatus === 'failed'
                          ? '执行失败'
                          : '尚未执行';

                  const statusColor = isRunning
                    ? 'text-blue-600'
                    : task.lastStatus === 'success'
                      ? 'text-emerald-700'
                      : task.lastStatus === 'partial'
                        ? 'text-amber-700'
                        : task.lastStatus === 'failed'
                          ? 'text-red-600'
                          : 'text-slate-400';

                  return (
                    <tr key={task.id} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 align-middle max-w-[200px]">
                        <button
                          type="button"
                          onClick={() => openEditForm(task)}
                          title={task.name}
                          className="block w-full text-left text-sm font-semibold text-slate-900 hover:text-blue-700 truncate transition-colors"
                        >
                          {task.name}
                        </button>
                        <div className="mt-0.5 text-xs text-slate-400 font-mono truncate">
                          {task.code}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle max-w-[155px]">
                        <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${modeMeta.badgeClass}`}>
                          <ModeIcon className={`w-3 h-3 shrink-0 ${modeMeta.iconClass}`} />
                          <span>
                            {modeMeta.shortLabel}
                            {task.integrationMode === 'api_http' && task.apiConfig?.protocol
                              ? ` · ${task.apiConfig.protocol}`
                              : ''}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-400 font-mono truncate" title={modeDetail}>
                          {modeDetail}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle max-w-[165px]">
                        <div className="text-[13px] font-medium text-slate-800 truncate" title={ds?.name}>
                          {ds?.name ?? '未知源'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 truncate" title={ds?.dataOrigin}>
                          {ds?.dataOrigin || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle max-w-[165px]">
                        <div className="text-[13px] font-medium text-blue-700 truncate" title={mod?.name}>
                          {mod?.name ?? '未知模块'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 font-mono truncate" title={mod?.targetTable}>
                          {mod?.targetTable ?? '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <div className="text-[13px] font-medium text-slate-800">
                          {rule?.scheduleSummary ? rule.scheduleSummary.replace('自动执行一次', '').replace('定时执行', '') : '未绑定'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 font-mono">
                          {rule?.cronExpression && rule.cronExpression !== '-' ? rule.cronExpression : '手动触发'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        {task.lastRunAt !== '尚未执行' ? (
                          <button
                            type="button"
                            onClick={() => onOpenExecutionLogs(task.name)}
                            className={`text-[13px] font-semibold hover:underline ${statusColor}`}
                            title="查看该任务的执行记录"
                          >
                            {statusText}
                          </button>
                        ) : (
                          <span className={`text-[13px] font-semibold ${statusColor}`}>{statusText}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap font-mono text-xs tabular-nums text-slate-500">
                        {task.lastRunAt !== '尚未执行' ? task.lastRunAt : '-'}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap">
                        <span className="text-[13px] font-semibold font-mono tabular-nums text-slate-800">
                          {task.totalSyncedRows.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-middle text-center whitespace-nowrap">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={task.enabled}
                          aria-label={task.enabled ? '暂停调度' : '开启调度'}
                          title={task.enabled ? '调度已开启，点击暂停' : '调度已暂停，点击开启'}
                          onClick={() => onToggleTask(task.id)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                            task.enabled ? 'bg-blue-600' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                              task.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50/95 border-l border-slate-100/90 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.12)]">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onRunTask(task.id)}
                            disabled={isRunning}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors disabled:opacity-50"
                          >
                            {isRunning ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>立即同步</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenFieldMapping(task.id)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                            <span>字段映射</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(task)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>配置</span>
                          </button>
                          {confirmDeleteId === task.id ? (
                            <span className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTask(task.id);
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
                              onClick={() => setConfirmDeleteId(task.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              title="删除同步任务"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Sync Task Drawer (Full 3-mode configuration) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
          <div className="w-full max-w-3xl bg-white h-full border-l border-slate-200/90 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? '编辑数据同步任务' : '新建数据同步任务'}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Step 1: Integration Mode Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">对接方式</label>
                <div className="grid grid-cols-3 gap-3">
                  {(['table_mapping', 'sql_query', 'api_http'] as IntegrationMode[]).map((mode) => {
                    const meta = MODE_META[mode];
                    const Icon = meta.icon;
                    const active = integrationMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleModeSwitchInForm(mode)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors flex items-center gap-2 ${
                          active
                            ? 'border-blue-600 bg-blue-50/50 text-blue-900'
                            : 'border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${meta.iconClass}`} />
                        <span className="text-xs font-semibold whitespace-nowrap">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Basic Info & Binding */}
              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">同步任务名称 *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：ERP 订单主数据增量同步"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">任务唯一编码</label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="例如：SYNC_ERP_ORDER_01"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {integrationMode === 'api_http' ? '源端 API 数据源 *' : '源端数据库 *'}
                  </label>
                  <select
                    required
                    value={sourceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSourceId(nextId);
                      const ds = dataSources.find((d) => d.id === nextId);
                      if (integrationMode === 'table_mapping' && ds?.tables?.[0]) {
                        setSourceTable(ds.tables[0].tableName);
                      }
                      if (integrationMode === 'api_http' && ds) {
                        setApiProtocol(ds.protocol ?? 'HTTPS');
                        if (ds.sampleEndpoints?.[0]) {
                          setEndpointPath(ds.sampleEndpoints[0].path);
                          setDataJsonPath(ds.sampleEndpoints[0].dataPath);
                          setApiExtractedFields(ds.sampleEndpoints[0].sampleFields);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {(integrationMode === 'api_http' ? apiSources : dbSources).map((ds) => (
                      <option key={ds.id} value={ds.id}>
                        {ds.name} · {ds.dataOrigin} ({ds.category === 'database' ? ds.dbEngine : ds.protocol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">目标功能模块 *</label>
                  <select
                    required
                    value={targetModuleId}
                    onChange={(e) => setTargetModuleId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.targetTable})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">绑定同步规则</label>
                  <select
                    value={ruleId}
                    onChange={(e) => setRuleId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {syncRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.scheduleSummary}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    失败通知地址（Webhook/接收人）
                  </label>
                  <input
                    value={failureNotifyTarget}
                    onChange={(e) => setFailureNotifyTarget(e.target.value)}
                    placeholder="可选，Webhook URL 或接收人邮箱/账号"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Step 3: Mode-specific Configuration */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="text-xs font-semibold text-slate-900">
                  详细参数配置（{MODE_META[integrationMode].label}）
                </div>

                {/* MODE 1: TABLE MAPPING */}
                {integrationMode === 'table_mapping' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">源数据库表 / 视图 *</label>
                        {selectedSource?.tables?.length ? (
                          <select
                            value={sourceTable}
                            onChange={(e) => {
                              setSourceTable(e.target.value);
                              const tbl = selectedSource.tables?.find((t) => t.tableName === e.target.value);
                              const pk = tbl?.columns.find((c) => c.isPrimaryKey)?.name;
                              if (pk) setPrimaryKey(pk);
                            }}
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white"
                          >
                            {selectedSource.tables.map((t) => (
                              <option key={t.tableName} value={t.tableName}>
                                {t.tableName} ({t.comment})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={sourceTable}
                            onChange={(e) => setSourceTable(e.target.value)}
                            placeholder="t_source_table"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">源表主键字段 *</label>
                        <input
                          value={primaryKey}
                          onChange={(e) => setPrimaryKey(e.target.value)}
                          placeholder="如 cust_code / id"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">增量水位线字段（Timestamp / 自增ID）</label>
                        <input
                          value={incrementalColumn}
                          onChange={(e) => setIncrementalColumn(e.target.value)}
                          placeholder="updated_at"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">附加 WHERE 过滤条件（可选）</label>
                        <input
                          value={whereFilter}
                          onChange={(e) => setWhereFilter(e.target.value)}
                          placeholder="如 is_deleted = 0 AND status = 1"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* MODE 2: SQL QUERY */}
                {integrationMode === 'sql_query' && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <label className="text-xs font-medium text-slate-700 mr-1">查询 SQL</label>
                          <button
                            type="button"
                            onClick={() => {
                              const tbl = selectedSource?.tables?.[0]?.tableName ?? 't_source_table';
                              setSqlText(`SELECT *\nFROM ${tbl}\nWHERE updated_at >= '\${last_sync_time}'\nORDER BY updated_at ASC`);
                            }}
                            className="px-2 py-0.5 text-[11px] text-slate-600 border border-slate-200 hover:bg-slate-50 rounded"
                          >
                            单表增量模板
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSqlText(
                                `SELECT\n  a.order_no,\n  a.cust_name,\n  COALESCE(SUM(b.paid_amount), 0) AS paid_amount,\n  a.modify_time AS sync_modified_at\nFROM ods_order_wide a\nLEFT JOIN ods_ar_invoice b ON a.order_no = b.order_no\nWHERE a.modify_time >= '\${last_sync_time}'\nGROUP BY a.order_no, a.cust_name, a.modify_time`,
                              );
                            }}
                            className="px-2 py-0.5 text-[11px] text-slate-600 border border-slate-200 hover:bg-slate-50 rounded"
                          >
                            双表汇总模板
                          </button>
                          <button
                            type="button"
                            onClick={() => setSqlText((prev) => `${prev}\n-- 水位线参数: '\${last_sync_time}'`)}
                            className="px-2 py-0.5 text-[11px] font-mono text-blue-700 bg-blue-50/70 hover:bg-blue-100/70 rounded"
                          >
                            + {'${last_sync_time}'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSqlText((prev) => `${prev}\n-- 业务日期参数: '\${biz_date}'`)}
                            className="px-2 py-0.5 text-[11px] font-mono text-blue-700 bg-blue-50/70 hover:bg-blue-100/70 rounded"
                          >
                            + {'${biz_date}'}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleRunSqlPreview}
                          disabled={sqlRunning}
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          {sqlRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                          <span>试运行预览</span>
                        </button>
                      </div>
                      <textarea
                        rows={8}
                        value={sqlText}
                        onChange={(e) => setSqlText(e.target.value)}
                        spellCheck={false}
                        className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed bg-slate-900 text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium text-slate-700">SQL 绑定参数列表</label>
                        <button
                          type="button"
                          onClick={() => setSqlParams([...sqlParams, { key: '', value: '', description: '' }])}
                          className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                        >
                          + 添加参数
                        </button>
                      </div>
                      <div className="space-y-2">
                        {sqlParams.map((p, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              value={p.key}
                              onChange={(e) =>
                                setSqlParams(sqlParams.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)))
                              }
                              placeholder="变量名"
                              className="col-span-4 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                            />
                            <input
                              value={p.value}
                              onChange={(e) =>
                                setSqlParams(sqlParams.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)))
                              }
                              placeholder="调试默认值"
                              className="col-span-4 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                            />
                            <input
                              value={p.description}
                              onChange={(e) =>
                                setSqlParams(sqlParams.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)))
                              }
                              placeholder="说明"
                              className="col-span-3 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                            />
                            <button
                              type="button"
                              onClick={() => setSqlParams(sqlParams.filter((_, i) => i !== idx))}
                              className="col-span-1 p-1 text-slate-400 hover:text-red-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 items-start">
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">水位线推进字段</label>
                        <input
                          value={watermarkColumn}
                          onChange={(e) => setWatermarkColumn(e.target.value)}
                          placeholder="如 sync_modified_at / updated_at"
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          同步成功后取结果集该列最大值，自动更新下次的 {'${last_sync_time}'}
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">流式游标 FetchSize</label>
                        <input
                          type="number"
                          value={fetchSize}
                          onChange={(e) => setFetchSize(Number(e.target.value))}
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
                        />
                      </div>
                    </div>

                    {sqlPreviewRows && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                          <span>SQL 试运行结果预览（自动解析 {sqlPreviewCols.length} 个输出列用于字段映射）</span>
                          <span className="font-mono text-emerald-700">返回 3 条采样</span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs font-mono">
                            <thead>
                              <tr className="border-b border-slate-100 text-slate-500">
                                {sqlPreviewCols.map((c) => (
                                  <th key={c.name} className="py-2 px-3 font-medium whitespace-nowrap">
                                    {c.name} <span className="text-slate-400">({c.type})</span>
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {sqlPreviewRows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {sqlPreviewCols.map((c) => (
                                    <td key={c.name} className="py-2 px-3 text-slate-800 whitespace-nowrap">
                                      {row[c.name]}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* MODE 3: API HTTP / HTTPS */}
                {integrationMode === 'api_http' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-12 gap-3">
                      <div className="col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">协议</label>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                          {(['HTTPS', 'HTTP'] as ApiProtocol[]).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setApiProtocol(p)}
                              className={`py-1.5 text-xs font-mono font-medium rounded-md ${
                                apiProtocol === p ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Method</label>
                        <select
                          value={apiMethod}
                          onChange={(e) => setApiMethod(e.target.value as 'GET' | 'POST' | 'PUT')}
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                          <option value="PUT">PUT</option>
                        </select>
                      </div>
                      <div className="col-span-7">
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">接口路径 (Endpoint Path) *</label>
                        <input
                          required
                          value={endpointPath}
                          onChange={(e) => setEndpointPath(e.target.value)}
                          placeholder="/directory/employees/incremental"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">分页策略</label>
                        <select
                          value={paginationType}
                          onChange={(e) =>
                            setPaginationType(e.target.value as 'none' | 'page_size' | 'offset_limit' | 'cursor')
                          }
                          className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="cursor">游标 (Cursor)</option>
                          <option value="page_size">页码 (Page/Size)</option>
                          <option value="offset_limit">偏移 (Offset/Limit)</option>
                          <option value="none">不分页</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">页码/游标参数</label>
                        <input
                          value={pageParamName}
                          onChange={(e) => setPageParamName(e.target.value)}
                          placeholder="cursor / pageNo"
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">条数参数名</label>
                        <input
                          value={sizeParamName}
                          onChange={(e) => setSizeParamName(e.target.value)}
                          placeholder="limit / pageSize"
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">每页条数</label>
                        <input
                          type="number"
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 items-start">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">数据根 JSONPath</label>
                        <input
                          value={dataJsonPath}
                          onChange={(e) => setDataJsonPath(e.target.value)}
                          placeholder="$.data.items"
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">业务成功码判定</label>
                        <input
                          value={successCondition}
                          onChange={(e) => setSuccessCondition(e.target.value)}
                          placeholder="如 $.code == 0"
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          校验 HTTP 200 下的实际业务成功状态，留空仅校验 HTTP 2xx
                        </p>
                      </div>
                    </div>

                    {/* Query Params & Headers Editors */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-slate-700">URL 查询参数 (Query)</label>
                          <button
                            type="button"
                            onClick={() => setQueryParams([...queryParams, { key: '', value: '' }])}
                            className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                          >
                            + 添加参数
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {queryParams.length === 0 ? (
                            <div className="text-xs text-slate-400 py-1.5">暂无查询参数</div>
                          ) : (
                            queryParams.map((q, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <input
                                  value={q.key}
                                  onChange={(e) =>
                                    setQueryParams(
                                      queryParams.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                                    )
                                  }
                                  placeholder="参数名"
                                  className="w-2/5 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                                />
                                <input
                                  value={q.value}
                                  onChange={(e) =>
                                    setQueryParams(
                                      queryParams.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                                    )
                                  }
                                  placeholder="参数值"
                                  className="flex-1 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => setQueryParams(queryParams.filter((_, i) => i !== idx))}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-slate-700">自定义请求头 (Headers)</label>
                          <button
                            type="button"
                            onClick={() => setApiHeaders([...apiHeaders, { key: '', value: '' }])}
                            className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                          >
                            + 添加 Header
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {apiHeaders.length === 0 ? (
                            <div className="text-xs text-slate-400 py-1.5">继承数据源默认请求头</div>
                          ) : (
                            apiHeaders.map((h, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <input
                                  value={h.key}
                                  onChange={(e) =>
                                    setApiHeaders(
                                      apiHeaders.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                                    )
                                  }
                                  placeholder="Header"
                                  className="w-2/5 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                                />
                                <input
                                  value={h.value}
                                  onChange={(e) =>
                                    setApiHeaders(
                                      apiHeaders.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                                    )
                                  }
                                  placeholder="Value"
                                  className="flex-1 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => setApiHeaders(apiHeaders.filter((_, i) => i !== idx))}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {apiMethod !== 'GET' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          JSON 请求体模板 (Request Body)
                        </label>
                        <textarea
                          rows={4}
                          value={requestBody}
                          onChange={(e) => setRequestBody(e.target.value)}
                          placeholder='{"since": "${last_sync_time}", "pageSize": 100}'
                          className="w-full px-3 py-2 text-xs font-mono bg-slate-900 text-slate-100 rounded-lg border border-slate-800"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-500 font-mono truncate max-w-md">
                        完整地址：{selectedSource?.baseUrl ?? `${apiProtocol.toLowerCase()}://...`}{endpointPath}
                      </span>
                      <button
                        type="button"
                        onClick={handleRunApiTest}
                        disabled={apiTesting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        {apiTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>发送调试请求并解析字段</span>
                      </button>
                    </div>

                    {apiPreviewJson && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs flex items-center justify-between">
                          <span className="text-slate-700 font-medium">
                            响应预览 · {apiProtocol} 200 OK · 提取 {apiExtractedFields.length} 个 JSONPath 字段
                          </span>
                          <span className="font-mono text-emerald-700">
                            {successCondition.trim() ? `业务校验 (${successCondition.trim()}) 通过` : 'JSONPath 匹配成功'}
                          </span>
                        </div>
                        <pre className="p-3.5 text-xs font-mono bg-slate-900 text-slate-100 overflow-x-auto max-h-48">
                          {apiPreviewJson}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">任务备注说明</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="补充说明该同步任务的业务背景或注意事项"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  {editingId ? '保存任务配置' : '创建并启用同步任务'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
