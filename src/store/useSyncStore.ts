import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_BUSINESS_MODULES,
  INITIAL_DATA_SOURCES,
  INITIAL_EXECUTION_RECORDS,
  INITIAL_SYNC_RULES,
  INITIAL_SYNC_TASKS,
} from '../data/seedData';
import {
  BusinessModule,
  DataSource,
  ExecutionRecord,
  FieldMappingItem,
  ModuleApiEndpoint,
  SyncRule,
  SyncTask,
  TargetField,
} from '../types/sync';

const STORAGE_KEY = 'datasync_hub_state_v3';

interface PersistedState {
  dataSources: DataSource[];
  modules: BusinessModule[];
  syncRules: SyncRule[];
  syncTasks: SyncTask[];
  executionRecords: ExecutionRecord[];
}

function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('datasync_hub_state_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.dataSources) && Array.isArray(parsed.syncTasks)) {
        const seedSourceById = new Map(INITIAL_DATA_SOURCES.map((d) => [d.id, d]));
        const seedTaskById = new Map(INITIAL_SYNC_TASKS.map((t) => [t.id, t]));
        const hydratedSources = parsed.dataSources.map((ds) => {
          const legacy = ds as DataSource & { organizationName?: string };
          const seed = seedSourceById.get(ds.id);
          return {
            ...ds,
            dataOrigin: ds.dataOrigin || legacy.organizationName || seed?.dataOrigin || '默认来源',
            oauthTokenUrl: ds.oauthTokenUrl ?? seed?.oauthTokenUrl,
            oauthClientId: ds.oauthClientId ?? seed?.oauthClientId,
            oauthClientSecretMask: ds.oauthClientSecretMask ?? seed?.oauthClientSecretMask,
            oauthScope: ds.oauthScope ?? seed?.oauthScope,
          };
        });
        const hydratedTasks = parsed.syncTasks.map((t) => {
          const seed = seedTaskById.get(t.id);
          return {
            ...t,
            failureNotifyTarget: t.failureNotifyTarget ?? seed?.failureNotifyTarget,
            sqlConfig: t.sqlConfig
              ? {
                  ...t.sqlConfig,
                  watermarkColumn: t.sqlConfig.watermarkColumn ?? seed?.sqlConfig?.watermarkColumn,
                }
              : undefined,
            apiConfig: t.apiConfig
              ? {
                  ...t.apiConfig,
                  successCondition: t.apiConfig.successCondition ?? seed?.apiConfig?.successCondition,
                }
              : undefined,
          };
        });
        return {
          dataSources: hydratedSources,
          modules: parsed.modules ?? INITIAL_BUSINESS_MODULES,
          syncRules: parsed.syncRules ?? INITIAL_SYNC_RULES,
          syncTasks: hydratedTasks,
          executionRecords: parsed.executionRecords ?? INITIAL_EXECUTION_RECORDS,
        };
      }
    }
  } catch {
    // Ignore corrupted storage and fall back to seed data
  }
  return {
    dataSources: INITIAL_DATA_SOURCES,
    modules: INITIAL_BUSINESS_MODULES,
    syncRules: INITIAL_SYNC_RULES,
    syncTasks: INITIAL_SYNC_TASKS,
    executionRecords: INITIAL_EXECUTION_RECORDS,
  };
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function useSyncStore() {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [runningTaskIds, setRunningTaskIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const showToast = useCallback((type: ToastNotice['type'], message: string) => {
    const id = genId('toast');
    setToast({ id, type, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  // --- Data Sources CRUD & Testing ---
  const saveDataSource = useCallback(
    (ds: DataSource, isEdit: boolean) => {
      setState((prev) => ({
        ...prev,
        dataSources: isEdit
          ? prev.dataSources.map((item) => (item.id === ds.id ? ds : item))
          : [ds, ...prev.dataSources],
      }));
      showToast('success', isEdit ? `已更新数据源「${ds.name}」` : `已新增数据源「${ds.name}」`);
    },
    [showToast],
  );

  const deleteDataSource = useCallback(
    (id: string) => {
      const target = state.dataSources.find((d) => d.id === id);
      if (!target) return;
      const referenced = state.syncTasks.some((t) => t.sourceId === id);
      if (referenced) {
        showToast('error', `无法删除「${target.name}」：仍有同步任务正在引用该数据源。`);
        return;
      }
      setState((prev) => ({
        ...prev,
        dataSources: prev.dataSources.filter((d) => d.id !== id),
      }));
      showToast('success', `已删除数据源「${target.name}」`);
    },
    [state.dataSources, state.syncTasks, showToast],
  );

  const testDataSourceConnection = useCallback(
    async (id: string): Promise<{ ok: boolean; latencyMs: number; message: string }> => {
      const target = state.dataSources.find((d) => d.id === id);
      if (!target) return { ok: false, latencyMs: 0, message: '数据源不存在' };

      const simulatedLatency =
        target.category === 'database' ? 14 + Math.floor(Math.random() * 32) : 28 + Math.floor(Math.random() * 68);
      await new Promise((r) => window.setTimeout(r, 420));

      const hasValidAddress =
        target.category === 'database'
          ? Boolean(target.host && target.host.trim().length > 3)
          : Boolean(target.baseUrl && /^https?:\/\//i.test(target.baseUrl));

      const testedAt = nowFormatted();
      const nextStatus: DataSource['status'] = hasValidAddress ? 'online' : 'error';

      setState((prev) => ({
        ...prev,
        dataSources: prev.dataSources.map((d) =>
          d.id === id
            ? { ...d, status: nextStatus, lastTestedAt: testedAt, lastLatencyMs: simulatedLatency }
            : d,
        ),
      }));

      const message = hasValidAddress
        ? `${target.category === 'database' ? `${target.dbEngine} 数据库` : `${target.protocol} 接口`}连通正常，耗时 ${simulatedLatency}ms`
        : '地址格式异常或远端拒绝握手，请检查主机与协议配置';

      showToast(hasValidAddress ? 'success' : 'error', message);
      return { ok: hasValidAddress, latencyMs: simulatedLatency, message };
    },
    [state.dataSources, showToast],
  );

  // --- Business Modules & APIs ---
  const saveModule = useCallback(
    (mod: BusinessModule, isEdit: boolean) => {
      setState((prev) => ({
        ...prev,
        modules: isEdit ? prev.modules.map((m) => (m.id === mod.id ? mod : m)) : [mod, ...prev.modules],
      }));
      showToast('success', isEdit ? `已更新模块「${mod.name}」` : `已新增功能模块「${mod.name}」`);
    },
    [showToast],
  );

  const deleteModule = useCallback(
    (moduleId: string) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      if (!mod) return;
      if (state.syncTasks.some((t) => t.targetModuleId === moduleId)) {
        showToast('error', `无法删除「${mod.name}」：仍有同步任务指向该模块。`);
        return;
      }
      setState((prev) => ({
        ...prev,
        modules: prev.modules.filter((m) => m.id !== moduleId),
      }));
      showToast('success', `已删除功能模块「${mod.name}」`);
    },
    [state.modules, state.syncTasks, showToast],
  );

  const addFieldToModule = useCallback(
    (moduleId: string, field: TargetField) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      if (!mod) return;
      setState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) => (m.id === moduleId ? { ...m, fields: [...m.fields, field] } : m)),
      }));
      showToast('success', `已向「${mod.name}」添加目标字段 ${field.name}`);
    },
    [state.modules, showToast],
  );

  const removeFieldFromModule = useCallback(
    (moduleId: string, fieldId: string) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      const field = mod?.fields.find((f) => f.id === fieldId);
      if (!mod || !field) return;
      setState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === moduleId ? { ...m, fields: m.fields.filter((f) => f.id !== fieldId) } : m,
        ),
      }));
      showToast('success', `已移除字段 ${field.name}`);
    },
    [state.modules, showToast],
  );

  const addEndpointToModule = useCallback(
    (moduleId: string, endpoint: ModuleApiEndpoint) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      if (!mod) return;
      setState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) => (m.id === moduleId ? { ...m, endpoints: [...m.endpoints, endpoint] } : m)),
      }));
      showToast('success', `已注册业务接口「${endpoint.name}」`);
    },
    [state.modules, showToast],
  );

  const toggleEndpointStatus = useCallback(
    (moduleId: string, endpointId: string) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      const ep = mod?.endpoints.find((e) => e.id === endpointId);
      if (!mod || !ep) return;
      const nextStatus: ModuleApiEndpoint['status'] = ep.status === 'active' ? 'deprecated' : 'active';
      setState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === moduleId
            ? {
                ...m,
                endpoints: m.endpoints.map((e) => (e.id === endpointId ? { ...e, status: nextStatus } : e)),
              }
            : m,
        ),
      }));
      showToast('info', `接口「${ep.name}」已${nextStatus === 'active' ? '启用' : '停用'}`);
    },
    [state.modules, showToast],
  );

  const deleteEndpointFromModule = useCallback(
    (moduleId: string, endpointId: string) => {
      const mod = state.modules.find((m) => m.id === moduleId);
      const ep = mod?.endpoints.find((e) => e.id === endpointId);
      if (!mod || !ep) return;
      setState((prev) => ({
        ...prev,
        modules: prev.modules.map((m) =>
          m.id === moduleId ? { ...m, endpoints: m.endpoints.filter((e) => e.id !== endpointId) } : m,
        ),
      }));
      showToast('success', `已删除接口「${ep.name}」`);
    },
    [state.modules, showToast],
  );

  // --- Sync Rules ---
  const saveSyncRule = useCallback(
    (rule: SyncRule, isEdit: boolean) => {
      setState((prev) => ({
        ...prev,
        syncRules: isEdit ? prev.syncRules.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...prev.syncRules],
      }));
      showToast('success', isEdit ? `已更新同步规则「${rule.name}」` : `已新建同步规则「${rule.name}」`);
    },
    [showToast],
  );

  const toggleSyncRule = useCallback(
    (id: string) => {
      const target = state.syncRules.find((r) => r.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      setState((prev) => ({
        ...prev,
        syncRules: prev.syncRules.map((r) =>
          r.id === id ? { ...r, enabled: nextEnabled, updatedAt: nowFormatted() } : r,
        ),
      }));
      showToast('info', `已${nextEnabled ? '启用' : '停用'}规则「${target.name}」`);
    },
    [state.syncRules, showToast],
  );

  const deleteSyncRule = useCallback(
    (id: string) => {
      const target = state.syncRules.find((r) => r.id === id);
      if (!target) return;
      if (state.syncTasks.some((t) => t.ruleId === id)) {
        showToast('error', `无法删除「${target.name}」：已有同步任务绑定该规则。`);
        return;
      }
      setState((prev) => ({
        ...prev,
        syncRules: prev.syncRules.filter((r) => r.id !== id),
      }));
      showToast('success', `已删除同步规则「${target.name}」`);
    },
    [state.syncRules, state.syncTasks, showToast],
  );

  // --- Sync Tasks CRUD & Execution Engine ---
  const saveSyncTask = useCallback(
    (task: SyncTask, isEdit: boolean) => {
      setState((prev) => ({
        ...prev,
        syncTasks: isEdit ? prev.syncTasks.map((t) => (t.id === task.id ? task : t)) : [task, ...prev.syncTasks],
      }));
      showToast('success', isEdit ? `已保存同步任务「${task.name}」` : `已创建同步任务「${task.name}」`);
    },
    [showToast],
  );

  const toggleSyncTask = useCallback(
    (id: string) => {
      const target = state.syncTasks.find((t) => t.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      setState((prev) => ({
        ...prev,
        syncTasks: prev.syncTasks.map((t) => (t.id === id ? { ...t, enabled: nextEnabled } : t)),
      }));
      showToast('info', `已${nextEnabled ? '开启' : '暂停'}任务「${target.name}」`);
    },
    [state.syncTasks, showToast],
  );

  const deleteSyncTask = useCallback(
    (id: string) => {
      const target = state.syncTasks.find((t) => t.id === id);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        syncTasks: prev.syncTasks.filter((t) => t.id !== id),
      }));
      showToast('success', `已删除同步任务「${target.name}」`);
    },
    [state.syncTasks, showToast],
  );

  const saveTaskMappings = useCallback(
    (taskId: string, mappings: FieldMappingItem[]) => {
      const target = state.syncTasks.find((t) => t.id === taskId);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        syncTasks: prev.syncTasks.map((t) => (t.id === taskId ? { ...t, fieldMappings: mappings } : t)),
      }));
      showToast('success', `已保存「${target.name}」的 ${mappings.length} 条字段映射规则`);
    },
    [state.syncTasks, showToast],
  );

  const runSyncTask = useCallback(
    async (
      taskId: string,
      triggerType: ExecutionRecord['triggerType'] = '手动触发',
      taskOverride?: SyncTask,
    ) => {
      const task = taskOverride ?? state.syncTasks.find((t) => t.id === taskId);
      if (!task || runningTaskIds[taskId]) return;

      const ds = state.dataSources.find((d) => d.id === task.sourceId);
      const mod = state.modules.find((m) => m.id === task.targetModuleId);
      const rule = state.syncRules.find((r) => r.id === task.ruleId);

      setRunningTaskIds((prev) => ({ ...prev, [taskId]: true }));
      showToast('info', `正在执行同步任务「${task.name}」...`);

      await new Promise((r) => window.setTimeout(r, 950));

      const startTime = nowFormatted();
      const readCount =
        task.integrationMode === 'api_http'
          ? 35 + Math.floor(Math.random() * 140)
          : task.integrationMode === 'sql_query'
            ? 240 + Math.floor(Math.random() * 980)
            : 120 + Math.floor(Math.random() * 640);
      const dirtyCount = task.fieldMappings.length === 0 ? Math.min(readCount, 5) : 0;
      const validCount = readCount - dirtyCount;
      const insertCount = Math.max(1, Math.floor(validCount * 0.16));
      const updateCount = Math.max(0, validCount - insertCount);
      const durationMs = 680 + Math.floor(Math.random() * 1650);
      const status: ExecutionRecord['status'] = dirtyCount > 0 ? 'partial' : 'success';

      const sourceStepDetail =
        task.integrationMode === 'table_mapping'
          ? `直连 ${ds?.dbEngine ?? 'DB'} 表 ${task.tableConfig?.sourceTable ?? '-'}，增量读取 ${readCount} 行`
          : task.integrationMode === 'sql_query'
            ? `在 ${ds?.name ?? '数据库'} 执行自定义 SQL，返回 ${readCount} 行结果集`
            : `${task.apiConfig?.protocol ?? 'HTTPS'} ${task.apiConfig?.method ?? 'GET'} ${task.apiConfig?.endpointPath ?? '/'}${task.apiConfig?.successCondition ? `（校验 ${task.apiConfig.successCondition} 通过）` : ''}，解析 ${task.apiConfig?.dataJsonPath ?? '$.data'} 共 ${readCount} 条`;

      const watermarkCol = task.sqlConfig?.watermarkColumn || task.tableConfig?.incrementalColumn;
      const checkpointLabel =
        task.integrationMode === 'api_http'
          ? `cursor=${btoa(`offset:${readCount}`).slice(0, 16)}`
          : watermarkCol
            ? `${watermarkCol}=${startTime}`
            : `watermark=${startTime}`;

      const record: ExecutionRecord = {
        id: genId('exec'),
        taskId: task.id,
        taskName: task.name,
        integrationMode: task.integrationMode,
        sourceName: ds?.name ?? '未知数据源',
        targetModuleName: mod?.name ?? '未知模块',
        triggerType,
        status,
        startTime,
        durationMs,
        readCount,
        insertCount,
        updateCount,
        dirtyCount,
        checkpoint: checkpointLabel,
        steps: [
          {
            name: task.integrationMode === 'api_http' ? '鉴权与建立连接' : '建立源库连接',
            status: 'success',
            durationMs: 28,
            detail: `${ds?.name ?? '源端'} 握手成功`,
          },
          {
            name:
              task.integrationMode === 'table_mapping'
                ? '拉取源表数据'
                : task.integrationMode === 'sql_query'
                  ? '执行数据库 SQL'
                  : '调用 API 拉取数据',
            status: 'success',
            durationMs: Math.round(durationMs * 0.36),
            detail: sourceStepDetail,
          },
          {
            name: '字段映射与转换',
            status: dirtyCount > 0 ? 'warning' : 'success',
            durationMs: Math.round(durationMs * 0.22),
            detail: `执行 ${task.fieldMappings.length} 条字段映射，拦截脏数据 ${dirtyCount} 条`,
          },
          {
            name: '写入目标功能模块',
            status: 'success',
            durationMs: Math.round(durationMs * 0.38),
            detail: `写入 ${mod?.targetTable ?? '目标表'}（新增 ${insertCount} / 更新 ${updateCount}，批次 ${rule?.batchSize ?? 1000}）`,
          },
          {
            name: '提交同步水位线',
            status: 'success',
            durationMs: 24,
            detail: watermarkCol
              ? `按列 ${watermarkCol} 最大值推进至 ${startTime}`
              : `水位线已更新至 ${startTime}`,
          },
        ],
        logs: [
          `[${startTime.slice(11)}] [INFO] ${triggerType}任务 ${task.code} (${task.name})`,
          `[${startTime.slice(11)}] [INFO] ${sourceStepDetail}`,
          `[${startTime.slice(11)}] [INFO] 字段映射校验完成：有效 ${validCount} 条，脏数据 ${dirtyCount} 条`,
          `[${startTime.slice(11)}] [INFO] 目标模块「${mod?.name ?? ''}」写入完成，总耗时 ${durationMs}ms`,
        ],
        dirtySamples:
          dirtyCount > 0
            ? [
                {
                  rowIndex: 1,
                  primaryKeyValue: 'UNMAPPED-001',
                  fieldName: '*',
                  reason: '当前任务尚未配置字段映射规则',
                  rawPayload: '{"warning":"请先前往字段映射模块配置字段对应关系"}',
                },
              ]
            : [],
      };

      setState((prev) => ({
        ...prev,
        syncTasks: prev.syncTasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                lastRunAt: startTime,
                lastStatus: status,
                lastDurationMs: durationMs,
                lastRowCount: validCount,
                totalSyncedRows: t.totalSyncedRows + validCount,
              }
            : t,
        ),
        executionRecords: [record, ...prev.executionRecords],
      }));

      setRunningTaskIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      showToast('success', `「${task.name}」同步完成：写入 ${validCount} 条，耗时 ${durationMs}ms`);
    },
    [state.syncTasks, state.dataSources, state.modules, state.syncRules, runningTaskIds, showToast],
  );

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      dataSources: INITIAL_DATA_SOURCES,
      modules: INITIAL_BUSINESS_MODULES,
      syncRules: INITIAL_SYNC_RULES,
      syncTasks: INITIAL_SYNC_TASKS,
      executionRecords: INITIAL_EXECUTION_RECORDS,
    });
    showToast('info', '已重置为初始演示数据集');
  }, [showToast]);

  return {
    ...state,
    runningTaskIds,
    toast,
    notify: showToast,
    dismissToast: () => setToast(null),
    saveDataSource,
    deleteDataSource,
    testDataSourceConnection,
    saveModule,
    deleteModule,
    addFieldToModule,
    removeFieldFromModule,
    addEndpointToModule,
    toggleEndpointStatus,
    deleteEndpointFromModule,
    saveSyncRule,
    toggleSyncRule,
    deleteSyncRule,
    saveSyncTask,
    toggleSyncTask,
    deleteSyncTask,
    saveTaskMappings,
    runSyncTask,
    resetDemoData,
  };
}
