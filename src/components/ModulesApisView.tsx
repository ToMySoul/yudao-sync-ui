import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Globe,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiProtocol,
  BusinessModule,
  ModuleApiEndpoint,
  SyncTask,
  TargetField,
} from '../types/sync';

interface ModulesApisViewProps {
  modules: BusinessModule[];
  syncTasks: SyncTask[];
  onSaveModule: (mod: BusinessModule, isEdit: boolean) => void;
  onDeleteModule: (moduleId: string) => void;
  onAddField: (moduleId: string, field: TargetField) => void;
  onRemoveField: (moduleId: string, fieldId: string) => void;
  onAddEndpoint: (moduleId: string, endpoint: ModuleApiEndpoint) => void;
  onToggleEndpoint: (moduleId: string, endpointId: string) => void;
  onDeleteEndpoint: (moduleId: string, endpointId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  openCreateSignal: number;
}

export const ModulesApisView: React.FC<ModulesApisViewProps> = ({
  modules,
  syncTasks,
  onSaveModule,
  onDeleteModule,
  onAddField,
  onRemoveField,
  onAddEndpoint,
  onToggleEndpoint,
  onDeleteEndpoint,
  onNotify,
  openCreateSignal,
}) => {
  const [selectedId, setSelectedId] = useState<string>(modules[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailTab, setDetailTab] = useState<'fields' | 'endpoints'>('fields');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteMod, setConfirmDeleteMod] = useState(false);
  const [confirmDeleteEpId, setConfirmDeleteEpId] = useState<string | null>(null);
  const [testingEpId, setTestingEpId] = useState<string | null>(null);
  const [epTestResults, setEpTestResults] = useState<Record<string, { latencyMs: number; testedAt: string }>>({});

  // Modals
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [addFieldOpen, setAddFieldOpen] = useState(false);
  const [addEndpointOpen, setAddEndpointOpen] = useState(false);

  // Module form
  const [modName, setModName] = useState('');
  const [modCode, setModCode] = useState('');
  const [modCategory, setModCategory] = useState('主数据中心');
  const [modOwner, setModOwner] = useState('数据中台组');
  const [modTable, setModTable] = useState('');
  const [modStatus, setModStatus] = useState<BusinessModule['status']>('active');
  const [modDesc, setModDesc] = useState('');

  // New field form
  const [fName, setFName] = useState('');
  const [fLabel, setFLabel] = useState('');
  const [fType, setFType] = useState<TargetField['type']>('VARCHAR');
  const [fRequired, setFRequired] = useState(false);
  const [fPrimaryKey, setFPrimaryKey] = useState(false);
  const [fDesc, setFDesc] = useState('');

  // New endpoint form
  const [epName, setEpName] = useState('');
  const [epProtocol, setEpProtocol] = useState<ApiProtocol>('HTTPS');
  const [epMethod, setEpMethod] = useState<ModuleApiEndpoint['method']>('POST');
  const [epPath, setEpPath] = useState('/api/v1/sync/');
  const [epDirection, setEpDirection] = useState<ModuleApiEndpoint['direction']>('数据写入接口');
  const [epAuth, setEpAuth] = useState<ModuleApiEndpoint['authMode']>('OAuth2 Bearer');
  const [epQps, setEpQps] = useState(100);
  const [epIdempotent, setEpIdempotent] = useState('id');
  const [epDesc, setEpDesc] = useState('');

  const openCreateModule = React.useCallback(() => {
    setEditingModuleId(null);
    setModName('');
    setModCode('');
    setModCategory('主数据中心');
    setModOwner('数据中台组');
    setModTable('');
    setModStatus('active');
    setModDesc('');
    setModuleModalOpen(true);
  }, []);

  React.useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateModule();
    }
  }, [openCreateSignal, openCreateModule]);

  const openEditModule = (mod: BusinessModule) => {
    setEditingModuleId(mod.id);
    setModName(mod.name);
    setModCode(mod.code);
    setModCategory(mod.category);
    setModOwner(mod.owner);
    setModTable(mod.targetTable);
    setModStatus(mod.status);
    setModDesc(mod.description);
    setModuleModalOpen(true);
  };

  const filteredModules = useMemo(() => {
    if (!searchQuery.trim()) return modules;
    const q = searchQuery.toLowerCase();
    return modules.filter((m) =>
      `${m.name} ${m.code} ${m.targetTable} ${m.category}`.toLowerCase().includes(q),
    );
  }, [modules, searchQuery]);

  const activeModule = useMemo(
    () => modules.find((m) => m.id === selectedId) ?? modules[0] ?? null,
    [modules, selectedId],
  );

  const boundTasks = useMemo(
    () => (activeModule ? syncTasks.filter((t) => t.targetModuleId === activeModule.id) : []),
    [syncTasks, activeModule],
  );

  const handleCopyCurl = (ep: ModuleApiEndpoint) => {
    const scheme = ep.protocol.toLowerCase();
    const curl = `curl -X ${ep.method} "${scheme}://sync-gateway.internal${ep.path}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer <ACCESS_TOKEN>" \\\n  -d '{"records": []}'`;
    navigator.clipboard?.writeText(curl);
    setCopiedId(ep.id);
    onNotify('success', `已复制接口「${ep.name}」cURL 调试命令`);
    window.setTimeout(() => setCopiedId((prev) => (prev === ep.id ? null : prev)), 2000);
  };

  const handleTestEndpoint = async (ep: ModuleApiEndpoint) => {
    setTestingEpId(ep.id);
    await new Promise((r) => window.setTimeout(r, 360));
    const latencyMs = 12 + Math.floor(Math.random() * 35);
    const nowTime = new Date().toTimeString().slice(0, 8);
    setEpTestResults((prev) => ({ ...prev, [ep.id]: { latencyMs, testedAt: nowTime } }));
    setTestingEpId(null);
    onNotify('success', `${ep.protocol} ${ep.method} ${ep.path} 响应 200 OK · ${latencyMs}ms`);
  };

  const handleSaveModuleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modName.trim() || !modTable.trim()) return;
    const existing = editingModuleId ? modules.find((m) => m.id === editingModuleId) : undefined;
    const payload: BusinessModule = existing
      ? {
          ...existing,
          name: modName.trim(),
          code: modCode.trim() || existing.code,
          category: modCategory.trim() || existing.category,
          owner: modOwner.trim() || existing.owner,
          targetTable: modTable.trim(),
          status: modStatus,
          description: modDesc.trim() || existing.description,
        }
      : {
          id: `mod-${Date.now().toString(36)}`,
          name: modName.trim(),
          code: modCode.trim() || `MOD_${Date.now().toString().slice(-4)}`,
          category: modCategory,
          owner: modOwner.trim() || '数据中台组',
          targetTable: modTable.trim(),
          description: modDesc.trim() || modName.trim(),
          status: modStatus,
          fields: [
            {
              id: `f-${Date.now()}-1`,
              name: 'biz_id',
              label: '业务主键',
              type: 'VARCHAR',
              required: true,
              isPrimaryKey: true,
              description: '模块唯一业务标识',
            },
            {
              id: `f-${Date.now()}-2`,
              name: 'updated_at',
              label: '同步更新时间',
              type: 'DATETIME',
              required: true,
              description: '最后同步写入时间',
            },
          ],
          endpoints: [
            {
              id: `ep-${Date.now()}-1`,
              name: `${modName.trim()}批量写入接口`,
              method: 'POST',
              protocol: 'HTTPS',
              path: `/api/v1/sync/${modTable.trim().replace(/^biz_/, '')}/upsert`,
              direction: '数据写入接口',
              authMode: 'OAuth2 Bearer',
              rateLimitQps: 100,
              idempotentKey: 'biz_id',
              status: 'active',
              description: '标准数据同步写入接口',
            },
          ],
        };
    onSaveModule(payload, Boolean(existing));
    setSelectedId(payload.id);
    setModuleModalOpen(false);
  };

  const handleAddFieldSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModule || !fName.trim()) return;
    onAddField(activeModule.id, {
      id: `f-${Date.now().toString(36)}`,
      name: fName.trim(),
      label: fLabel.trim() || fName.trim(),
      type: fType,
      required: fRequired || fPrimaryKey,
      isPrimaryKey: fPrimaryKey,
      description: fDesc.trim() || '业务字段',
    });
    setFName('');
    setFLabel('');
    setFDesc('');
    setFRequired(false);
    setFPrimaryKey(false);
    setAddFieldOpen(false);
  };

  const handleAddEndpointSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModule || !epName.trim() || !epPath.trim()) return;
    onAddEndpoint(activeModule.id, {
      id: `ep-${Date.now().toString(36)}`,
      name: epName.trim(),
      protocol: epProtocol,
      method: epMethod,
      path: epPath.trim(),
      direction: epDirection,
      authMode: epAuth,
      rateLimitQps: epQps,
      idempotentKey: epIdempotent.trim() || 'none',
      status: 'active',
      description: epDesc.trim() || '标准开放接口',
    });
    setEpName('');
    setEpPath('/api/v1/sync/');
    setEpDesc('');
    setAddEndpointOpen(false);
  };

  return (
    <div className="grid grid-cols-12 gap-5 items-start">
      {/* Left: Business Module Catalog */}
      <div className="col-span-4 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">业务功能模块 ({modules.length})</h2>
            <button
              type="button"
              onClick={openCreateModule}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增模块</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索模块名、目标表..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
          {filteredModules.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              未找到匹配的功能模块
            </div>
          ) : (
            filteredModules.map((mod) => {
              const isSelected = activeModule?.id === mod.id;
              const linkedCount = syncTasks.filter((t) => t.targetModuleId === mod.id).length;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(mod.id);
                    setConfirmDeleteMod(false);
                  }}
                  className={`relative w-full text-left px-4 py-3.5 transition-colors block ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
                  }`}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-3 bottom-3 w-[3px] bg-blue-600 rounded-r-full"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold truncate ${isSelected ? 'text-blue-700' : 'text-slate-900'}`}>
                      {mod.name}
                    </span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                      {linkedCount} 任务
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400 font-mono truncate">{mod.targetTable}</div>
                  <div className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
                    <span>{mod.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{mod.fields.length} 字段</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{mod.endpoints.length} 接口</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Module Schema & Interface Workbench */}
      <div className="col-span-8 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {!activeModule ? (
          <div className="py-20 text-center text-sm text-slate-500">请选择左侧功能模块</div>
        ) : (
          <>
            {/* Module Overview Header with Edit & Delete */}
            <div className="px-6 py-5 border-b border-slate-200">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{activeModule.name}</h3>
                  <div className="mt-1 text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-slate-700">{activeModule.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>目标表 <code className="font-mono text-slate-800">{activeModule.targetTable}</code></span>
                    <span aria-hidden="true">·</span>
                    <span>负责人：{activeModule.owner}</span>
                    <span aria-hidden="true">·</span>
                    <span className={activeModule.status === 'active' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                      {activeModule.status === 'active' ? '运行中' : '维护中'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModule(activeModule)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>编辑模块</span>
                  </button>
                  {confirmDeleteMod ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteModule(activeModule.id);
                          setConfirmDeleteMod(false);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMod(false)}
                        className="px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md"
                      >
                        取消
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMod(true)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="删除功能模块"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {boundTasks.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap text-xs text-slate-500">
                  <span>已绑定同步任务：</span>
                  {boundTasks.map((t, i) => (
                    <React.Fragment key={t.id}>
                      {i > 0 && <span aria-hidden="true">/</span>}
                      <span className="font-medium text-slate-800">{t.name}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>

            {/* Detail Sub-tabs */}
            <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDetailTab('fields')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    detailTab === 'fields' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>目标表字段 ({activeModule.fields.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('endpoints')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    detailTab === 'endpoints'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>业务接口与 Webhook ({activeModule.endpoints.length})</span>
                </button>
              </div>

              {detailTab === 'fields' ? (
                <button
                  type="button"
                  onClick={() => setAddFieldOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增目标字段</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddEndpointOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>注册业务接口</span>
                </button>
              )}
            </div>

            {/* Tab 1: Target Fields Schema Table */}
            {detailTab === 'fields' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 pl-6 pr-4 whitespace-nowrap">目标字段名</th>
                      <th className="py-3 px-4 whitespace-nowrap">业务中文名</th>
                      <th className="py-3 px-4 whitespace-nowrap">数据类型</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">主键</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">是否必填</th>
                      <th className="py-3 px-4 whitespace-nowrap">说明</th>
                      <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {activeModule.fields.map((field) => (
                      <tr key={field.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-6 pr-4 font-mono font-medium text-slate-900">{field.name}</td>
                        <td className="py-3 px-4 text-slate-800">{field.label}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{field.type}</td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {field.isPrimaryKey ? (
                            <span className="font-semibold text-blue-700">是</span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {field.required ? (
                            <span className="text-slate-800 font-medium">必填</span>
                          ) : (
                            <span className="text-slate-400">可空</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{field.description}</td>
                        <td className="py-3 pl-3 pr-6 text-right">
                          <button
                            type="button"
                            onClick={() => onRemoveField(activeModule.id, field.id)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="移除字段"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Tab 2: Module API Endpoints */
              <div className="divide-y divide-slate-100">
                {activeModule.endpoints.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    暂无注册接口，点击右上角「注册业务接口」添加。
                  </div>
                ) : (
                  activeModule.endpoints.map((ep) => {
                    const testRes = epTestResults[ep.id];
                    return (
                      <div key={ep.id} className="px-6 py-4 hover:bg-slate-50/60 transition-colors">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm flex-wrap">
                              <span className="font-semibold text-slate-900">{ep.name}</span>
                              <span className="text-xs text-slate-400">·</span>
                              <span className="text-xs text-slate-600">{ep.direction}</span>
                              <span className="text-xs text-slate-400">·</span>
                              <span
                                className={`text-xs font-medium ${
                                  ep.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {ep.status === 'active' ? '启用中' : '已停用'}
                              </span>
                            </div>
                            <div className="mt-1.5 font-mono text-xs text-slate-800 flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-blue-700">{ep.protocol}</span>
                              <span className="font-semibold text-slate-900">{ep.method}</span>
                              <span className="text-slate-700">{ep.path}</span>
                            </div>
                            <div className="mt-2 text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                              <span>鉴权：{ep.authMode}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">限流：{ep.rateLimitQps} QPS</span>
                              <span aria-hidden="true">·</span>
                              <span>幂等键：<code className="font-mono text-slate-700">{ep.idempotentKey}</code></span>
                              {testRes && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-emerald-700">
                                    200 OK ({testRes.latencyMs}ms · {testRes.testedAt})
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={testingEpId === ep.id}
                              onClick={() => handleTestEndpoint(ep)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
                            >
                              {testingEpId === ep.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                              <span>拨测</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyCurl(ep)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                            >
                              {copiedId === ep.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>已复制</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>复制 cURL</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleEndpoint(activeModule.id, ep.id)}
                              className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md whitespace-nowrap"
                            >
                              {ep.status === 'active' ? '停用' : '启用'}
                            </button>
                            {confirmDeleteEpId === ep.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteEndpoint(activeModule.id, ep.id);
                                    setConfirmDeleteEpId(null);
                                  }}
                                  className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                                >
                                  确认
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEpId(null)}
                                  className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-md"
                                >
                                  取消
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEpId(ep.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                                title="删除接口"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal: Create / Edit Business Module */}
      {moduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingModuleId ? '编辑功能模块' : '新增业务功能模块'}
              </h3>
              <button type="button" onClick={() => setModuleModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveModuleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">模块名称 *</label>
                  <input
                    required
                    value={modName}
                    onChange={(e) => setModName(e.target.value)}
                    placeholder="如：供应商档案 SRM"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">模块编码</label>
                  <input
                    value={modCode}
                    onChange={(e) => setModCode(e.target.value)}
                    placeholder="如：MOD_SRM_VENDOR"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">目标落地数据表 *</label>
                  <input
                    required
                    value={modTable}
                    onChange={(e) => setModTable(e.target.value)}
                    placeholder="biz_srm_vendor"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">所属业务域</label>
                  <input
                    value={modCategory}
                    onChange={(e) => setModCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">负责团队</label>
                  <input
                    value={modOwner}
                    onChange={(e) => setModOwner(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">服务状态</label>
                  <select
                    value={modStatus}
                    onChange={(e) => setModStatus(e.target.value as BusinessModule['status'])}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="active">运行中</option>
                    <option value="maintenance">维护中</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">模块备注</label>
                <textarea
                  rows={2}
                  value={modDesc}
                  onChange={(e) => setModDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModuleModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  {editingModuleId ? '保存修改' : '确认新增'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Target Field */}
      {addFieldOpen && activeModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">新增目标表字段 ({activeModule.targetTable})</h3>
              <button type="button" onClick={() => setAddFieldOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddFieldSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">字段英文名 *</label>
                  <input
                    required
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    placeholder="如 ext_ref_no"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">中文名称 *</label>
                  <input
                    required
                    value={fLabel}
                    onChange={(e) => setFLabel(e.target.value)}
                    placeholder="如 外部关联号"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">数据类型</label>
                <select
                  value={fType}
                  onChange={(e) => setFType(e.target.value as TargetField['type'])}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white"
                >
                  <option value="VARCHAR">VARCHAR</option>
                  <option value="BIGINT">BIGINT</option>
                  <option value="INT">INT</option>
                  <option value="DECIMAL">DECIMAL</option>
                  <option value="DATETIME">DATETIME</option>
                  <option value="BOOLEAN">BOOLEAN</option>
                  <option value="JSON">JSON</option>
                </select>
              </div>
              <div className="flex items-center gap-6">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={fRequired} onChange={(e) => setFRequired(e.target.checked)} />
                  <span>非空约束 (NOT NULL)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={fPrimaryKey} onChange={(e) => setFPrimaryKey(e.target.checked)} />
                  <span>业务主键</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">说明</label>
                <input
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setAddFieldOpen(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                  取消
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg">
                  添加字段
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Module API Endpoint */}
      {addEndpointOpen && activeModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200/90 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">注册业务接口 · {activeModule.name}</h3>
              <button type="button" onClick={() => setAddEndpointOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddEndpointSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">接口名称 *</label>
                <input
                  required
                  value={epName}
                  onChange={(e) => setEpName(e.target.value)}
                  placeholder="例如：主数据增量推送回调接口"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">协议</label>
                  <select
                    value={epProtocol}
                    onChange={(e) => setEpProtocol(e.target.value as ApiProtocol)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="HTTPS">HTTPS</option>
                    <option value="HTTP">HTTP</option>
                  </select>
                </div>
                <div className="col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">方法</label>
                  <select
                    value={epMethod}
                    onChange={(e) => setEpMethod(e.target.value as ModuleApiEndpoint['method'])}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="GET">GET</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>
                <div className="col-span-6">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">接口路径 *</label>
                  <input
                    required
                    value={epPath}
                    onChange={(e) => setEpPath(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">接口方向</label>
                  <select
                    value={epDirection}
                    onChange={(e) => setEpDirection(e.target.value as ModuleApiEndpoint['direction'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="数据写入接口">数据写入接口</option>
                    <option value="数据查询接口">数据查询接口</option>
                    <option value="事件回调 Webhook">事件回调 Webhook</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">鉴权方式</label>
                  <select
                    value={epAuth}
                    onChange={(e) => setEpAuth(e.target.value as ModuleApiEndpoint['authMode'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="OAuth2 Bearer">OAuth2 Bearer</option>
                    <option value="API Key + HMAC">API Key + HMAC</option>
                    <option value="内网免鉴权">内网免鉴权</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">限流 (QPS)</label>
                  <input
                    type="number"
                    value={epQps}
                    onChange={(e) => setEpQps(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">幂等校验键</label>
                  <input
                    value={epIdempotent}
                    onChange={(e) => setEpIdempotent(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">接口说明</label>
                  <input
                    value={epDesc}
                    onChange={(e) => setEpDesc(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setAddEndpointOpen(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                  取消
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg">
                  确认注册接口
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
