import React, { useMemo, useState } from 'react';
import { Pencil, Search, X } from 'lucide-react';
import {
  ConflictPolicy,
  ScheduleType,
  SyncRule,
  SyncTask,
  SyncWriteMode,
} from '../types/sync';
import { ConfirmDeleteButton } from './ui/ConfirmDeleteButton';
import { SlideOverDrawer } from './ui/SlideOverDrawer';

interface SyncRulesViewProps {
  rules: SyncRule[];
  syncTasks: SyncTask[];
  onSaveRule: (rule: SyncRule, isEdit: boolean) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  openCreateSignal: number;
}

const WRITE_MODE_LABELS: Record<SyncWriteMode, string> = {
  full_overwrite: '全量覆盖写入',
  incremental_append: '增量仅追加',
  incremental_upsert: '增量主键合并 (Upsert)',
  soft_delete: '含逻辑删除同步',
};

const CONFLICT_LABELS: Record<ConflictPolicy, string> = {
  overwrite: '冲突覆盖',
  skip: '冲突跳过',
  abort: '冲突中断',
};

const CRON_PRESETS = [
  { label: '每 5 分钟', cron: '0 */5 * * * ?', summary: '每 5 分钟自动执行一次' },
  { label: '每 15 分钟', cron: '0 */15 * * * ?', summary: '每 15 分钟自动执行一次' },
  { label: '每 30 分钟', cron: '0 */30 * * * ?', summary: '每 30 分钟自动执行一次' },
  { label: '每小时整点', cron: '0 0 * * * ?', summary: '每小时整点执行（00分）' },
  { label: '每日 02:00', cron: '0 0 2 * * ?', summary: '每日 02:00 定时执行' },
];

function estimateNextCronRuns(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length < 5 || parts.length > 7) {
    return '自定义 Cron 表达式，将在保存时由调度引擎校验';
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) =>
    `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const minField = parts[1];
  const hourField = parts[2];

  const minStepMatch = minField.match(/^(?:\*|0)\/(\d+)$/);
  if (minStepMatch && hourField === '*') {
    const step = Math.max(1, Number(minStepMatch[1]));
    const base = new Date(now.getTime());
    base.setSeconds(0, 0);
    const rem = base.getMinutes() % step;
    base.setMinutes(base.getMinutes() + (step - rem));
    return [0, 1, 2].map((k) => fmt(new Date(base.getTime() + k * step * 60000))).join('  /  ');
  }

  if (/^\d+$/.test(minField) && hourField === '*') {
    const targetMin = Number(minField);
    const base = new Date(now.getTime());
    base.setSeconds(0, 0);
    if (base.getMinutes() >= targetMin) base.setHours(base.getHours() + 1);
    base.setMinutes(targetMin);
    return [0, 1, 2].map((k) => fmt(new Date(base.getTime() + k * 3600000))).join('  /  ');
  }

  if (/^\d+$/.test(minField) && /^\d+$/.test(hourField)) {
    const base = new Date(now.getTime());
    base.setHours(Number(hourField), Number(minField), 0, 0);
    if (base <= now) base.setDate(base.getDate() + 1);
    return [0, 1, 2].map((k) => fmt(new Date(base.getTime() + k * 86400000))).join('  /  ');
  }

  return '自定义 Cron 表达式，将由后端调度引擎解析触发时间';
}

export const SyncRulesView: React.FC<SyncRulesViewProps> = ({
  rules,
  syncTasks,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  openCreateSignal,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRules = useMemo(() => {
    if (!searchQuery.trim()) return rules;
    const q = searchQuery.toLowerCase();
    return rules.filter((r) =>
      `${r.name} ${r.code} ${r.scheduleSummary} ${r.cronExpression}`.toLowerCase().includes(q),
    );
  }, [rules, searchQuery]);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [scheduleType, setScheduleType] = useState<ScheduleType>('cron');
  const [cronExpression, setCronExpression] = useState('0 */15 * * * ?');
  const [scheduleSummary, setScheduleSummary] = useState('每 15 分钟自动执行一次');
  const [syncMode, setSyncMode] = useState<SyncWriteMode>('incremental_upsert');
  const [conflictPolicy, setConflictPolicy] = useState<ConflictPolicy>('overwrite');
  const [batchSize, setBatchSize] = useState(1000);
  const [timeoutSec, setTimeoutSec] = useState(300);
  const [retryCount, setRetryCount] = useState(3);
  const [retryIntervalSec, setRetryIntervalSec] = useState(30);
  const [dirtyThresholdCount, setDirtyThresholdCount] = useState(50);
  const [description, setDescription] = useState('');

  const openCreate = React.useCallback(() => {
    setEditingId(null);
    setName('');
    setCode('');
    setScheduleType('cron');
    setCronExpression('0 */15 * * * ?');
    setScheduleSummary('每 15 分钟自动执行一次');
    setSyncMode('incremental_upsert');
    setConflictPolicy('overwrite');
    setBatchSize(1000);
    setTimeoutSec(300);
    setRetryCount(3);
    setRetryIntervalSec(30);
    setDirtyThresholdCount(50);
    setDescription('');
    setDrawerOpen(true);
  }, []);

  React.useEffect(() => {
    if (openCreateSignal > 0) {
      openCreate();
    }
  }, [openCreateSignal, openCreate]);

  const openEdit = (rule: SyncRule) => {
    setEditingId(rule.id);
    setName(rule.name);
    setCode(rule.code);
    setScheduleType(rule.scheduleType);
    setCronExpression(rule.cronExpression);
    setScheduleSummary(rule.scheduleSummary);
    setSyncMode(rule.syncMode);
    setConflictPolicy(rule.conflictPolicy);
    setBatchSize(rule.batchSize);
    setTimeoutSec(rule.timeoutSec);
    setRetryCount(rule.retryCount);
    setRetryIntervalSec(rule.retryIntervalSec);
    setDirtyThresholdCount(rule.dirtyThresholdCount);
    setDescription(rule.description);
    setDrawerOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const existing = editingId ? rules.find((r) => r.id === editingId) : undefined;
    const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const payload: SyncRule = {
      id: existing?.id ?? `rule-${Date.now().toString(36)}`,
      name: name.trim(),
      code: code.trim() || `RULE_${Date.now().toString().slice(-4)}`,
      scheduleType,
      cronExpression: scheduleType === 'cron' ? cronExpression.trim() : '-',
      scheduleSummary:
        scheduleType === 'manual'
          ? '仅支持人工手动触发'
          : scheduleType === 'webhook'
            ? '接收外部 Webhook 事件触发'
            : scheduleSummary.trim() || cronExpression,
      syncMode,
      conflictPolicy,
      batchSize,
      timeoutSec,
      retryCount,
      retryIntervalSec,
      dirtyThresholdCount,
      enabled: existing?.enabled ?? true,
      description: description.trim() || '标准化数据同步调度与容错治理策略。',
      updatedAt: nowStr,
    };
    onSaveRule(payload, Boolean(editingId));
    setDrawerOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="text-sm font-semibold text-slate-900">同步规则</span>
            <span className="font-mono tabular-nums text-slate-500">({filteredRules.length})</span>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="搜索同步规则"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索规则名、编码或 Cron..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50/70 focus:bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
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
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">规则名称</th>
                <th className="py-2.5 px-3 whitespace-nowrap">规则编码</th>
                <th className="py-2.5 px-3 whitespace-nowrap">调度频率</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Cron 表达式</th>
                <th className="py-2.5 px-3 whitespace-nowrap">写入模式</th>
                <th className="py-2.5 px-3 whitespace-nowrap">冲突策略</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">单批条数</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">超时(秒)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">重试次数</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">熔断阈值</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">绑定任务</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">状态</th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap sticky right-0 z-10 bg-slate-50/95 border-l border-slate-200/60">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRules.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-16 text-center">
                    <p className="text-sm font-medium text-slate-900">未找到匹配的同步规则</p>
                    {searchQuery.trim() && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-3 px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        重置筛选
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredRules.map((rule) => {
                  const refCount = syncTasks.filter((t) => t.ruleId === rule.id).length;
                  return (
                    <tr key={rule.id} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 align-middle max-w-[180px]">
                        <button
                          type="button"
                          onClick={() => openEdit(rule)}
                          title={rule.name}
                          className="block w-full text-left text-sm font-semibold text-slate-900 hover:text-blue-700 truncate transition-colors"
                        >
                          {rule.name}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap font-mono text-xs text-slate-500">
                        {rule.code}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-[13px] text-slate-800">
                        {rule.scheduleSummary}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap font-mono text-xs text-slate-600">
                        {rule.scheduleType === 'cron'
                          ? rule.cronExpression
                          : rule.scheduleType === 'webhook'
                            ? 'Webhook'
                            : '-'}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-xs font-medium text-slate-800">
                        {WRITE_MODE_LABELS[rule.syncMode]}
                      </td>
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap text-xs text-slate-600">
                        {CONFLICT_LABELS[rule.conflictPolicy]}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-700">
                        {rule.batchSize.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        {rule.timeoutSec}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        {rule.retryCount}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        {rule.dirtyThresholdCount}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-right font-mono tabular-nums text-[13px] font-semibold text-slate-800">
                        {refCount}
                      </td>
                      <td className="py-3.5 px-3 align-middle text-center whitespace-nowrap">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.enabled}
                          aria-label={rule.enabled ? `停用规则 ${rule.name}` : `启用规则 ${rule.name}`}
                          onClick={() => onToggleRule(rule.id)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                            rule.enabled ? 'bg-blue-600' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                              rule.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50/95 border-l border-slate-100/90 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.12)]">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEdit(rule)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>编辑</span>
                          </button>
                          <ConfirmDeleteButton
                            title="删除规则"
                            onConfirm={() => onDeleteRule(rule.id)}
                          />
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

      {/* Add / Edit Rule Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? '编辑同步规则' : '新建同步规则'}
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200/60 rounded-lg transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              form="sync-rule-form"
              className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              {editingId ? '保存规则修改' : '确认创建规则'}
            </button>
          </div>
        }
      >
        <form id="sync-rule-form" onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="rule-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                规则名称 *
              </label>
              <input
                id="rule-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="高频增量同步策略"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="rule-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                规则编码
              </label>
              <input
                id="rule-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="留空自动生成"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="text-xs font-medium text-slate-700">触发调度方式</div>
            <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'cron', label: 'Cron 定时调度' },
                  { id: 'manual', label: '仅手动触发' },
                  { id: 'webhook', label: '事件 Webhook' },
                ] as Array<{ id: ScheduleType; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScheduleType(item.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    scheduleType === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {scheduleType === 'cron' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {CRON_PRESETS.map((p) => (
                    <button
                      key={p.cron}
                      type="button"
                      onClick={() => {
                        setCronExpression(p.cron);
                        setScheduleSummary(p.summary);
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                        cronExpression === p.cron
                          ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rule-cron" className="block text-xs font-medium text-slate-700 mb-1">
                      Cron 表达式
                    </label>
                    <input
                      id="rule-cron"
                      value={cronExpression}
                      onChange={(e) => setCronExpression(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="rule-summary" className="block text-xs font-medium text-slate-700 mb-1">
                      可读描述
                    </label>
                    <input
                      id="rule-summary"
                      value={scheduleSummary}
                      onChange={(e) => setScheduleSummary(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 font-mono tabular-nums">
                  预计触发：{estimateNextCronRuns(cronExpression)}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200">
            <div>
              <label htmlFor="rule-write-mode" className="block text-xs font-medium text-slate-700 mb-1.5">
                写入同步模式
              </label>
              <select
                id="rule-write-mode"
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value as SyncWriteMode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {Object.entries(WRITE_MODE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-conflict" className="block text-xs font-medium text-slate-700 mb-1.5">
                主键冲突处理
              </label>
              <select
                id="rule-conflict"
                value={conflictPolicy}
                onChange={(e) => setConflictPolicy(e.target.value as ConflictPolicy)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="overwrite">冲突时覆盖更新</option>
                <option value="skip">冲突时跳过保留</option>
                <option value="abort">冲突即中断事务</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rule-batch" className="block text-xs font-medium text-slate-700 mb-1">
                单批写入条数
              </label>
              <input
                id="rule-batch"
                type="number"
                min={50}
                max={20000}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="rule-timeout" className="block text-xs font-medium text-slate-700 mb-1">
                单次超时 (秒)
              </label>
              <input
                id="rule-timeout"
                type="number"
                min={30}
                max={7200}
                value={timeoutSec}
                onChange={(e) => setTimeoutSec(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="rule-dirty-threshold" className="block text-xs font-medium text-slate-700 mb-1">
                脏数据熔断条数
              </label>
              <input
                id="rule-dirty-threshold"
                type="number"
                min={0}
                max={5000}
                value={dirtyThresholdCount}
                onChange={(e) => setDirtyThresholdCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rule-retry-count" className="block text-xs font-medium text-slate-700 mb-1">
                失败自动重试次数
              </label>
              <input
                id="rule-retry-count"
                type="number"
                min={0}
                max={10}
                value={retryCount}
                onChange={(e) => setRetryCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="rule-retry-interval" className="block text-xs font-medium text-slate-700 mb-1">
                重试退避间隔 (秒)
              </label>
              <input
                id="rule-retry-interval"
                type="number"
                min={0}
                max={600}
                value={retryIntervalSec}
                onChange={(e) => setRetryIntervalSec(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rule-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              规则说明
            </label>
            <textarea
              id="rule-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
