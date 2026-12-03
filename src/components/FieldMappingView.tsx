import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Plus,
  Save,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import {
  BusinessModule,
  DataSource,
  FieldMappingItem,
  SyncTask,
  TransformType,
} from '../types/sync';

interface FieldMappingViewProps {
  tasks: SyncTask[];
  dataSources: DataSource[];
  modules: BusinessModule[];
  initialTaskId?: string | null;
  onSaveMappings: (taskId: string, mappings: FieldMappingItem[]) => void;
}

const TRANSFORM_OPTIONS: Array<{ value: TransformType; label: string; defaultRule: string; needsParam: boolean }> = [
  { value: 'direct', label: '原样透传', defaultRule: '原样透传', needsParam: false },
  { value: 'trim', label: '去除首尾空格', defaultRule: '去除首尾空格', needsParam: false },
  { value: 'date_format', label: '日期格式标准化', defaultRule: 'YYYY-MM-DD HH:mm:ss', needsParam: true },
  { value: 'dict_map', label: '字典枚举映射', defaultRule: '1->正常, 0->冻结', needsParam: true },
  { value: 'unit_scale', label: '金额单位换算', defaultRule: '数值 ÷ 100（分转元）', needsParam: true },
  { value: 'mask_sensitive', label: '敏感字段脱敏', defaultRule: '手机号中间4位脱敏', needsParam: true },
  { value: 'default_fallback', label: '空值默认值兜底', defaultRule: '空值填充默认值', needsParam: false },
  { value: 'expression', label: '自定义表达式', defaultRule: 'upper(trim(val))', needsParam: true },
];

function applyPreviewTransform(rawVal: string, item: FieldMappingItem): string {
  const val = rawVal ?? '';
  switch (item.transformType) {
    case 'trim':
      return val.trim();
    case 'mask_sensitive':
      if (val.length >= 11) return `${val.slice(0, 3)}****${val.slice(-4)}`;
      return val ? `${val.slice(0, 2)}****` : '';
    case 'unit_scale': {
      const n = Number(val);
      return Number.isFinite(n) ? (n / 100).toFixed(2) : val;
    }
    case 'dict_map': {
      const pairs = item.transformRuleText.split(/[,，]/);
      for (const pair of pairs) {
        const [k, v] = pair.split('->').map((s) => s.trim());
        if (k && v && k === val) return v;
      }
      return item.defaultValue || val;
    }
    case 'date_format':
      return val.replace('T', ' ').replace(/\+08:00$/, '');
    case 'default_fallback':
      return val.trim() ? val : item.defaultValue || 'N/A';
    case 'expression':
      return val.trim().toUpperCase();
    default:
      return val;
  }
}

export const FieldMappingView: React.FC<FieldMappingViewProps> = ({
  tasks,
  dataSources,
  modules,
  initialTaskId,
  onSaveMappings,
}) => {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    initialTaskId || tasks[0]?.id || '',
  );
  const [draftMappings, setDraftMappings] = useState<FieldMappingItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [pendingSwitchTaskId, setPendingSwitchTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTaskId && tasks.some((t) => t.id === initialTaskId)) {
      setSelectedTaskId(initialTaskId);
    }
  }, [initialTaskId, tasks]);

  useEffect(() => {
    if (!pendingSwitchTaskId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingSwitchTaskId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingSwitchTaskId]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null,
    [tasks, selectedTaskId],
  );

  useEffect(() => {
    if (activeTask) {
      setDraftMappings(activeTask.fieldMappings.map((m) => ({ ...m })));
      setDirty(false);
    }
  }, [activeTask]);

  const activeSource = useMemo(
    () => (activeTask ? dataSources.find((d) => d.id === activeTask.sourceId) : undefined),
    [activeTask, dataSources],
  );

  const activeModule = useMemo(
    () => (activeTask ? modules.find((m) => m.id === activeTask.targetModuleId) : undefined),
    [activeTask, modules],
  );

  const availableSourceFields = useMemo(() => {
    if (!activeTask) return [];
    if (activeTask.integrationMode === 'table_mapping') {
      const tbl = activeSource?.tables?.find((t) => t.tableName === activeTask.tableConfig?.sourceTable);
      return (tbl?.columns ?? []).map((c) => ({ name: c.name, type: c.type }));
    }
    if (activeTask.integrationMode === 'sql_query') {
      return (activeTask.sqlConfig?.outputColumns ?? []).map((c) => ({ name: c.name, type: c.type }));
    }
    return (activeTask.apiConfig?.extractedFields ?? []).map((f) => ({ name: f.path, type: f.type }));
  }, [activeTask, activeSource]);

  const handleTaskSwitch = (nextTaskId: string) => {
    if (nextTaskId === selectedTaskId) return;
    if (dirty) {
      setPendingSwitchTaskId(nextTaskId);
      return;
    }
    setSelectedTaskId(nextTaskId);
  };

  const handleUpdateRow = (id: string, patch: Partial<FieldMappingItem>) => {
    setDraftMappings((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const handleAddRow = () => {
    const unusedTarget = activeModule?.fields.find(
      (tf) => !draftMappings.some((m) => m.targetField === tf.name),
    );
    const unusedSource = availableSourceFields.find(
      (sf) => !draftMappings.some((m) => m.sourceField === sf.name),
    );
    setDraftMappings((prev) => [
      ...prev,
      {
        id: `fm-${Date.now().toString(36)}`,
        sourceField: unusedSource?.name ?? (activeTask?.integrationMode === 'api_http' ? '$.newField' : 'source_col'),
        sourceType: unusedSource?.type ?? 'VARCHAR',
        targetField: unusedTarget?.name ?? activeModule?.fields[0]?.name ?? 'target_col',
        targetType: unusedTarget?.type ?? 'VARCHAR',
        transformType: 'direct',
        transformRuleText: '原样透传',
        isPrimaryKey: Boolean(unusedTarget?.isPrimaryKey),
        nullable: unusedTarget ? !unusedTarget.required : true,
        defaultValue: '',
      },
    ]);
    setDirty(true);
  };

  const handleRemoveRow = (id: string) => {
    setDraftMappings((prev) => prev.filter((row) => row.id !== id));
    setDirty(true);
  };

  const handleAutoMatch = () => {
    if (!activeModule) return;
    const normalize = (s: string) => s.replace(/^\$\./, '').split('.').pop()?.replace(/_/g, '').toLowerCase() ?? '';
    const nextRows: FieldMappingItem[] = activeModule.fields.map((tf, idx) => {
      const existing = draftMappings.find((m) => m.targetField === tf.name);
      if (existing) return existing;
      const matched = availableSourceFields.find((sf) => {
        const a = normalize(sf.name);
        const b = normalize(tf.name);
        return a === b || a.includes(b) || b.includes(a);
      });
      return {
        id: `fm-match-${Date.now()}-${idx}`,
        sourceField: matched?.name ?? availableSourceFields[idx]?.name ?? tf.name,
        sourceType: matched?.type ?? tf.type,
        targetField: tf.name,
        targetType: tf.type,
        transformType: 'direct',
        transformRuleText: '原样透传',
        isPrimaryKey: Boolean(tf.isPrimaryKey),
        nullable: !tf.required,
        defaultValue: '',
      };
    });
    setDraftMappings(nextRows);
    setDirty(true);
  };

  const previewPair = useMemo(() => {
    const raw: Record<string, string> = {};
    const transformed: Record<string, string> = {};
    draftMappings.forEach((m) => {
      let sample = 'SAMPLE_01';
      const apiMatch = activeTask?.apiConfig?.extractedFields.find((f) => f.path === m.sourceField);
      if (apiMatch) {
        sample = apiMatch.sample;
      } else if (/mobile|phone/i.test(m.sourceField)) {
        sample = '13812348920';
      } else if (/fen|credit|amount|amt/i.test(m.sourceField)) {
        sample = m.transformType === 'unit_scale' ? '5000000' : '42800.00';
      } else if (/status/i.test(m.sourceField)) {
        sample = '1';
      } else if (/region/i.test(m.sourceField)) {
        sample = '';
      } else if (/name/i.test(m.sourceField)) {
        sample = '  华东精工科技有限公司  ';
      } else if (/code|no|id/i.test(m.sourceField)) {
        sample = 'CUST-20261201-08';
      } else if (/date|time|at|ts/i.test(m.sourceField)) {
        sample = '2026-12-01T09:42:18+08:00';
      } else if (/qty/i.test(m.sourceField)) {
        sample = '248';
      }
      raw[m.sourceField] = sample;
      transformed[m.targetField] = applyPreviewTransform(sample, m);
    });
    return { raw, transformed };
  }, [draftMappings, activeTask]);

  if (!activeTask) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-16 text-center text-sm text-slate-500">
        暂无可配置的同步任务，请先在「数据同步」中创建任务。
      </div>
    );
  }

  const modeLabel =
    activeTask.integrationMode === 'table_mapping'
      ? `数据表映射 · ${activeTask.tableConfig?.sourceTable}`
      : activeTask.integrationMode === 'sql_query'
        ? '数据库查询 SQL 输出列'
        : `${activeTask.apiConfig?.protocol ?? 'HTTPS'} API · JSONPath 提取`;

  return (
    <div className="space-y-5">
      {/* Task Context Selector Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4 flex-wrap">
          <div>
            <label htmlFor="field-mapping-task-select" className="block text-xs font-medium text-slate-600 mb-1">
              当前配置同步任务 {dirty && <span className="text-amber-700 font-semibold">· 未保存</span>}
            </label>
            <select
              id="field-mapping-task-select"
              value={activeTask.id}
              onChange={(e) => handleTaskSwitch(e.target.value)}
              className="min-w-[300px] px-3 py-1.5 text-sm font-semibold text-slate-900 border border-slate-200 rounded-lg bg-white"
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code})
                </option>
              ))}
            </select>
          </div>

          <div className="h-9 w-px bg-slate-200 hidden sm:block" />

          <div className="text-xs space-y-0.5">
            <div className="font-medium text-slate-800">{modeLabel}</div>
            <div className="text-slate-500 flex items-center gap-1.5">
              <span>源端：{activeSource?.name ?? '-'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <span>目标模块：{activeModule?.name ?? '-'} (<code className="font-mono">{activeModule?.targetTable}</code>)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dirty && (
            <button
              type="button"
              onClick={() => {
                setDraftMappings(activeTask.fieldMappings.map((m) => ({ ...m })));
                setDirty(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>撤销修改</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAutoMatch}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-blue-600" />
            <span>一键同名匹配</span>
          </button>
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新增映射行</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveMappings(activeTask.id, draftMappings);
              setDirty(false);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              dirty
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{dirty ? '保存映射更改' : '保存映射配置'}</span>
          </button>
        </div>
      </div>

      {/* Mapping Matrix Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/80 flex items-center justify-between gap-4 text-xs text-slate-500">
          {(() => {
            const missingRequired = (activeModule?.fields ?? []).filter(
              (f) => f.required && !draftMappings.some((m) => m.targetField === f.name),
            );
            const totalRequired = (activeModule?.fields ?? []).filter((f) => f.required).length;
            const coverage =
              totalRequired > 0
                ? Math.round(((totalRequired - missingRequired.length) / totalRequired) * 100)
                : 100;
            return (
              <>
                <div className="flex items-center gap-3 flex-wrap">
                  <span>
                    映射字段 <strong className="font-mono text-slate-900 tabular-nums">{draftMappings.length}</strong> 项
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    必填覆盖率{' '}
                    <strong
                      className={`font-mono tabular-nums ${
                        missingRequired.length === 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {coverage}%
                    </strong>
                  </span>
                  {missingRequired.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">
                        待补齐 {missingRequired.length} 个必填字段 ({missingRequired.map((f) => f.name).join(', ')})
                      </span>
                    </>
                  )}
                </div>
                {missingRequired.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const additions = missingRequired.map((tf, idx) => ({
                        id: `fm-req-${Date.now()}-${idx}`,
                        sourceField:
                          availableSourceFields.find((sf) =>
                            sf.name.toLowerCase().includes(tf.name.toLowerCase()),
                          )?.name ?? (activeTask.integrationMode === 'api_http' ? `$.${tf.name}` : tf.name),
                        sourceType: tf.type,
                        targetField: tf.name,
                        targetType: tf.type,
                        transformType: 'direct' as const,
                        transformRuleText: '原样透传',
                        isPrimaryKey: Boolean(tf.isPrimaryKey),
                        nullable: false,
                        defaultValue: '',
                      }));
                      setDraftMappings((prev) => [...prev, ...additions]);
                      setDirty(true);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    一键补齐必填字段
                  </button>
                )}
              </>
            );
          })()}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">
                  {activeTask.integrationMode === 'api_http' ? '源端 JSONPath 字段' : '源端字段名'}
                </th>
                <th className="py-3 px-2 w-8 text-center"></th>
                <th className="py-3 px-3">目标模块字段</th>
                <th className="py-3 px-3">转换规则类型</th>
                <th className="py-3 px-3">转换参数</th>
                <th className="py-3 px-3">默认值</th>
                <th className="py-3 px-3 text-center">主键</th>
                <th className="py-3 px-3 text-center">允许为空</th>
                <th className="py-3 pl-3 pr-5 text-right">移除</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {draftMappings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <div className="text-sm font-medium text-slate-900">当前任务暂无字段映射</div>
                    <div className="mt-3 inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoMatch}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>一键同名匹配</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddRow}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>新增映射行</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                draftMappings.map((row) => {
                  const optMeta = TRANSFORM_OPTIONS.find((o) => o.value === row.transformType);
                  const paramEnabled = optMeta?.needsParam ?? true;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 pl-5 pr-3">
                        {availableSourceFields.length > 0 && activeTask.integrationMode !== 'api_http' ? (
                          <select
                            aria-label="源端字段"
                            value={row.sourceField}
                            onChange={(e) => {
                              const found = availableSourceFields.find((f) => f.name === e.target.value);
                              handleUpdateRow(row.id, {
                                sourceField: e.target.value,
                                sourceType: found?.type ?? row.sourceType,
                              });
                            }}
                            className="w-full min-w-[155px] px-2.5 py-1.5 font-mono text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                          >
                            {!availableSourceFields.some((f) => f.name === row.sourceField) && (
                              <option value={row.sourceField}>{row.sourceField}</option>
                            )}
                            {availableSourceFields.map((sf) => (
                              <option key={sf.name} value={sf.name}>
                                {sf.name} ({sf.type})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            aria-label="源端 JSONPath 字段"
                            value={row.sourceField}
                            onChange={(e) => handleUpdateRow(row.id, { sourceField: e.target.value })}
                            placeholder="$.data.field"
                            className="w-full min-w-[165px] px-2.5 py-1.5 font-mono text-xs border border-slate-200 rounded-md text-slate-900"
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-400">
                        <ArrowRight className="w-3.5 h-3.5 mx-auto" />
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label="目标模块字段"
                          value={row.targetField}
                          onChange={(e) => {
                            const tf = activeModule?.fields.find((f) => f.name === e.target.value);
                            handleUpdateRow(row.id, {
                              targetField: e.target.value,
                              targetType: tf?.type ?? row.targetType,
                              isPrimaryKey: Boolean(tf?.isPrimaryKey),
                              nullable: tf ? !tf.required : row.nullable,
                            });
                          }}
                          className="w-full min-w-[165px] px-2.5 py-1.5 font-mono text-xs border border-slate-200 rounded-md bg-white text-blue-800 font-medium"
                        >
                          {activeModule && !activeModule.fields.some((f) => f.name === row.targetField) && (
                            <option value={row.targetField}>{row.targetField}</option>
                          )}
                          {(activeModule?.fields ?? []).map((tf) => (
                            <option key={tf.id} value={tf.name}>
                              {tf.name} · {tf.label} ({tf.type})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label="转换规则类型"
                          value={row.transformType}
                          onChange={(e) => {
                            const nextType = e.target.value as TransformType;
                            const opt = TRANSFORM_OPTIONS.find((o) => o.value === nextType);
                            handleUpdateRow(row.id, {
                              transformType: nextType,
                              transformRuleText: opt?.defaultRule ?? '原样透传',
                            });
                          }}
                          className="w-full min-w-[130px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800"
                        >
                          {TRANSFORM_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        {paramEnabled ? (
                          <input
                            aria-label="转换参数"
                            value={row.transformRuleText}
                            onChange={(e) => handleUpdateRow(row.id, { transformRuleText: e.target.value })}
                            className="w-full min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md text-slate-700"
                          />
                        ) : (
                          <span className="block px-2.5 py-1.5 text-xs text-slate-500 bg-slate-50/80 border border-slate-100 rounded-md select-none">
                            无需参数
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          aria-label="默认值"
                          value={row.defaultValue}
                          onChange={(e) => handleUpdateRow(row.id, { defaultValue: e.target.value })}
                          placeholder="-"
                          className="w-24 px-2 py-1.5 font-mono text-xs border border-slate-200 rounded-md text-slate-700"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`标记 ${row.targetField} 为主键`}
                          checked={row.isPrimaryKey}
                          onChange={(e) => handleUpdateRow(row.id, { isPrimaryKey: e.target.checked })}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`允许 ${row.targetField} 为空`}
                          checked={row.nullable}
                          onChange={(e) => handleUpdateRow(row.id, { nullable: e.target.checked })}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          title="删除此映射"
                          aria-label="删除此映射"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Live Transformation Preview */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <button
          type="button"
          onClick={() => setPreviewExpanded((prev) => !prev)}
          className="w-full px-5 py-3 border-b border-slate-200/80 flex items-center justify-between hover:bg-slate-50/70 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            {previewExpanded ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
            <span>转换结果实时预览</span>
          </span>
          <span className="text-xs text-slate-500">{previewExpanded ? '收起' : '展开'}</span>
        </button>
        {previewExpanded && (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs font-medium text-slate-600 mb-2">源端采样数据</div>
              <pre className="p-4 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 overflow-x-auto leading-relaxed">
                {JSON.stringify(previewPair.raw, null, 2)}
              </pre>
            </div>
            <div className="p-5">
              <div className="text-xs font-medium text-blue-700 mb-2">
                目标写入 ({activeModule?.targetTable})
              </div>
              <pre className="p-4 text-xs font-mono bg-slate-900 text-emerald-300 rounded-lg overflow-x-auto leading-relaxed">
                {JSON.stringify(previewPair.transformed, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* In-App Unsaved Changes Confirmation Dialog */}
      {pendingSwitchTaskId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPendingSwitchTaskId(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-mapping-title"
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          >
            <div className="p-5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="unsaved-mapping-title" className="text-sm font-semibold text-slate-900">
                  当前任务的字段映射尚未保存
                </h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  直接切换同步任务将丢弃当前未保存的修改。你可以先保存再切换，或放弃本次更改。
                </p>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSwitchTaskId(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors"
              >
                继续编辑
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = pendingSwitchTaskId;
                  setPendingSwitchTaskId(null);
                  setDirty(false);
                  setSelectedTaskId(targetId);
                }}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
              >
                放弃更改并切换
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = pendingSwitchTaskId;
                  onSaveMappings(activeTask.id, draftMappings);
                  setDirty(false);
                  setPendingSwitchTaskId(null);
                  setSelectedTaskId(targetId);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                保存并切换
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
