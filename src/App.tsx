import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Code2,
  Globe,
  Info,
  Plus,
  TableProperties,
  X,
  XCircle,
} from 'lucide-react';
import { DataSourcesView } from './components/DataSourcesView';
import { ExecutionLogsView } from './components/ExecutionLogsView';
import { FieldMappingView } from './components/FieldMappingView';
import { ModulesApisView } from './components/ModulesApisView';
import { SyncRulesView } from './components/SyncRulesView';
import { SyncTasksView } from './components/SyncTasksView';
import { useSyncStore } from './store/useSyncStore';
import { IntegrationMode, NavSection } from './types/sync';

interface TopTabItem {
  id: NavSection;
  label: string;
  primaryCta?: string;
}

const TOP_TABS: TopTabItem[] = [
  { id: 'datasources', label: '数据源管理', primaryCta: '新增数据源' },
  { id: 'modules_apis', label: '功能模块与接口', primaryCta: '新增功能模块' },
  { id: 'sync_rules', label: '同步规则', primaryCta: '新建同步规则' },
  { id: 'sync_tasks', label: '数据同步', primaryCta: '新建同步任务' },
  { id: 'field_mapping', label: '字段映射' },
  { id: 'execution_logs', label: '执行记录' },
];

export default function App() {
  const store = useSyncStore();
  const [activeSection, setActiveSection] = useState<NavSection>('datasources');
  const [mappingTaskId, setMappingTaskId] = useState<string | null>(null);
  const [execTaskFilter, setExecTaskFilter] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [createTaskRequest, setCreateTaskRequest] = useState<{
    mode: IntegrationMode;
    nonce: number;
  }>({ mode: 'table_mapping', nonce: 0 });
  const createMenuRef = useRef<HTMLDivElement>(null);

  const [createSignals, setCreateSignals] = useState<Record<NavSection, number>>({
    datasources: 0,
    modules_apis: 0,
    sync_rules: 0,
    sync_tasks: 0,
    field_mapping: 0,
    execution_logs: 0,
  });

  useEffect(() => {
    if (!createMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setCreateMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [createMenuOpen]);

  const taskCountBySource = useMemo(() => {
    const map: Record<string, number> = {};
    store.syncTasks.forEach((t) => {
      map[t.sourceId] = (map[t.sourceId] ?? 0) + 1;
    });
    return map;
  }, [store.syncTasks]);

  const tabCounts: Partial<Record<NavSection, number>> = {
    datasources: store.dataSources.length,
    modules_apis: store.modules.length,
    sync_rules: store.syncRules.length,
    sync_tasks: store.syncTasks.length,
    execution_logs: store.executionRecords.length,
  };

  const handleOpenFieldMapping = (taskId: string) => {
    setMappingTaskId(taskId);
    setActiveSection('field_mapping');
  };

  const handleOpenExecutionLogs = (taskName: string) => {
    setExecTaskFilter(taskName);
    setActiveSection('execution_logs');
  };

  const handlePrimaryCta = () => {
    if (activeSection === 'sync_tasks') {
      setCreateMenuOpen((prev) => !prev);
      return;
    }
    setCreateSignals((prev) => ({
      ...prev,
      [activeSection]: prev[activeSection] + 1,
    }));
  };

  const handleSelectCreateTaskMode = (mode: IntegrationMode) => {
    setCreateMenuOpen(false);
    setCreateTaskRequest((prev) => ({ mode, nonce: prev.nonce + 1 }));
  };

  const currentTab = TOP_TABS.find((t) => t.id === activeSection) ?? TOP_TABS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Single-Row Horizontal Tab Navigation Bar (Aligned to Host Console) */}
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-30">
        <div className="max-w-[1440px] w-full mx-auto px-6 h-14 flex items-center justify-between gap-6">
          <nav
            aria-label="主导航"
            className="flex items-center gap-1 h-full overflow-x-auto min-w-0"
          >
            {TOP_TABS.map((tab) => {
              const active = activeSection === tab.id;
              const count = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setActiveSection(tab.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full px-3.5 inline-flex items-center gap-1.5 text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 rounded-md ${
                    active
                      ? 'text-blue-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof count === 'number' && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        active ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-0.5 bg-blue-600 rounded-t-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0 relative" ref={createMenuRef}>
            {currentTab.primaryCta && (
              <button
                type="button"
                onClick={handlePrimaryCta}
                aria-haspopup={activeSection === 'sync_tasks' ? 'menu' : undefined}
                aria-expanded={activeSection === 'sync_tasks' ? createMenuOpen : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-[0_1px_2px_rgba(37,99,235,0.25)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{currentTab.primaryCta}</span>
                {activeSection === 'sync_tasks' && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 ml-0.5 transition-transform ${
                      createMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </button>
            )}

            {activeSection === 'sync_tasks' && createMenuOpen && (
              <div
                role="menu"
                aria-label="选择对接方式"
                className="absolute right-0 top-full mt-2 w-60 bg-white border border-slate-200/90 rounded-xl shadow-lg py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCreateTaskMode('table_mapping')}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 transition-colors"
                >
                  <TableProperties className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">数据表映射</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">库到库多表映射与结构对比</div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCreateTaskMode('sql_query')}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 transition-colors"
                >
                  <Code2 className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">数据库查询 SQL</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">自定义关联聚合 SQL 抽取</div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCreateTaskMode('api_http')}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 transition-colors"
                >
                  <Globe className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">API 接口集成</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">HTTPS / HTTP 分页拉取与解析</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Viewport */}
      <main className="flex-1 px-6 py-5 max-w-[1440px] w-full mx-auto">
        {activeSection === 'datasources' && (
          <DataSourcesView
            dataSources={store.dataSources}
            taskCountBySource={taskCountBySource}
            onSave={store.saveDataSource}
            onDelete={store.deleteDataSource}
            onTestConnection={store.testDataSourceConnection}
            openCreateSignal={createSignals.datasources}
          />
        )}

        {activeSection === 'modules_apis' && (
          <ModulesApisView
            modules={store.modules}
            syncTasks={store.syncTasks}
            onSaveModule={store.saveModule}
            onDeleteModule={store.deleteModule}
            onAddField={store.addFieldToModule}
            onRemoveField={store.removeFieldFromModule}
            onAddEndpoint={store.addEndpointToModule}
            onToggleEndpoint={store.toggleEndpointStatus}
            onDeleteEndpoint={store.deleteEndpointFromModule}
            onNotify={store.notify}
            openCreateSignal={createSignals.modules_apis}
          />
        )}

        {activeSection === 'sync_rules' && (
          <SyncRulesView
            rules={store.syncRules}
            syncTasks={store.syncTasks}
            onSaveRule={store.saveSyncRule}
            onToggleRule={store.toggleSyncRule}
            onDeleteRule={store.deleteSyncRule}
            openCreateSignal={createSignals.sync_rules}
          />
        )}

        {activeSection === 'sync_tasks' && (
          <SyncTasksView
            tasks={store.syncTasks}
            dataSources={store.dataSources}
            modules={store.modules}
            syncRules={store.syncRules}
            runningTaskIds={store.runningTaskIds}
            onSaveTask={store.saveSyncTask}
            onToggleTask={store.toggleSyncTask}
            onDeleteTask={store.deleteSyncTask}
            onRunTask={(id, override) => store.runSyncTask(id, '手动触发', override)}
            onOpenFieldMapping={handleOpenFieldMapping}
            onOpenExecutionLogs={handleOpenExecutionLogs}
            onNotify={store.notify}
            createTaskRequest={createTaskRequest}
          />
        )}

        {activeSection === 'field_mapping' && (
          <FieldMappingView
            tasks={store.syncTasks}
            dataSources={store.dataSources}
            modules={store.modules}
            initialTaskId={mappingTaskId}
            onSaveMappings={store.saveTaskMappings}
          />
        )}

        {activeSection === 'execution_logs' && (
          <ExecutionLogsView
            records={store.executionRecords}
            runningTaskIds={store.runningTaskIds}
            initialTaskFilter={execTaskFilter}
            onClearInitialFilter={() => setExecTaskFilter(null)}
            onRetryTask={(taskId) => store.runSyncTask(taskId, '失败重试')}
            onNotify={store.notify}
          />
        )}
      </main>

      {/* Transient Toast Notification */}
      {store.toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg border border-slate-800 flex items-center gap-3 text-xs"
        >
          {store.toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {store.toast.type === 'error' && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
          {store.toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0" />}
          <span className="leading-snug">{store.toast.message}</span>
          <button
            type="button"
            onClick={store.dismissToast}
            className="text-slate-400 hover:text-white ml-2 shrink-0"
            aria-label="关闭通知"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
