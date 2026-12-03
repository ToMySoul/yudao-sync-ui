# PRODUCT.md — 数联同步中心（yudao-sync-ui）

## 产品定位与运行模式
- **形态**：嵌入宿主后台的 PC Web 企业级数据同步与集成控制台
- **核心模式**：**Operate（操作型工作台）** — 以高信息密度下的快速扫描、配置零歧义、状态可追溯和低误操作风险为核心目标。
- **技术栈**：React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Lucide Icons

## 信息架构（6 大横向 Tab）
1. **数据源管理**（`DataSourcesView`）— 4 项顶部指标 + 连接器 CRUD + 连通性/元数据探测
2. **功能模块与接口**（`ModulesApisView`）— 目标表模型 + 标准写入/查询/Webhook 接口 + cURL 调试
3. **同步规则**（`SyncRulesView`）— Cron 调度 + 写入/冲突策略 + 批次/重试/熔断阈值
4. **数据同步**（`SyncTasksView` + `TableMappingWizard`）— 三模式任务编排 + 启停/立即同步
5. **字段映射**（`FieldMappingView`）— 同名匹配 + 8 类转换器 + 实时沙箱预览
6. **执行记录**（`ExecutionLogsView`）— 吞吐统计 + 五阶段流水线 + 脏数据隔离明细 + 重跑
