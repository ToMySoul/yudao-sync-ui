import React, { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Eye,
  Globe,
  Loader2,
  RotateCw,
  Search,
  TableProperties,
  X,
} from 'lucide-react';
import { ExecutionRecord, IntegrationMode } from '../types/sync';

interface ExecutionLogsViewProps {
  records: ExecutionRecord[];
  runningTaskIds: Record<string, boolean>;
  initialTaskFilter?: string | null;
  onClearInitialFilter?: () => void;
  onRetryTask: (taskId: string) => Promise<void>;
}

const MODE_META: Record<
  IntegrationMode,
  {
    label: string;
    badgeClass: string;
    iconClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  table_mapping: {
    label: '数据表映射',
    badgeClass: 'bg-blue-50 text-blue-700',
    iconClass: 'text-blue-600',
    icon: TableProperties,
  },
  sql_query: {
    label: 'SQL 查询',
    badgeClass: 'bg-amber-50 text-amber-700',
    iconClass: 'text-amber-600',
    icon: Code2,
  },
  api_http: {
    label: 'API 接口',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    iconClass: 'text-emerald-600',
    icon: Globe,
  },
};

export const ExecutionLogsView: React.FC<ExecutionLogsViewProps> = ({
  records,
  runningTaskIds,
  initialTaskFilter,
  onClearInitialFilter,
  onRetryTask,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ExecutionRecord['status']>('all');
  const [modeFilter, setModeFilter] = useState<'all' | IntegrationMode>('all');
  const [searchQuery, setSearchQuery] = useState(initialTaskFilter ?? '');
  const [selectedRecord, setSelectedRecord] = useState<ExecutionRecord | null>(null);

  useEffect(() => {
    if (initialTaskFilter) {
      setSearchQuery(initialTaskFilter);
    }
  }, [initialTaskFilter]);

  const filtered = useMemo(() => {
    return records.filter((rec) => {
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (modeFilter !== 'all' && rec.integrationMode !== modeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${rec.id} ${rec.taskName} ${rec.sourceName} ${rec.targetModuleName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, statusFilter, modeFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = records.length;
    const okCount = records.filter((r) => r.status === 'success' || r.status === 'partial').length;
    const totalRows = records.reduce((acc, r) => acc + r.insertCount + r.updateCount, 0);
    const avgDuration = total
      ? Math.round(records.reduce((acc, r) => acc + r.durationMs, 0) / total)
      : 0;
    const dirtyTotal = records.reduce((acc, r) => acc + r.dirtyCount, 0);
    return {
      total,
      successRate: total ? ((okCount / total) * 100).toFixed(1) : '100.0',
      totalRows,
      avgDuration,
      dirtyTotal,
    };
  }, [records]);

  const statusLabel = (s: ExecutionRecord['status']) =>
    s === 'success' ? '执行成功' : s === 'partial' ? '部分成功（含脏数据）' : s === 'failed' ? '执行失败' : '执行中';

  const statusColor = (s: ExecutionRecord['status']) =>
    s === 'success'
      ? 'text-emerald-700'
      : s === 'partial'
        ? 'text-amber-700'
        : s === 'failed'
          ? 'text-red-600'
          : 'text-blue-600';

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] grid grid-cols-4 divide-x divide-slate-200/80">
        <div className="px-5 py-3.5">
          <div className="text-xs text-slate-500">累计执行批次</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">{stats.total}</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-xs text-slate-500">批次完成率</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {stats.successRate}%
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-xs text-slate-500">有效写入总行数</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900">
              {stats.totalRows.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400 tabular-nums">脏数据 {stats.dirtyTotal}</span>
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-xs text-slate-500">平均同步耗时</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {(stats.avgDuration / 1000).toFixed(2)}s
          </div>
        </div>
      </div>

      {/* Main records table */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-lg">
              {(
                [
                  { id: 'all', label: '全部状态' },
                  { id: 'success', label: '成功' },
                  { id: 'partial', label: '部分成功' },
                  { id: 'failed', label: '失败' },
                ] as Array<{ id: 'all' | ExecutionRecord['status']; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | IntegrationMode)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="all">全部对接方式</option>
              <option value="table_mapping">数据表映射</option>
              <option value="sql_query">数据库查询 SQL</option>
              <option value="api_http">API 接口集成</option>
            </select>
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value) onClearInitialFilter?.();
              }}
              placeholder="搜索批次号、任务或数据源..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50/70 focus:bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  onClearInitialFilter?.();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title="清除搜索"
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
                <th className="py-2.5 px-3 whitespace-nowrap">批次号</th>
                <th className="py-2.5 px-3 whitespace-nowrap">对接方式</th>
                <th className="py-2.5 px-3 whitespace-nowrap">触发方式</th>
                <th className="py-2.5 px-3 whitespace-nowrap">开始时间</th>
                <th className="py-2.5 px-3 whitespace-nowrap">执行状态</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">读取</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">新增</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">更新</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">脏数据</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">耗时</th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap sticky right-0 z-10 bg-slate-50/95 border-l border-slate-200/60">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center">
                    <p className="text-sm font-medium text-slate-900">未找到匹配的执行记录</p>
                    {(statusFilter !== 'all' || modeFilter !== 'all' || searchQuery.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('all');
                          setModeFilter('all');
                          setSearchQuery('');
                          onClearInitialFilter?.();
                        }}
                        className="mt-3 px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        重置筛选条件
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const isRunning = Boolean(runningTaskIds[rec.taskId]);
                  const modeMeta = MODE_META[rec.integrationMode];
                  const ModeIcon = modeMeta.icon;
                  return (
                    <tr key={rec.id} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 align-middle max-w-[200px]">
                        <div className="text-sm font-semibold text-slate-900 truncate" title={rec.taskName}>{rec.taskName}</div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap font-mono text-xs text-slate-500">
                        {rec.id}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium ${modeMeta.badgeClass}`}>
                          <ModeIcon className={`w-3 h-3 shrink-0 ${modeMeta.iconClass}`} />
                          <span>{modeMeta.label}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-xs text-slate-600">
                        {rec.triggerType}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        {rec.startTime}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <span className={`text-[13px] font-semibold ${statusColor(rec.status)}`}>
                          {rec.status === 'partial' ? '部分成功' : statusLabel(rec.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-slate-900 font-medium whitespace-nowrap">
                        {rec.readCount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-emerald-700 whitespace-nowrap">
                        {rec.insertCount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-blue-700 whitespace-nowrap">
                        {rec.updateCount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={rec.dirtyCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                          {rec.dirtyCount}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {(rec.durationMs / 1000).toFixed(2)}s
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50/95 border-l border-slate-100/90 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.12)]">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(rec)}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors ${
                              rec.status === 'failed'
                                ? 'text-red-700 bg-red-50 hover:bg-red-100'
                                : rec.status === 'partial'
                                  ? 'text-amber-800 bg-amber-50 hover:bg-amber-100'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{rec.status === 'success' ? '详情' : '排查异常'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => onRetryTask(rec.taskId)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md disabled:opacity-50"
                          >
                            {isRunning ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RotateCw className="w-3.5 h-3.5" />
                            )}
                            <span>重跑</span>
                          </button>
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

      {/* Execution Inspector Drawer */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200/90 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedRecord.taskName} · 执行详情</h3>
                <p className="mt-0.5 text-xs text-slate-500 font-mono">
                  {selectedRecord.id} · {selectedRecord.startTime} · 水位线 {selectedRecord.checkpoint}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(runningTaskIds[selectedRecord.taskId])}
                  onClick={() => {
                    onRetryTask(selectedRecord.taskId);
                    setSelectedRecord(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-50"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>立即重跑</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Breakdown bar */}
              <div className="grid grid-cols-4 border border-slate-200 rounded-lg divide-x divide-slate-200 text-center">
                <div className="py-3">
                  <div className="text-[11px] text-slate-500">源端读取</div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                    {selectedRecord.readCount.toLocaleString()}
                  </div>
                </div>
                <div className="py-3">
                  <div className="text-[11px] text-slate-500">目标新增</div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-emerald-700">
                    {selectedRecord.insertCount.toLocaleString()}
                  </div>
                </div>
                <div className="py-3">
                  <div className="text-[11px] text-slate-500">目标更新</div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-blue-700">
                    {selectedRecord.updateCount.toLocaleString()}
                  </div>
                </div>
                <div className="py-3">
                  <div className="text-[11px] text-slate-500">脏数据拦截</div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-amber-700">
                    {selectedRecord.dirtyCount.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Pipeline Steps */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-3">流水线阶段耗时</h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {selectedRecord.steps.map((step, idx) => (
                    <div key={idx} className="px-4 py-3 flex items-start justify-between gap-4 text-xs">
                      <div>
                        <div className="font-medium text-slate-900">
                          {idx + 1}. {step.name}{' '}
                          <span
                            className={`ml-1.5 font-semibold ${
                              step.status === 'success'
                                ? 'text-emerald-700'
                                : step.status === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                            }`}
                          >
                            {step.status === 'success' ? '通过' : step.status === 'warning' ? '告警' : '失败'}
                          </span>
                        </div>
                        <div className="mt-1 text-slate-500">{step.detail}</div>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">{step.durationMs}ms</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dirty data samples if any */}
              {selectedRecord.dirtySamples.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-amber-800 mb-3">
                    脏数据拦截明细 ({selectedRecord.dirtySamples.length} 条)
                  </h4>
                  <div className="border border-amber-200 rounded-lg divide-y divide-amber-100 bg-amber-50/30">
                    {selectedRecord.dirtySamples.map((d, idx) => (
                      <div key={idx} className="p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">
                            行 #{d.rowIndex} · 主键 {d.primaryKeyValue} · 字段 {d.fieldName}
                          </span>
                          <span className="text-amber-700 font-medium">{d.reason}</span>
                        </div>
                        <pre className="text-[11px] font-mono text-slate-600 bg-white border border-amber-100 rounded p-2 overflow-x-auto">
                          {d.rawPayload}
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Raw execution logs */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-3">运行时结构化日志</h4>
                <pre className="p-4 text-xs font-mono leading-relaxed bg-slate-900 text-slate-200 rounded-lg overflow-x-auto">
                  {selectedRecord.logs.join('\n')}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
