# DESIGN.md — 数联同步中心设计规范

## 1. 字体与排版
- **Display**：`Plus Jakarta Sans` + 中文字体回退
- **UI 正文**：`DM Sans` + 中文字体回退（开启 `cv02/cv03/cv04/cv11`）
- **等宽数据**：`JetBrains Mono`（表名、编码、Cron、SQL、JSONPath、批次号）
- **数字对齐**：全局启用 `.tabular-nums`

## 2. 语义色彩与环境标识
- **基础画布**：`#f8fafc`（`bg-slate-50`），卡片 `#ffffff` + `border-slate-200/90`
- **主操作色**：`#2563eb`（`blue-600`）
- **对接方式徽章**：数据表映射（蓝）、SQL 查询（琥珀）、API 接口（翠绿）
- **部署环境圆点**：生产环境（`rose-500`）、预发环境（`amber-500`）、测试环境（`slate-400`）

## 3. 共享基础组件（`src/components/ui/`）
- `SlideOverDrawer`：统一抽屉（吸底操作栏、`Escape` / 点击遮罩关闭、`role="dialog"`）
- `ConfirmDeleteButton`：统一行内二次确认删除
- `ModeBadge`：统一三种对接方式图标与徽章
- `StatStrip`：统一响应式 4 列顶部指标条
