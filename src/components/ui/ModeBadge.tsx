import React from 'react';
import { Code2, Globe, TableProperties } from 'lucide-react';
import { ApiProtocol, IntegrationMode } from '../../types/sync';

export const INTEGRATION_MODE_META: Record<
  IntegrationMode,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    iconClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  table_mapping: {
    label: '数据表映射',
    shortLabel: '数据表映射',
    badgeClass: 'bg-blue-50 text-blue-700',
    iconClass: 'text-blue-600',
    icon: TableProperties,
  },
  sql_query: {
    label: '数据库查询 SQL',
    shortLabel: 'SQL 查询',
    badgeClass: 'bg-amber-50 text-amber-700',
    iconClass: 'text-amber-600',
    icon: Code2,
  },
  api_http: {
    label: 'API 接口集成 (HTTPS / HTTP)',
    shortLabel: 'API 接口',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    iconClass: 'text-emerald-600',
    icon: Globe,
  },
};

interface ModeBadgeProps {
  mode: IntegrationMode;
  protocol?: ApiProtocol;
}

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode, protocol }) => {
  const meta = INTEGRATION_MODE_META[mode];
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${meta.badgeClass}`}
    >
      <Icon className={`w-3 h-3 shrink-0 ${meta.iconClass}`} />
      <span>
        {meta.shortLabel}
        {mode === 'api_http' && protocol ? ` · ${protocol}` : ''}
      </span>
    </span>
  );
};
