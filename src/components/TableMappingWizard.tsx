import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Database,
  FolderOpen,
  Loader2,
  Play,
  Save,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  BusinessModule,
  DataSource,
  SyncRule,
  SyncTask,
  TableRowMappingSpec,
} from '../types/sync';

interface TableMappingWizardProps {
  dataSources: DataSource[];
  modules: BusinessModule[];
  syncRules: SyncRule[];
  editingTask?: SyncTask | null;
  onClose: () => void;
  onSaveTask: (task: SyncTask, isEdit: boolean) => void;
  onRunTask: (taskId: string, taskOverride?: SyncTask) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface SavedProfile {
  id: string;
  name: string;
  savedAt: string;
  sourceId: string;
  sourceDb: string;
  targetTargetType: 'database' | 'module';
  targetSourceId: string;
  targetDb: string;
  deployMode: 'preview' | 'deploy';
  tableRows: TableRowMappingSpec[];
  options: {
    insertRecords: boolean;
    updateRecords: boolean;
    deleteRecords: boolean;
    useTransaction: boolean;
    continueOnError: boolean;
  };
}

interface DiffSummaryRow {
  sourceTable: string;
  targetTable: string;
  insertCount: number;
  updateCount: number;
  deleteCount: number;
  identicalCount: number;
  previewSql: string;
}

const PROFILES_STORAGE_KEY = 'datasync_table_profiles_v1';

function loadSavedProfiles(): SavedProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as SavedProfile[];
  } catch {
    // ignore
  }
  return [];
}

export const TableMappingWizard: React.FC<TableMappingWizardProps> = ({
  dataSources,
  modules,
  syncRules,
  editingTask,
  onClose,
  onSaveTask,
  onRunTask,
  onNotify,
}) => {
  const dbSources = useMemo(
    () => dataSources.filter((d) => d.category === 'database'),
    [dataSources],
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  // 防止加载 Profile 后被 sourceId 变化触发的 useEffect 覆盖 tableRows
  const skipNextResetRef = useRef(false);

  // Step 1: Source & Target connections
  const [sourceId, setSourceId] = useState<string>(
    editingTask?.sourceId || dbSources[0]?.id || '',
  );
  const [sourceDb, setSourceDb] = useState<string>(() => {
    const ds = dbSources.find((d) => d.id === (editingTask?.sourceId || dbSources[0]?.id));
    return editingTask?.tableConfig?.sourceDatabase || ds?.databaseName || 'erp_trade_core';
  });

  const [targetSourceId, setTargetSourceId] = useState<string>(
    editingTask?.tableConfig?.targetSourceId || dbSources[1]?.id || dbSources[0]?.id || '',
  );
  const [targetDb, setTargetDb] = useState<string>(() => {
    const targetDs = dbSources.find(
      (d) => d.id === (editingTask?.tableConfig?.targetSourceId || dbSources[1]?.id || dbSources[0]?.id),
    );
    return editingTask?.tableConfig?.targetDatabase || targetDs?.databaseName || 'enterprise_ods';
  });

  const [taskName, setTaskName] = useState<string>(editingTask?.name || '');
  const [targetModuleId, setTargetModuleId] = useState<string>(
    editingTask?.targetModuleId || modules[0]?.id || '',
  );
  const [ruleId, setRuleId] = useState<string>(
    editingTask?.ruleId || syncRules[0]?.id || '',
  );
  const [failureNotifyTarget, setFailureNotifyTarget] = useState<string>(
    editingTask?.failureNotifyTarget || '',
  );

  // Step 2: Table mapping matrix
  const [tableRows, setTableRows] = useState<TableRowMappingSpec[]>([]);
  const [activeRowTable, setActiveRowTable] = useState<string>('');
  const [tableSearch, setTableSearch] = useState('');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [deployMode, setDeployMode] = useState<'preview' | 'deploy'>(
    editingTask?.tableConfig?.deployMode || 'preview',
  );

  // Sync Options modal
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [options, setOptions] = useState({
    insertRecords: editingTask?.tableConfig?.options?.insertRecords ?? true,
    updateRecords: editingTask?.tableConfig?.options?.updateRecords ?? true,
    deleteRecords: editingTask?.tableConfig?.options?.deleteRecords ?? false,
    useTransaction: editingTask?.tableConfig?.options?.useTransaction ?? true,
    continueOnError: editingTask?.tableConfig?.options?.continueOnError ?? false,
  });

  // Key / Field mapping sub-modals
  const [keyModalTable, setKeyModalTable] = useState<string | null>(null);
  const [fieldModalTable, setFieldModalTable] = useState<string | null>(null);

  // Profiles Save/Load
  const [profiles, setProfiles] = useState<SavedProfile[]>(loadSavedProfiles);
  const [profileModalMode, setProfileModalMode] = useState<'save' | 'load' | null>(null);
  const [profileNameInput, setProfileNameInput] = useState('');

  // Step 3: Compare & Preview
  const [comparing, setComparing] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [diffRows, setDiffRows] = useState<DiffSummaryRow[]>([]);
  const [selectedDiffTable, setSelectedDiffTable] = useState<string>('');

  const isSameEndpoint = Boolean(sourceId && sourceId === targetSourceId && sourceDb === targetDb);

  useEffect(() => {
    if (!optionsOpen && !keyModalTable && !fieldModalTable && !profileModalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOptionsOpen(false);
        setKeyModalTable(null);
        setFieldModalTable(null);
        setProfileModalMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [optionsOpen, keyModalTable, fieldModalTable, profileModalMode]);

  const sourceDs = useMemo(
    () => dbSources.find((d) => d.id === sourceId) ?? dbSources[0],
    [dbSources, sourceId],
  );
  const targetDs = useMemo(
    () => dbSources.find((d) => d.id === targetSourceId) ?? dbSources[1] ?? dbSources[0],
    [dbSources, targetSourceId],
  );

  const sourceDatabases = useMemo(() => {
    if (!sourceDs) return [];
    const base = sourceDs.databaseName ? [sourceDs.databaseName] : [];
    const extras =
      sourceDs.id === 'ds-erp-mysql'
        ? ['erp_trade_core', 'erp_master_data', 'erp_wms_prod']
        : sourceDs.id === 'ds-dw-pg'
          ? ['enterprise_ods', 'dw_dwd_trade', 'dw_ads_bi']
          : [sourceDs.databaseName || 'default_db', 'archive_db'];
    return Array.from(new Set([...base, ...extras]));
  }, [sourceDs]);

  const targetDatabases = useMemo(() => {
    if (!targetDs) return [];
    const base = targetDs.databaseName ? [targetDs.databaseName] : [];
    const extras =
      targetDs.id === 'ds-dw-pg'
        ? ['enterprise_ods', 'ods_crm_sync', 'ods_trade_mirror']
        : targetDs.id === 'ds-erp-mysql'
          ? ['erp_trade_core', 'erp_staging_test']
          : [targetDs.databaseName || 'target_db', 'sync_replica'];
    return Array.from(new Set([...base, ...extras]));
  }, [targetDs]);

  const targetAvailableTables = useMemo(() => {
    const dsTables = (targetDs?.tables ?? []).map((t) => t.tableName);
    const modTables = modules.map((m) => m.targetTable);
    const srcMirrors = (sourceDs?.tables ?? []).map((t) => t.tableName);
    return Array.from(new Set([...modTables, ...dsTables, ...srcMirrors]));
  }, [targetDs, modules, sourceDs]);

  // Synchronize tableRows when sourceDs changes
  useEffect(() => {
    if (skipNextResetRef.current) {
      skipNextResetRef.current = false;
      return;
    }

    const srcTables = sourceDs?.tables ?? [];
    if (editingTask?.tableConfig?.tableMappings?.length && sourceId === editingTask.sourceId) {
      setTableRows(editingTask.tableConfig.tableMappings);
      setActiveRowTable(editingTask.tableConfig.tableMappings[0]?.sourceTable || '');
      return;
    }

    const initial: TableRowMappingSpec[] = srcTables.map((tbl, idx) => {
      const isEditingTarget = editingTask?.tableConfig?.sourceTable === tbl.tableName;
      const defaultSelected = editingTask ? isEditingTarget : idx < 2;
      const pkCols = tbl.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
      const matchedTarget =
        isEditingTarget
          ? modules.find((m) => m.id === editingTask?.targetModuleId)?.targetTable || tbl.tableName
          : defaultSelected
            ? tbl.tableName === 't_customer_master'
              ? 'biz_crm_customer'
              : tbl.tableName === 't_wms_sku_stock'
                ? 'biz_wms_inventory'
                : tbl.tableName
            : '';

      return {
        sourceTable: tbl.tableName,
        selected: defaultSelected,
        targetTable: matchedTarget,
        keyMappingMode: 'default',
        keyColumns: pkCols.length ? pkCols : [tbl.columns[0]?.name || 'id'],
        fieldMappingMode: 'default',
        customFieldPairs: tbl.columns.map((c) => ({
          source: c.name,
          target: c.name,
          enabled: true,
        })),
      };
    });
    setTableRows(initial);
    setActiveRowTable(initial[0]?.sourceTable || '');
  }, [sourceDs, sourceId, editingTask, modules]);

  const handleSwapConnections = () => {
    const prevSrcId = sourceId;
    const prevSrcDb = sourceDb;
    setSourceId(targetSourceId);
    setSourceDb(targetDb);
    setTargetSourceId(prevSrcId);
    setTargetDb(prevSrcDb);
  };

  const handleToggleRow = (tblName: string) => {
    setTableRows((prev) =>
      prev.map((row) => {
        if (row.sourceTable !== tblName) return row;
        const nextSel = !row.selected;
        return {
          ...row,
          selected: nextSel,
          targetTable: nextSel && !row.targetTable ? row.sourceTable : row.targetTable,
        };
      }),
    );
    setActiveRowTable(tblName);
  };

  const handleToggleAll = () => {
    const allSelected = tableRows.length > 0 && tableRows.every((r) => r.selected);
    setTableRows((prev) =>
      prev.map((row) => ({
        ...row,
        selected: !allSelected,
        targetTable: !allSelected && !row.targetTable ? row.sourceTable : row.targetTable,
      })),
    );
  };

  const handleUpdateRow = (tblName: string, patch: Partial<TableRowMappingSpec>) => {
    setTableRows((prev) =>
      prev.map((row) => (row.sourceTable === tblName ? { ...row, ...patch } : row)),
    );
  };

  const selectedRows = useMemo(() => tableRows.filter((r) => r.selected), [tableRows]);

  const filteredTableRows = useMemo(() => {
    return tableRows.filter((r) => {
      if (showSelectedOnly && !r.selected) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        if (!r.sourceTable.toLowerCase().includes(q) && !r.targetTable.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [tableRows, tableSearch, showSelectedOnly]);

  const buildTaskPayload = (): SyncTask => {
    const firstSelected = selectedRows[0] ?? tableRows[0];
    const srcTableObj = sourceDs?.tables?.find((t) => t.tableName === firstSelected?.sourceTable);
    const mod = modules.find((m) => m.id === targetModuleId) ?? modules[0];

    const mappings =
      editingTask?.fieldMappings?.length
        ? editingTask.fieldMappings
        : (srcTableObj?.columns ?? []).slice(0, 6).map((col, idx) => ({
            id: `fm-tbl-${Date.now()}-${idx}`,
            sourceField: col.name,
            sourceType: col.type,
            targetField: mod?.fields[idx]?.name ?? col.name,
            targetType: mod?.fields[idx]?.type ?? 'VARCHAR',
            transformType: 'direct' as const,
            transformRuleText: '原样透传',
            isPrimaryKey: Boolean(col.isPrimaryKey),
            nullable: col.nullable,
            defaultValue: '',
          }));

    const generatedName =
      taskName.trim() ||
      `${sourceDb} → ${targetDb} 表映射同步 (${selectedRows.length}张表)`;

    return {
      id: editingTask?.id ?? `task-${Date.now().toString(36)}`,
      name: generatedName,
      code: editingTask?.code ?? `SYNC_TBL_${Date.now().toString().slice(-4)}`,
      integrationMode: 'table_mapping',
      sourceId: sourceDs?.id ?? sourceId,
      targetModuleId: targetModuleId || modules[0]?.id || '',
      ruleId: ruleId || syncRules[0]?.id || '',
      enabled: editingTask?.enabled ?? true,
      description: `${sourceDb} 到 ${targetDb} 多表映射同步`,
      fieldMappings: mappings,
      lastRunAt: editingTask?.lastRunAt ?? '尚未执行',
      lastStatus: editingTask?.lastStatus ?? 'never',
      lastDurationMs: editingTask?.lastDurationMs ?? 0,
      lastRowCount: editingTask?.lastRowCount ?? 0,
      totalSyncedRows: editingTask?.totalSyncedRows ?? 0,
      owner: editingTask?.owner ?? '陈明远',
      failureNotifyTarget: failureNotifyTarget.trim() || undefined,
      tableConfig: {
        sourceDatabase: sourceDb,
        targetSourceId: targetDs?.id ?? targetSourceId,
        targetDatabase: targetDb,
        sourceTable: firstSelected?.sourceTable ?? '',
        incrementalColumn: 'updated_at',
        whereFilter: '',
        primaryKey: firstSelected?.keyColumns?.[0] ?? 'id',
        deployMode,
        tableMappings: tableRows,
        options,
      },
    };
  };

  const handleCompareAction = async () => {
    if (selectedRows.length === 0) return;
    setComparing(true);
    await new Promise((r) => window.setTimeout(r, 420));

    const diffs: DiffSummaryRow[] = selectedRows.map((row, idx) => {
      const targetName = row.targetTable || row.sourceTable;
      const pk = row.keyColumns[0] || 'id';
      const ins = options.insertRecords ? 18 + idx * 11 : 0;
      const upd = options.updateRecords ? 64 + idx * 27 : 0;
      const del = options.deleteRecords ? 3 + idx : 0;
      const same = 4200 + idx * 815;
      const lines: string[] = [
        `-- 表同步脚本: ${sourceDb}.${row.sourceTable} -> ${targetDb}.${targetName}`,
        `-- 键映射: ${row.keyColumns.join(', ')} (${row.keyMappingMode === 'default' ? '默认主键' : '自定义键'})`,
      ];
      if (options.useTransaction) lines.push('BEGIN;');
      if (ins > 0) {
        lines.push(
          `INSERT INTO \`${targetDb}\`.\`${targetName}\` (${(row.customFieldPairs ?? []).filter((f) => f.enabled).slice(0, 4).map((f) => `\`${f.target}\``).join(', ') || '`id`'})`,
        );
        lines.push(`  SELECT ${(row.customFieldPairs ?? []).filter((f) => f.enabled).slice(0, 4).map((f) => `\`${f.source}\``).join(', ') || '`id`'} FROM \`${sourceDb}\`.\`${row.sourceTable}\` /* +${ins} rows */;`);
      }
      if (upd > 0) {
        lines.push(
          `UPDATE \`${targetDb}\`.\`${targetName}\` SET \`updated_at\` = NOW() WHERE \`${pk}\` IN (/* ${upd} changed keys */);`,
        );
      }
      if (del > 0) {
        lines.push(
          `DELETE FROM \`${targetDb}\`.\`${targetName}\` WHERE \`${pk}\` IN (/* ${del} removed keys */);`,
        );
      }
      if (options.useTransaction) lines.push('COMMIT;');

      return {
        sourceTable: row.sourceTable,
        targetTable: targetName,
        insertCount: ins,
        updateCount: upd,
        deleteCount: del,
        identicalCount: same,
        previewSql: lines.join('\n'),
      };
    });

    setDiffRows(diffs);
    setSelectedDiffTable(diffs[0]?.sourceTable ?? '');
    setComparing(false);

    if (deployMode === 'deploy') {
      await handleExecuteDeploy();
    } else {
      setStep(3);
    }
  };

  const handleSaveOnly = () => {
    const payload = buildTaskPayload();
    onSaveTask(payload, Boolean(editingTask));
    onClose();
  };

  const handleExecuteDeploy = async () => {
    setDeploying(true);
    const payload = buildTaskPayload();
    onSaveTask(payload, Boolean(editingTask));
    await new Promise((r) => window.setTimeout(r, 80));
    await onRunTask(payload.id, payload);
    setDeploying(false);
    onClose();
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileNameInput.trim()) return;
    const item: SavedProfile = {
      id: `prof-${Date.now().toString(36)}`,
      name: profileNameInput.trim(),
      savedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      sourceId,
      sourceDb,
      targetTargetType: 'database',
      targetSourceId,
      targetDb,
      deployMode,
      tableRows,
      options,
    };
    const next = [item, ...profiles];
    setProfiles(next);
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setProfileNameInput('');
    setProfileModalMode(null);
    onNotify('success', `已保存同步配置文件「${item.name}」`);
  };

  const handleLoadProfile = (prof: SavedProfile) => {
    if (prof.sourceId !== sourceId) {
      skipNextResetRef.current = true;
    }
    setSourceId(prof.sourceId);
    setSourceDb(prof.sourceDb);
    setTargetSourceId(prof.targetSourceId);
    setTargetDb(prof.targetDb);
    setDeployMode(prof.deployMode);
    setTableRows(prof.tableRows);
    setActiveRowTable(prof.tableRows[0]?.sourceTable || '');
    setOptions(prof.options);
    setProfileModalMode(null);
    onNotify('info', `已加载配置文件「${prof.name}」`);
  };

  const handleDeleteProfile = (prof: SavedProfile) => {
    const next = profiles.filter((p) => p.id !== prof.id);
    setProfiles(next);
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    onNotify('info', `已删除配置文件「${prof.name}」`);
  };

  const keyModalRow = tableRows.find((r) => r.sourceTable === keyModalTable) ?? null;
  const keyModalSchema = sourceDs?.tables?.find((t) => t.tableName === keyModalTable) ?? null;
  const fieldModalRow = tableRows.find((r) => r.sourceTable === fieldModalTable) ?? null;
  const activeDiff = diffRows.find((d) => d.sourceTable === selectedDiffTable) ?? diffRows[0] ?? null;

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col min-h-[680px]">
      {/* Top Bar: Back + Stepper */}
      <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 rounded-md transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回同步列表</span>
          </button>
          <div className="h-4 w-px bg-slate-200" />
          <span className="text-sm font-semibold text-slate-900">数据表映射同步</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {[
            { num: 1 as const, label: '1. 源与目标连接' },
            { num: 2 as const, label: '2. 表映射与键配置' },
            { num: 3 as const, label: '3. 比较与部署预览' },
          ].map((s, idx) => (
            <React.Fragment key={s.num}>
              {idx > 0 && <span className="text-slate-300">/</span>}
              <button
                type="button"
                disabled={(s.num === 2 && isSameEndpoint) || (s.num === 3 && diffRows.length === 0)}
                onClick={() => setStep(s.num)}
                className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                  step === s.num
                    ? 'font-semibold text-blue-700 bg-blue-50'
                    : 'text-slate-500 hover:text-slate-800 disabled:opacity-40'
                }`}
              >
                {s.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Visual Source -> Target Header Banner */}
      <div className="px-6 lg:px-8 py-4 border-b border-slate-200 bg-white flex items-center justify-center gap-6">
        <div className="flex items-center gap-3.5 min-w-0 justify-end flex-1">
          <div className="text-right min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {sourceDs?.name} · {sourceDs?.environment} · {sourceDs?.dbEngine}
            </div>
            <div className="text-xs font-mono text-slate-500 mt-0.5 truncate">{sourceDb}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
        </div>

        <ArrowRight className="w-5 h-5 text-slate-400 shrink-0" />

        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div className="text-left min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {targetDs?.name} · {targetDs?.environment} · {targetDs?.dbEngine}
            </div>
            <div className="text-xs font-mono text-slate-500 mt-0.5 truncate">{targetDb}</div>
          </div>
        </div>
      </div>

      {/* STEP 1: Source & Target Connection */}
      {step === 1 && (
        <div className="flex-1 px-6 lg:px-10 py-7 flex flex-col justify-between">
          <div className="space-y-7">
            {isSameEndpoint && (
              <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>源数据库与目标数据库指向同一实例和库名（{sourceDb}），请更换目标连接或目标库后再继续。</span>
              </div>
            )}

            <div className="grid grid-cols-11 gap-4 items-center">
              <div className="col-span-5 space-y-4">
                <div className="text-base font-semibold text-blue-700">源</div>
                <div>
                  <label htmlFor="wizard-source-conn" className="block text-xs font-medium text-slate-600 mb-1.5">
                    连接
                  </label>
                  <select
                    id="wizard-source-conn"
                    value={sourceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSourceId(nextId);
                      const ds = dbSources.find((d) => d.id === nextId);
                      if (ds?.databaseName) setSourceDb(ds.databaseName);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {dbSources.map((ds) => (
                      <option key={ds.id} value={ds.id}>
                        {ds.name} · {ds.dataOrigin} ({ds.dbEngine})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wizard-source-db" className="block text-xs font-medium text-slate-600 mb-1.5">
                    数据库
                  </label>
                  <select
                    id="wizard-source-db"
                    value={sourceDb}
                    onChange={(e) => setSourceDb(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {sourceDatabases.map((db) => (
                      <option key={db} value={db}>
                        {db}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-span-1 flex justify-center pt-6">
                <button
                  type="button"
                  onClick={handleSwapConnections}
                  title="互换源与目标"
                  aria-label="互换源与目标"
                  className="p-2.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-lg transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="col-span-5 space-y-4">
                <div className="text-base font-semibold text-blue-700">目标</div>
                <div>
                  <label htmlFor="wizard-target-conn" className="block text-xs font-medium text-slate-600 mb-1.5">
                    连接
                  </label>
                  <select
                    id="wizard-target-conn"
                    value={targetSourceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTargetSourceId(nextId);
                      const ds = dbSources.find((d) => d.id === nextId);
                      if (ds?.databaseName) setTargetDb(ds.databaseName);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {dbSources.map((ds) => (
                      <option key={ds.id} value={ds.id}>
                        {ds.name} · {ds.dataOrigin} ({ds.dbEngine})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wizard-target-db" className="block text-xs font-medium text-slate-600 mb-1.5">
                    数据库
                  </label>
                  <select
                    id="wizard-target-db"
                    value={targetDb}
                    onChange={(e) => setTargetDb(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {targetDatabases.map((db) => (
                      <option key={db} value={db}>
                        {db}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-11 gap-4 pt-6 border-t border-slate-200">
              <div className="col-span-5">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">源端连接信息</div>
                <dl className="grid grid-cols-3 gap-y-2 text-xs">
                  <dt className="text-slate-500">数据来源</dt>
                  <dd className="col-span-2 text-slate-900 truncate">{sourceDs?.dataOrigin ?? '--'}</dd>
                  <dt className="text-slate-500">部署环境</dt>
                  <dd className="col-span-2 text-slate-900">{sourceDs?.environment ?? '--'}</dd>
                  <dt className="text-slate-500">数据源编码</dt>
                  <dd className="col-span-2 font-mono text-slate-900">{sourceDs?.code ?? '--'}</dd>
                  <dt className="text-slate-500">连接地址</dt>
                  <dd className="col-span-2 font-mono tabular-nums text-slate-900">
                    {sourceDs?.host ?? '--'}:{sourceDs?.port ?? '--'}
                  </dd>
                  <dt className="text-slate-500">引擎版本</dt>
                  <dd className="col-span-2 font-mono tabular-nums text-slate-900">
                    {sourceDs?.dbEngine ?? '--'} {sourceDs?.serverVersion ?? '8.0.36'}
                  </dd>
                </dl>
              </div>

              <div className="col-span-1 flex justify-center">
                <div className="w-px bg-slate-200 h-full" />
              </div>

              <div className="col-span-5">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">目标连接信息</div>
                <dl className="grid grid-cols-3 gap-y-2 text-xs">
                  <dt className="text-slate-500">数据来源</dt>
                  <dd className="col-span-2 text-slate-900 truncate">{targetDs?.dataOrigin ?? '--'}</dd>
                  <dt className="text-slate-500">部署环境</dt>
                  <dd className="col-span-2 text-slate-900">{targetDs?.environment ?? '--'}</dd>
                  <dt className="text-slate-500">数据源编码</dt>
                  <dd className="col-span-2 font-mono text-slate-900">{targetDs?.code ?? '--'}</dd>
                  <dt className="text-slate-500">连接地址</dt>
                  <dd className="col-span-2 font-mono tabular-nums text-slate-900">
                    {targetDs?.host ?? '--'}:{targetDs?.port ?? '--'}
                  </dd>
                  <dt className="text-slate-500">引擎版本</dt>
                  <dd className="col-span-2 font-mono tabular-nums text-slate-900">
                    {targetDs?.dbEngine ?? '--'} {targetDs?.serverVersion ?? '15.4'}
                  </dd>
                </dl>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="wizard-task-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                  任务名称
                </label>
                <input
                  id="wizard-task-name"
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder={`${sourceDb} → ${targetDb} 表映射同步`}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="wizard-target-mod" className="block text-xs font-medium text-slate-600 mb-1.5">
                  归属功能模块
                </label>
                <select
                  id="wizard-target-mod"
                  value={targetModuleId}
                  onChange={(e) => setTargetModuleId(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.targetTable})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wizard-rule" className="block text-xs font-medium text-slate-600 mb-1.5">
                  调度同步规则
                </label>
                <select
                  id="wizard-rule"
                  value={ruleId}
                  onChange={(e) => setRuleId(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {syncRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wizard-notify" className="block text-xs font-medium text-slate-600 mb-1.5">
                  失败通知地址（Webhook/接收人）
                </label>
                <input
                  id="wizard-notify"
                  value={failureNotifyTarget}
                  onChange={(e) => setFailureNotifyTarget(e.target.value)}
                  placeholder="可选，Webhook URL 或接收人邮箱/账号"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Multi-Table Mapping Matrix */}
      {step === 2 && (
        <div className="flex-1 flex flex-col">
          <div className="px-6 py-2.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 text-xs text-slate-600 flex-wrap">
              <span className="tabular-nums">
                源表 <strong className="font-mono text-slate-900">{tableRows.length}</strong> 张 · 已勾选{' '}
                <strong className="font-mono text-blue-700">{selectedRows.length}</strong> 张
              </span>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setShowSelectedOnly((prev) => !prev)}
                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                  showSelectedOnly ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {showSelectedOnly ? '显示全部表' : `仅看已勾选 (${selectedRows.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTableRows((prev) =>
                    prev.map((r) =>
                      r.selected ? { ...r, targetTable: r.targetTable || r.sourceTable } : r,
                    ),
                  );
                }}
                className="text-blue-700 hover:underline font-medium"
              >
                自动匹配同名目标表
              </button>
              {selectedRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTableRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
                  className="text-slate-500 hover:text-slate-900"
                >
                  清空勾选
                </button>
              )}
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="搜索源表或目标表名..."
                className="w-full pl-8 pr-3 py-1 text-xs border border-slate-200 rounded-md bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto min-h-[360px] border-b border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-slate-600 font-medium">
                <tr>
                  <th className="py-2.5 pl-6 pr-4 border-r border-slate-200 w-[30%]">源表</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-16 text-center">
                    <input
                      type="checkbox"
                      checked={tableRows.length > 0 && tableRows.every((r) => r.selected)}
                      onChange={handleToggleAll}
                      aria-label="全选所有源表"
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-4 border-r border-slate-200 w-[30%]">目标表</th>
                  <th className="py-2.5 px-4 border-r border-slate-200 w-[18%]">键映射</th>
                  <th className="py-2.5 pl-4 pr-6 w-[18%]">字段映射</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTableRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-xs text-slate-500">
                      <div>未找到匹配的源表或目标表</div>
                      <button
                        type="button"
                        onClick={() => {
                          setTableSearch('');
                          setShowSelectedOnly(false);
                        }}
                        className="mt-2.5 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md"
                      >
                        重置筛选条件
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredTableRows.map((row) => {
                    const isActive = activeRowTable === row.sourceTable;
                    return (
                      <tr
                        key={row.sourceTable}
                        onClick={() => setActiveRowTable(row.sourceTable)}
                        className={`transition-colors ${
                          isActive ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2 pl-6 pr-4 border-r border-slate-200 font-mono text-slate-900">
                          {row.sourceTable}
                        </td>
                        <td
                          className={`py-2 px-3 border-r border-slate-200 text-center ${
                            isActive && row.selected ? 'bg-blue-600/10' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={() => handleToggleRow(row.sourceTable)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-3 border-r border-slate-200">
                          {row.selected ? (
                            <select
                              value={row.targetTable}
                              onChange={(e) =>
                                handleUpdateRow(row.sourceTable, { targetTable: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded bg-white text-slate-900"
                            >
                              <option value="">-- 选择目标表 --</option>
                              {!targetAvailableTables.includes(row.targetTable) && row.targetTable && (
                                <option value={row.targetTable}>{row.targetTable}</option>
                              )}
                              {targetAvailableTables.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-300 font-mono">{row.targetTable || ''}</span>
                          )}
                        </td>
                        <td className="py-2 px-4 border-r border-slate-200">
                          {row.selected ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setKeyModalTable(row.sourceTable);
                              }}
                              className="inline-flex items-center gap-1.5 text-left text-blue-700 hover:underline font-medium"
                            >
                              <span>
                                {row.keyMappingMode === 'default'
                                  ? '默认'
                                  : `自定义 (${row.keyColumns.join(', ')})`}
                              </span>
                              <span className="text-[11px] text-slate-500 font-normal">设置</span>
                            </button>
                          ) : null}
                        </td>
                        <td className="py-2 pl-4 pr-6">
                          {row.selected ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFieldModalTable(row.sourceTable);
                              }}
                              className="inline-flex items-center gap-1.5 text-left text-blue-700 hover:underline font-medium"
                            >
                              <span>
                                {row.fieldMappingMode === 'default'
                                  ? '默认'
                                  : `自定义 (${(row.customFieldPairs ?? []).filter((p) => p.enabled).length}列)`}
                              </span>
                              <span className="text-[11px] text-slate-500 font-normal">设置</span>
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-4 space-y-2.5 bg-white">
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="deployMode"
                checked={deployMode === 'preview'}
                onChange={() => setDeployMode('preview')}
                className="text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong>比较 &amp; 预览</strong> — 比较差异后展示变更行数与部署 SQL 预览。
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="deployMode"
                checked={deployMode === 'deploy'}
                onChange={() => setDeployMode('deploy')}
                className="text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong>比较 &amp; 部署</strong> — 比较完成后直接写入目标库并执行同步。
              </span>
            </label>

            {(options.deleteRecords || deployMode === 'deploy') && (
              <div className="mt-2 px-3.5 py-2 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>
                  {options.deleteRecords && deployMode === 'deploy'
                    ? '高危提示：已开启「删除目标多余记录 (DELETE)」且选择直接部署，执行后将立即删除目标表中的多余行。'
                    : options.deleteRecords
                      ? '已开启「删除目标多余记录 (DELETE)」，建议先使用「比较 & 预览」确认待删行数。'
                      : '已选择「比较 & 部署」，点击下方按钮将跳过 SQL 预览并直接写入目标库。'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Comparison Result & Deployment SQL Preview */}
      {step === 3 && (
        <div className="flex-1 flex flex-col divide-y divide-slate-200">
          <div className="overflow-x-auto max-h-[240px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600 font-medium">
                <tr>
                  <th className="py-2.5 pl-6 pr-4">源表</th>
                  <th className="py-2.5 px-4">目标表</th>
                  <th className="py-2.5 px-4 text-right">待插入</th>
                  <th className="py-2.5 px-4 text-right">待更新</th>
                  <th className="py-2.5 px-4 text-right">待删除</th>
                  <th className="py-2.5 pl-4 pr-6 text-right">相同记录</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {diffRows.map((d) => (
                  <tr
                    key={d.sourceTable}
                    onClick={() => setSelectedDiffTable(d.sourceTable)}
                    className={`cursor-pointer ${
                      activeDiff?.sourceTable === d.sourceTable
                        ? 'bg-blue-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 pl-6 pr-4 text-slate-900 font-medium">{d.sourceTable}</td>
                    <td className="py-2.5 px-4 text-blue-700">{d.targetTable}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-700">+{d.insertCount}</td>
                    <td className="py-2.5 px-4 text-right text-blue-700">~{d.updateCount}</td>
                    <td className="py-2.5 px-4 text-right text-red-600">-{d.deleteCount}</td>
                    <td className="py-2.5 pl-4 pr-6 text-right text-slate-500">
                      {d.identicalCount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex-1 p-6 bg-slate-50/50">
            <div className="text-xs font-semibold text-slate-900 mb-2">
              部署预览脚本 ({activeDiff?.sourceTable} → {activeDiff?.targetTable})
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed bg-slate-900 text-slate-100 rounded-lg overflow-x-auto max-h-[240px]">
              {activeDiff?.previewSql}
            </pre>
          </div>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setProfileModalMode('save')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span>保存配置文件</span>
          </button>
          <button
            type="button"
            onClick={() => setProfileModalMode('load')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
            <span>加载配置文件</span>
          </button>
          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap ${
              options.deleteRecords
                ? 'text-rose-700 bg-rose-50 border-rose-300 hover:bg-rose-100/70'
                : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>
              选项 (
              {[
                options.insertRecords ? '插' : null,
                options.updateRecords ? '更' : null,
                options.deleteRecords ? '删' : null,
              ]
                .filter(Boolean)
                .join('/') || '无写入'}
              )
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {step === 1 && (
            <button
              type="button"
              disabled={isSameEndpoint}
              onClick={() => setStep(2)}
              className="px-5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
            >
              下一步
            </button>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                上一步
              </button>
              <button
                type="button"
                onClick={handleSaveOnly}
                disabled={selectedRows.length === 0}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
              >
                仅保存任务
              </button>
              <button
                type="button"
                onClick={handleCompareAction}
                disabled={selectedRows.length === 0 || comparing || deploying}
                className={`inline-flex items-center gap-1.5 px-5 py-1.5 text-xs font-medium text-white rounded-md transition-colors whitespace-nowrap disabled:opacity-50 ${
                  deployMode === 'deploy'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {(comparing || deploying) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deployMode === 'preview' ? '比较 & 预览' : '比较 & 立即部署'}</span>
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                上一步
              </button>
              <button
                type="button"
                onClick={handleSaveOnly}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                保存为同步任务
              </button>
              <button
                type="button"
                onClick={handleExecuteDeploy}
                disabled={deploying}
                className="inline-flex items-center gap-1.5 px-5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {deploying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>部署同步</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Modal: 同步选项 */}
      {optionsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOptionsOpen(false);
          }}
        >
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">数据同步选项</h4>
              <button type="button" aria-label="关闭弹窗" onClick={() => setOptionsOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.insertRecords}
                  onChange={(e) => setOptions({ ...options, insertRecords: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>插入记录 (INSERT)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.updateRecords}
                  onChange={(e) => setOptions({ ...options, updateRecords: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>更新记录 (UPDATE)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer text-rose-700 font-medium">
                <input
                  type="checkbox"
                  checked={options.deleteRecords}
                  onChange={(e) => setOptions({ ...options, deleteRecords: e.target.checked })}
                  className="rounded border-rose-300 text-rose-600"
                />
                <span>删除目标多余记录 (DELETE · 高危)</span>
              </label>
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.useTransaction}
                    onChange={(e) => setOptions({ ...options, useTransaction: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>使用单个事务提交</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.continueOnError}
                    onChange={(e) => setOptions({ ...options, continueOnError: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>遇到错误时继续执行</span>
                </label>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  onNotify('info', '已更新表映射同步选项');
                }}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 键映射配置 */}
      {keyModalRow && keyModalSchema && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setKeyModalTable(null);
          }}
        >
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 font-mono">
                键映射 · {keyModalRow.sourceTable}
              </h4>
              <button type="button" aria-label="关闭弹窗" onClick={() => setKeyModalTable(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 max-h-72 overflow-y-auto text-xs">
              {keyModalSchema.columns.map((col) => {
                const checked = keyModalRow.keyColumns.includes(col.name);
                return (
                  <label
                    key={col.name}
                    className="flex items-center justify-between px-3 py-2 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const nextKeys = checked
                            ? keyModalRow.keyColumns.filter((k) => k !== col.name)
                            : [...keyModalRow.keyColumns, col.name];
                          handleUpdateRow(keyModalRow.sourceTable, {
                            keyColumns: nextKeys.length ? nextKeys : [col.name],
                            keyMappingMode: 'custom',
                          });
                        }}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="font-mono text-slate-900">{col.name}</span>
                    </span>
                    <span className="font-mono text-slate-400">
                      {col.type} {col.isPrimaryKey ? '· PK' : ''}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const pk = keyModalSchema.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
                  handleUpdateRow(keyModalRow.sourceTable, {
                    keyColumns: pk.length ? pk : [keyModalSchema.columns[0]?.name || 'id'],
                    keyMappingMode: 'default',
                  });
                }}
                className="text-xs text-slate-600 hover:text-slate-900"
              >
                恢复默认主键
              </button>
              <button
                type="button"
                onClick={() => setKeyModalTable(null)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 单表字段映射配置 */}
      {fieldModalRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setFieldModalTable(null);
          }}
        >
          <div role="dialog" aria-modal="true" className="w-full max-w-xl bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 font-mono">
                字段映射 · {fieldModalRow.sourceTable} → {fieldModalRow.targetTable || fieldModalRow.sourceTable}
              </h4>
              <button type="button" aria-label="关闭弹窗" onClick={() => setFieldModalTable(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pl-5 pr-2 w-12">同步</th>
                    <th className="py-2 px-3">源字段</th>
                    <th className="py-2 pl-3 pr-5">目标字段</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(fieldModalRow.customFieldPairs ?? []).map((pair, idx) => (
                    <tr key={pair.source}>
                      <td className="py-2 pl-5 pr-2">
                        <input
                          type="checkbox"
                          checked={pair.enabled}
                          onChange={() => {
                            const next = (fieldModalRow.customFieldPairs ?? []).map((p, i) =>
                              i === idx ? { ...p, enabled: !p.enabled } : p,
                            );
                            handleUpdateRow(fieldModalRow.sourceTable, {
                              customFieldPairs: next,
                              fieldMappingMode: 'custom',
                            });
                          }}
                          className="rounded border-slate-300 text-blue-600"
                        />
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-900">{pair.source}</td>
                      <td className="py-2 pl-3 pr-5">
                        <input
                          value={pair.target}
                          onChange={(e) => {
                            const next = (fieldModalRow.customFieldPairs ?? []).map((p, i) =>
                              i === idx ? { ...p, target: e.target.value } : p,
                            );
                            handleUpdateRow(fieldModalRow.sourceTable, {
                              customFieldPairs: next,
                              fieldMappingMode: 'custom',
                            });
                          }}
                          className="w-full px-2 py-1 font-mono text-xs border border-slate-200 rounded"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const resetPairs = (fieldModalRow.customFieldPairs ?? []).map((p) => ({
                    source: p.source,
                    target: p.source,
                    enabled: true,
                  }));
                  handleUpdateRow(fieldModalRow.sourceTable, {
                    customFieldPairs: resetPairs,
                    fieldMappingMode: 'default',
                  });
                }}
                className="text-xs text-slate-600 hover:text-slate-900"
              >
                恢复默认同名映射
              </button>
              <button
                type="button"
                onClick={() => setFieldModalTable(null)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 保存 / 加载配置文件 */}
      {profileModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setProfileModalMode(null);
          }}
        >
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">
                {profileModalMode === 'save' ? '保存同步配置文件' : '加载同步配置文件'}
              </h4>
              <button type="button" aria-label="关闭弹窗" onClick={() => setProfileModalMode(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {profileModalMode === 'save' ? (
              <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">配置文件名称 *</label>
                  <input
                    required
                    value={profileNameInput}
                    onChange={(e) => setProfileNameInput(e.target.value)}
                    placeholder={`${sourceDb}_to_${targetDb}`}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setProfileModalMode(null)}
                    className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>保存</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5">
                {profiles.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">暂无已保存的配置文件</div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
                    {profiles.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-blue-50/50 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadProfile(p)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                          <div className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
                            {p.sourceDb} → {p.targetDb} · {p.savedAt}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProfile(p)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md shrink-0"
                          title="删除配置文件"
                          aria-label="删除配置文件"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
