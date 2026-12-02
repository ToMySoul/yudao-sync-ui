# 数联同步中心 · 开发计划与数据库表结构设计

> 本文档为内部研发与交付计划文档，存放于本地 `docs/DEVELOPMENT_PLAN.md`。
> 最终定稿范围：对齐宿主后台顶部单行横向 Tab 布局，共 **6 大核心模块**（`数据源管理 | 功能模块与接口 | 同步规则 | 数据同步 | 字段映射 | 执行记录`），不包含独立审计日志与独立告警中心模块。

---

## 一、总体架构与技术栈规划

- **前端（嵌入宿主后台的 PC Web 控制台）**：React 19 + TypeScript + Vite + Tailwind CSS v4，采用顶部单行 6 模块横向 Tab 导航
- **后端服务（控制面 API）**：Node.js (Express/NestJS) 或 Java (Spring Boot 3)，提供数据源元数据管理、规则校验、任务编排与执行查询接口
- **同步执行引擎（数据面 Worker）**：独立调度与执行集群（支持分布式锁、流式 Cursor 读取、批量 Upsert、失败退避重试、脏数据隔离与失败 Webhook/接收人通知）
- **调度核心**：Quartz / XXL-JOB / Temporal（解析 Cron、维护水位线 `checkpoint`）
- **元数据库**：PostgreSQL 15+ 或 MySQL 8.0+（存储 6 大核心模块配置与执行记录）
- **密钥安全**：信封加密（KMS / AES-256-GCM）存储数据库密码、API Token、OAuth2 Client Secret 与 HMAC AppSecret

---

## 二、分阶段开发计划（共 5 期 · 预计 7 周）

### 第一期：基础设施与数据源管理（第 1–2 周）
1. 搭建元数据库表结构（`sync_data_source`、`sync_data_source_schema_cache`）及宿主后台统一鉴权对接。
2. 实现关系型数据库连接器适配层（MySQL、PostgreSQL、Oracle、SQL Server、达梦 DM8），支持连接池、SSL 加密、只读会话限制与超时控制。
3. 实现 HTTP / HTTPS API 连接器适配层：
   - 支持 TLS 证书验签开关与自定义公共 Header。
   - 支持无鉴权 / Bearer / API Key / Basic / **OAuth2（Token 获取地址、Client ID、Client Secret、Scope 自动换取刷新 Token）** / **HMAC 签名（AppKey、AppSecret、HMAC-SHA256 / HMAC-MD5）**。
4. 开发「数据源管理」前后端联调：顶部 4 项统计指标（总数据源、可用连接、停用/异常、任务引用中）、数据源 CRUD、数据来源筛选、保存前/列表实时连通性探测（返回耗时 ms）、表结构与接口元数据自动探测与缓存。

### 第二期：功能模块与接口 + 同步规则治理（第 3 周）
1. 落地 `sync_business_module`、`sync_module_target_field`、`sync_module_api_endpoint` 表结构与服务。
2. 开发「功能模块与接口」完整闭环：模块增删改、目标表字段模型维护、标准写入/查询/Webhook 接口注册、限流 QPS 与幂等键配置、在线接口调试与 cURL 导出。
3. 落地 `sync_rule` 表结构与 Cron 解析校验服务（计算未来 N 次触发时间）。
4. 开发「同步规则」前后端联调：Cron/手动/Webhook 调度策略、全量覆盖/增量追加/增量 Upsert/逻辑删除模式、主键冲突策略、批次大小、超时、重试退避与脏数据熔断阈值。

### 第三期：数据同步三种对接方式与字段映射引擎（第 4–5 周）
1. 落地 `sync_task`、`sync_task_table_mapping`、`sync_task_profile`、`sync_task_sql_config`、`sync_task_api_config`、`sync_field_mapping` 表结构。
2. **任务级失败通知**：支持在每个同步任务中配置可选的 `failure_notify_target`（Webhook URL 或接收人邮箱/账号），替代独立告警模块。
3. **方式一：数据表映射（向导模式）**
   - 实现源/目标连接与数据库元数据拉取、一键互换、多表勾选映射矩阵、单表键映射与字段映射覆写。
   - 实现同步配置文件（Profile）保存/加载/删除、同步选项（INSERT/UPDATE/DELETE/事务/错误继续）。
   - 实现数据差异比对引擎与部署 SQL 预览（比较 & 预览 / 比较 & 部署）。
4. **方式二：数据库查询 SQL**
   - 实现只读 SQL 安全校验（禁止 DDL/DML 写入语句）、动态参数（`${last_sync_time}`、`${biz_date}`）预编译绑定、流式 FetchSize 读取与在线试运行预览。
   - 实现 **水位线推进字段（`watermark_column`）**：同步成功后自动取结果集该列最大值更新下一次的 `${last_sync_time}`。
5. **方式三：API 接口集成（HTTP / HTTPS）**
   - 实现 GET/POST/PUT 请求模板、Query 参数、自定义 Header、JSON Body 变量替换、游标/页码/Offset 自动翻页拉取、JSONPath 数据根路径解析与在线调试提取字段。
   - 实现 **业务成功码判定（`success_condition`，如 `$.code == 0`）**：校验 HTTP 200 下的真实业务响应状态，不满足时按失败处理并触发重试与失败通知。
6. **字段映射与清洗转换引擎**
   - 实现字段同名智能匹配、必填覆盖率实时校验与一键补齐。
   - 实现 8 类内置转换器（原样透传、去空格、日期标准化、字典映射、单位换算、敏感脱敏、空值默认、表达式引擎）及实时转换预览沙箱。

### 第四期：分布式执行引擎、脏数据池与执行记录（第 6 周）
1. 落地 `sync_execution_record`、`sync_execution_step`、`sync_execution_dirty_row` 表结构。
2. 实现五阶段同步执行流水线：`建立连接 → 拉取数据 → 字段清洗校验 → 批量幂等写入 → 提交水位线`。
3. 实现脏数据隔离、熔断机制与失败通知触发（任务失败或触发熔断时推送至 `failure_notify_target`）。
4. 开发「执行记录」完整闭环：多维筛选、失败/部分成功一键异常排查、单批次重跑与脏数据样本查看。

### 第五期：压测加固与生产上线（第 7 周）
1. 性能压测：单任务百万级增量表同步吞吐调优、API 限流退避与连接池防泄漏测试。
2. 安全加固：SQL 注入防护、SSRF 防护（HTTP/HTTPS 目标地址白名单策略）、敏感字段日志脱敏。
3. 灰度发布、运维监控接入（Prometheus/Grafana）与客户交付验收。

---

## 三、完整数据库表结构设计（共 15 张核心表 · 对齐 6 大模块）

> 命名规范：所有平台元数据表统一以 `sync_` 为前缀；主键采用 `VARCHAR(64)`（雪花 ID / UUID）或 `BIGINT`；所有时间字段使用 `DATETIME(3)`；软删除采用 `is_deleted TINYINT(1) DEFAULT 0`。

### 1. 数据源管理域

#### 1.1 `sync_data_source`（数据源配置主表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 数据源主键 ID |
| `code` | VARCHAR(64) | UNIQUE, NOT NULL | 数据源唯一编码（如 `DS_ERP_MYSQL_PROD`） |
| `name` | VARCHAR(128) | NOT NULL | 数据源名称 |
| `category` | VARCHAR(16) | NOT NULL | 类别：`database` / `api` |
| `data_origin` | VARCHAR(128) | NOT NULL | 数据来源（所属组织或合作企业名称） |
| `environment` | VARCHAR(16) | NOT NULL | 环境：`生产环境` / `预发环境` / `测试环境` |
| `db_engine` | VARCHAR(32) | NULL | 数据库引擎：`MySQL`/`PostgreSQL`/`Oracle`/`SQLServer`/`Dameng` |
| `host` | VARCHAR(255) | NULL | 数据库主机 IP / 域名 |
| `port` | INT | NULL | 数据库端口 |
| `database_name` | VARCHAR(128) | NULL | 默认数据库名 / SID |
| `schema_name` | VARCHAR(128) | NULL | Schema 名称 |
| `username` | VARCHAR(128) | NULL | 数据库只读同步账号 |
| `password_enc` | TEXT | NULL | AES-256-GCM 加密后的数据库密码 |
| `use_ssl` | TINYINT(1) | DEFAULT 0 | 数据库连接是否开启 SSL |
| `charset` | VARCHAR(32) | NULL | 字符集（如 `utf8mb4` / `UTF8`） |
| `max_pool_size` | INT | DEFAULT 16 | 最大连接池大小 |
| `server_version` | VARCHAR(32) | NULL | 探测到的数据库服务器版本号 |
| `api_protocol` | VARCHAR(8) | NULL | 接口协议：`HTTPS` / `HTTP` |
| `api_base_url` | VARCHAR(512) | NULL | 接口基础地址 Base URL |
| `api_auth_type` | VARCHAR(24) | NULL | 鉴权方式：`none`/`bearer`/`api_key`/`basic`/`oauth2`/`hmac` |
| `api_auth_header_key` | VARCHAR(64) | NULL | 鉴权 Header 键名（Bearer/API Key/Basic 使用） |
| `api_credential_enc` | TEXT | NULL | 加密后的通用令牌 / API Key |
| `oauth_token_url` | VARCHAR(512) | NULL | OAuth2 Token 获取地址 |
| `oauth_client_id` | VARCHAR(128) | NULL | OAuth2 Client ID |
| `oauth_client_secret_enc` | TEXT | NULL | AES-256-GCM 加密后的 OAuth2 Client Secret |
| `oauth_scope` | VARCHAR(255) | NULL | OAuth2 Scope 权限范围 |
| `hmac_app_key` | VARCHAR(128) | NULL | HMAC 签名 AppKey |
| `hmac_app_secret_enc` | TEXT | NULL | AES-256-GCM 加密后的 HMAC AppSecret |
| `hmac_algorithm` | VARCHAR(24) | NULL | HMAC 签名算法：`HMAC-SHA256` / `HMAC-MD5` |
| `api_verify_tls` | TINYINT(1) | DEFAULT 1 | HTTPS 是否校验证书合法性 |
| `api_default_headers_json` | JSON | NULL | 公共请求头列表 `[{"key":"","value":""}]` |
| `timeout_ms` | INT | DEFAULT 15000 | 连接/请求超时时间（毫秒） |
| `status` | VARCHAR(16) | NOT NULL | 最近状态：`online` / `offline` / `error` |
| `last_tested_at` | DATETIME(3) | NULL | 最近连通探测时间 |
| `last_latency_ms` | INT | DEFAULT 0 | 最近探测响应延迟（ms） |
| `description` | VARCHAR(500) | NULL | 备注说明 |
| `created_by` | VARCHAR(64) | NOT NULL | 创建人 |
| `updated_by` | VARCHAR(64) | NOT NULL | 更新人 |
| `created_at` | DATETIME(3) | NOT NULL | 创建时间 |
| `updated_at` | DATETIME(3) | NOT NULL | 更新时间 |
| `is_deleted` | TINYINT(1) | DEFAULT 0 | 逻辑删除标识 |

**索引**：`UNIQUE uk_ds_code (code)`、`INDEX idx_ds_cat_status (category, status)`、`INDEX idx_ds_origin (data_origin)`

#### 1.2 `sync_data_source_schema_cache`（源端表结构与接口元数据缓存表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 主键 ID |
| `source_id` | VARCHAR(64) | NOT NULL | 关联 `sync_data_source.id` |
| `database_name` | VARCHAR(128) | NULL | 所属库名（DB 源有效） |
| `object_type` | VARCHAR(16) | NOT NULL | 对象类型：`table` / `view` / `endpoint` |
| `object_name` | VARCHAR(255) | NOT NULL | 表名或接口路径 |
| `object_comment` | VARCHAR(255) | NULL | 表注释或接口摘要 |
| `row_estimate` | BIGINT | DEFAULT 0 | 估算行数 |
| `columns_json` | JSON | NOT NULL | 列结构或采样 JSONPath 字段定义 |
| `discovered_at` | DATETIME(3) | NOT NULL | 最近探测时间 |

**索引**：`INDEX idx_cache_src_obj (source_id, database_name, object_name)`

---

### 2. 功能模块与接口域

#### 2.1 `sync_business_module`（业务功能模块主表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 模块主键 ID |
| `code` | VARCHAR(64) | UNIQUE, NOT NULL | 模块唯一编码 |
| `name` | VARCHAR(128) | NOT NULL | 模块中文名称 |
| `category` | VARCHAR(64) | NOT NULL | 所属业务域 |
| `owner` | VARCHAR(64) | NOT NULL | 负责团队/负责人 |
| `target_table` | VARCHAR(128) | NOT NULL | 目标落地物理表名 |
| `status` | VARCHAR(16) | DEFAULT 'active' | 状态：`active` / `maintenance` |
| `description` | VARCHAR(500) | NULL | 模块说明 |
| `created_at` | DATETIME(3) | NOT NULL | 创建时间 |
| `updated_at` | DATETIME(3) | NOT NULL | 更新时间 |

#### 2.2 `sync_module_target_field`（功能模块目标表字段模型表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 字段主键 ID |
| `module_id` | VARCHAR(64) | NOT NULL | 关联 `sync_business_module.id` |
| `field_name` | VARCHAR(128) | NOT NULL | 目标表物理字段名 |
| `field_label` | VARCHAR(128) | NOT NULL | 字段中文业务名 |
| `data_type` | VARCHAR(32) | NOT NULL | 类型：`VARCHAR`/`BIGINT`/`INT`/`DECIMAL`/`DATETIME`/`BOOLEAN`/`JSON` |
| `is_required` | TINYINT(1) | DEFAULT 0 | 是否非空约束 (NOT NULL) |
| `is_primary_key` | TINYINT(1) | DEFAULT 0 | 是否业务主键 |
| `sort_order` | INT | DEFAULT 0 | 排序号 |
| `description` | VARCHAR(255) | NULL | 字段说明 |

**索引**：`UNIQUE uk_mod_field (module_id, field_name)`

#### 2.3 `sync_module_api_endpoint`（功能模块标准接口与 Webhook 表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 接口主键 ID |
| `module_id` | VARCHAR(64) | NOT NULL | 关联 `sync_business_module.id` |
| `name` | VARCHAR(128) | NOT NULL | 接口名称 |
| `protocol` | VARCHAR(8) | NOT NULL | 协议：`HTTPS` / `HTTP` |
| `http_method` | VARCHAR(10) | NOT NULL | 方法：`GET` / `POST` / `PUT` / `DELETE` |
| `path` | VARCHAR(255) | NOT NULL | 接口路径 |
| `direction` | VARCHAR(32) | NOT NULL | 方向：`数据写入接口` / `数据查询接口` / `事件回调 Webhook` |
| `auth_mode` | VARCHAR(32) | NOT NULL | 鉴权：`OAuth2 Bearer` / `API Key + HMAC` / `内网免鉴权` |
| `rate_limit_qps` | INT | DEFAULT 100 | 限流阈值（QPS） |
| `idempotent_key` | VARCHAR(64) | NULL | 幂等去重键 |
| `status` | VARCHAR(16) | DEFAULT 'active' | 状态：`active` / `deprecated` |
| `description` | VARCHAR(500) | NULL | 接口说明 |

**索引**：`INDEX idx_ep_module (module_id, status)`

---

### 3. 同步规则治理域

#### 3.1 `sync_rule`（同步调度与容错规则表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 规则主键 ID |
| `code` | VARCHAR(64) | UNIQUE, NOT NULL | 规则唯一编码 |
| `name` | VARCHAR(128) | NOT NULL | 规则名称 |
| `schedule_type` | VARCHAR(16) | NOT NULL | 调度类型：`cron` / `interval` / `manual` / `webhook` |
| `cron_expression` | VARCHAR(64) | NULL | Cron 表达式 |
| `schedule_summary` | VARCHAR(128) | NULL | 可读调度描述 |
| `sync_mode` | VARCHAR(32) | NOT NULL | 写入模式：`full_overwrite`/`incremental_append`/`incremental_upsert`/`soft_delete` |
| `conflict_policy` | VARCHAR(16) | NOT NULL | 冲突策略：`overwrite` / `skip` / `abort` |
| `batch_size` | INT | DEFAULT 1000 | 单批写入行数 |
| `timeout_sec` | INT | DEFAULT 300 | 单次执行超时（秒） |
| `retry_count` | INT | DEFAULT 3 | 失败自动重试次数 |
| `retry_interval_sec` | INT | DEFAULT 30 | 重试退避间隔（秒） |
| `dirty_threshold_count` | INT | DEFAULT 50 | 脏数据熔断阈值（条） |
| `alert_channels_json` | JSON | NULL | 规则默认通知渠道数组 |
| `enabled` | TINYINT(1) | DEFAULT 1 | 是否启用 |
| `description` | VARCHAR(500) | NULL | 规则说明 |
| `updated_at` | DATETIME(3) | NOT NULL | 更新时间 |

---

### 4. 数据同步任务与三种对接方式域

#### 4.1 `sync_task`（数据同步任务主表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 任务主键 ID |
| `code` | VARCHAR(64) | UNIQUE, NOT NULL | 任务编码 |
| `name` | VARCHAR(128) | NOT NULL | 任务名称 |
| `integration_mode` | VARCHAR(24) | NOT NULL | 对接方式：`table_mapping` / `sql_query` / `api_http` |
| `source_id` | VARCHAR(64) | NOT NULL | 关联源 `sync_data_source.id` |
| `target_module_id` | VARCHAR(64) | NOT NULL | 关联目标 `sync_business_module.id` |
| `rule_id` | VARCHAR(64) | NOT NULL | 关联 `sync_rule.id` |
| `enabled` | TINYINT(1) | DEFAULT 1 | 调度开关 |
| `failure_notify_target` | VARCHAR(512) | NULL | 可选，失败通知地址（Webhook URL 或接收人邮箱/账号） |
| `owner` | VARCHAR(64) | NOT NULL | 任务负责人 |
| `last_run_at` | DATETIME(3) | NULL | 最近执行时间 |
| `last_status` | VARCHAR(16) | DEFAULT 'never' | 最近状态：`success`/`partial`/`failed`/`running`/`never` |
| `last_duration_ms` | INT | DEFAULT 0 | 最近耗时（ms） |
| `last_row_count` | BIGINT | DEFAULT 0 | 最近同步有效行数 |
| `total_synced_rows` | BIGINT | DEFAULT 0 | 累计同步总行数 |
| `current_checkpoint` | VARCHAR(255) | NULL | 当前增量水位线（时间戳 / ID / 游标） |
| `description` | VARCHAR(500) | NULL | 任务备注 |
| `created_at` | DATETIME(3) | NOT NULL | 创建时间 |
| `updated_at` | DATETIME(3) | NOT NULL | 更新时间 |

**索引**：`INDEX idx_task_mode_enabled (integration_mode, enabled)`、`INDEX idx_task_source (source_id)`、`INDEX idx_task_module (target_module_id)`

#### 4.2 `sync_task_table_mapping`（方式一：多表映射配置明细表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 明细主键 ID |
| `task_id` | VARCHAR(64) | NOT NULL | 关联 `sync_task.id` |
| `source_database` | VARCHAR(128) | NOT NULL | 源数据库名 |
| `target_source_id` | VARCHAR(64) | NULL | 目标数据库连接 ID（跨库直连时有效） |
| `target_database` | VARCHAR(128) | NOT NULL | 目标数据库名 |
| `source_table` | VARCHAR(128) | NOT NULL | 源表名 |
| `target_table` | VARCHAR(128) | NOT NULL | 目标表名 |
| `selected` | TINYINT(1) | DEFAULT 1 | 是否参与本次同步 |
| `key_mapping_mode` | VARCHAR(16) | DEFAULT 'default' | 键映射模式：`default` / `custom` |
| `key_columns_json` | JSON | NOT NULL | 对比键列名数组 `["cust_code"]` |
| `field_mapping_mode` | VARCHAR(16) | DEFAULT 'default' | 字段映射模式：`default` / `custom` |
| `custom_field_pairs_json` | JSON | NULL | 单表自定义列对 `[{"source":"","target":"","enabled":true}]` |
| `incremental_column` | VARCHAR(64) | NULL | 增量水位线列 |
| `where_filter` | VARCHAR(512) | NULL | 附加过滤条件 |
| `deploy_mode` | VARCHAR(16) | DEFAULT 'preview' | 默认模式：`preview`（比较&预览） / `deploy`（比较&部署） |
| `options_json` | JSON | NOT NULL | 同步选项 `{insertRecords,updateRecords,deleteRecords,useTransaction,continueOnError}` |

**索引**：`INDEX idx_tbl_map_task (task_id, selected)`

#### 4.3 `sync_task_profile`（表映射配置文件持久化表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 配置文件 ID |
| `profile_name` | VARCHAR(128) | NOT NULL | 配置文件名称 |
| `source_id` | VARCHAR(64) | NOT NULL | 源连接 ID |
| `source_database` | VARCHAR(128) | NOT NULL | 源数据库 |
| `target_source_id` | VARCHAR(64) | NOT NULL | 目标连接 ID |
| `target_database` | VARCHAR(128) | NOT NULL | 目标数据库 |
| `config_snapshot_json` | JSON | NOT NULL | 完整表映射、键映射、字段映射与同步选项 JSON 快照 |
| `created_by` | VARCHAR(64) | NOT NULL | 保存人 |
| `created_at` | DATETIME(3) | NOT NULL | 保存时间 |

#### 4.4 `sync_task_sql_config`（方式二：数据库查询 SQL 配置表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 主键 ID |
| `task_id` | VARCHAR(64) | UNIQUE, NOT NULL | 关联 `sync_task.id` |
| `sql_statement` | TEXT | NOT NULL | 只读 SELECT 查询语句 |
| `params_json` | JSON | NULL | 动态绑定参数 `[{"key":"","value":"","description":""}]` |
| `watermark_column` | VARCHAR(128) | NULL | 水位线推进字段（同步成功后取结果集该列最大值更新 `${last_sync_time}`） |
| `fetch_size` | INT | DEFAULT 1000 | 流式游标 FetchSize |
| `output_columns_json` | JSON | NULL | 试运行解析出的结果集列定义 |

#### 4.5 `sync_task_api_config`（方式三：HTTP / HTTPS API 接口配置表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 主键 ID |
| `task_id` | VARCHAR(64) | UNIQUE, NOT NULL | 关联 `sync_task.id` |
| `protocol` | VARCHAR(8) | NOT NULL | 协议：`HTTPS` / `HTTP` |
| `http_method` | VARCHAR(10) | NOT NULL | 方法：`GET` / `POST` / `PUT` |
| `endpoint_path` | VARCHAR(512) | NOT NULL | 接口相对路径 |
| `query_params_json` | JSON | NULL | Query 参数键值对 |
| `headers_json` | JSON | NULL | 任务级自定义 Header |
| `request_body_template` | TEXT | NULL | POST/PUT JSON 请求体模板 |
| `pagination_type` | VARCHAR(24) | DEFAULT 'none' | 分页策略：`none`/`page_size`/`offset_limit`/`cursor` |
| `page_param_name` | VARCHAR(64) | NULL | 页码/游标参数名 |
| `size_param_name` | VARCHAR(64) | NULL | 每页条数参数名 |
| `page_size` | INT | DEFAULT 200 | 每页大小 |
| `data_json_path` | VARCHAR(255) | NOT NULL | 数据列表根 JSONPath（如 `$.data.items`） |
| `success_condition` | VARCHAR(255) | NULL | 业务成功码判定表达式（如 `$.code == 0`，用于校验 HTTP 200 下的真实业务状态） |
| `extracted_fields_json` | JSON | NULL | 调试解析出的字段路径及采样值 |

---

### 5. 字段映射域

#### 5.1 `sync_field_mapping`（字段级映射与转换规则表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 映射行主键 ID |
| `task_id` | VARCHAR(64) | NOT NULL | 关联 `sync_task.id` |
| `source_field` | VARCHAR(255) | NOT NULL | 源列名 / SQL 输出列 / JSONPath |
| `source_type` | VARCHAR(64) | NULL | 源数据类型 |
| `target_field` | VARCHAR(128) | NOT NULL | 目标表字段名 |
| `target_type` | VARCHAR(64) | NULL | 目标数据类型 |
| `transform_type` | VARCHAR(32) | DEFAULT 'direct' | 转换器类型：`direct`/`trim`/`date_format`/`dict_map`/`unit_scale`/`mask_sensitive`/`default_fallback`/`expression` |
| `transform_rule_text` | VARCHAR(512) | NULL | 转换表达式或映射字典参数 |
| `is_primary_key` | TINYINT(1) | DEFAULT 0 | 是否作为同步合并主键 |
| `nullable` | TINYINT(1) | DEFAULT 1 | 是否允许为空 |
| `default_value` | VARCHAR(255) | NULL | 空值兜底默认值 |
| `sort_order` | INT | DEFAULT 0 | 映射顺序 |

**索引**：`INDEX idx_fm_task (task_id, sort_order)`

---

### 6. 执行记录域

#### 6.1 `sync_execution_record`（同步执行批次主表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR(64) | PK | 执行批次号（如 `exec-20261201-094505`） |
| `task_id` | VARCHAR(64) | NOT NULL | 关联 `sync_task.id` |
| `task_name` | VARCHAR(128) | NOT NULL | 执行时任务名称快照 |
| `integration_mode` | VARCHAR(24) | NOT NULL | 对接方式快照 |
| `source_name` | VARCHAR(128) | NOT NULL | 源名称快照 |
| `target_module_name` | VARCHAR(128) | NOT NULL | 目标模块快照 |
| `trigger_type` | VARCHAR(24) | NOT NULL | 触发来源：`定时调度`/`手动触发`/`接口回调`/`失败重试` |
| `status` | VARCHAR(16) | NOT NULL | 结果：`running`/`success`/`partial`/`failed` |
| `start_time` | DATETIME(3) | NOT NULL | 开始时间 |
| `end_time` | DATETIME(3) | NULL | 结束时间 |
| `duration_ms` | INT | DEFAULT 0 | 总耗时（ms） |
| `read_count` | BIGINT | DEFAULT 0 | 源端读取行数 |
| `insert_count` | BIGINT | DEFAULT 0 | 目标新增行数 |
| `update_count` | BIGINT | DEFAULT 0 | 目标更新行数 |
| `dirty_count` | BIGINT | DEFAULT 0 | 脏数据拦截行数 |
| `checkpoint_after` | VARCHAR(255) | NULL | 本次推进后的水位线 |
| `raw_logs_text` | MEDIUMTEXT | NULL | 运行时结构化日志 |

**索引**：`INDEX idx_exec_task_time (task_id, start_time DESC)`、`INDEX idx_exec_status_time (status, start_time DESC)`

#### 6.2 `sync_execution_step`（流水线阶段耗时明细表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | BIGINT | PK, AUTO_INCREMENT | 主键 ID |
| `execution_id` | VARCHAR(64) | NOT NULL | 关联 `sync_execution_record.id` |
| `step_order` | INT | NOT NULL | 阶段序号（1~5） |
| `step_name` | VARCHAR(64) | NOT NULL | 阶段名称 |
| `status` | VARCHAR(16) | NOT NULL | 阶段结果：`success` / `warning` / `failed` |
| `duration_ms` | INT | DEFAULT 0 | 阶段耗时（ms） |
| `detail` | VARCHAR(512) | NULL | 阶段执行明细 |

**索引**：`INDEX idx_step_exec (execution_id, step_order)`

#### 6.3 `sync_execution_dirty_row`（脏数据拦截明细表）
| 字段名 | 类型 | 约束 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | BIGINT | PK, AUTO_INCREMENT | 主键 ID |
| `execution_id` | VARCHAR(64) | NOT NULL | 关联 `sync_execution_record.id` |
| `task_id` | VARCHAR(64) | NOT NULL | 关联 `sync_task.id` |
| `row_index` | INT | NOT NULL | 源批次行号 |
| `primary_key_value` | VARCHAR(128) | NULL | 业务主键值 |
| `field_name` | VARCHAR(128) | NOT NULL | 校验失败字段名 |
| `reason` | VARCHAR(255) | NOT NULL | 拦截原因 |
| `raw_payload_json` | JSON | NOT NULL | 原始源报文快照 |
| `replayed` | TINYINT(1) | DEFAULT 0 | 是否已人工修复重放 |
| `created_at` | DATETIME(3) | NOT NULL | 归档时间 |

**索引**：`INDEX idx_dirty_exec (execution_id)`、`INDEX idx_dirty_task_replay (task_id, replayed)`

---

## 四、表关系总览（ER 核心链路）

```text
sync_data_source (1) ──< (N) sync_data_source_schema_cache
sync_data_source (1) ──< (N) sync_task (N) >── (1) sync_business_module
                                │                       ├──< sync_module_target_field
                                │                       └──< sync_module_api_endpoint
                                ├── (N) >── (1) sync_rule
                                ├── (1) ──< (N) sync_task_table_mapping  [方式一：表映射]
                                ├── (1) ─── (1) sync_task_sql_config     [方式二：SQL查询]
                                ├── (1) ─── (1) sync_task_api_config     [方式三：HTTP/HTTPS API]
                                ├── (1) ──< (N) sync_field_mapping
                                └── (1) ──< (N) sync_execution_record
                                                     ├──< sync_execution_step
                                                     └──< sync_execution_dirty_row
```
