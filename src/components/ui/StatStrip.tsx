import React from 'react';

export interface StatStripItem {
  label: string;
  value: React.ReactNode;
  subtext?: string;
  valueClassName?: string;
}

interface StatStripProps {
  items: StatStripItem[];
}

export const StatStrip: React.FC<StatStripProps> = ({ items }) => {
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200/80 overflow-hidden">
      {items.map((item) => (
        <div key={item.label} className="px-5 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 whitespace-nowrap">{item.label}</div>
            {item.subtext && (
              <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                {item.subtext}
              </div>
            )}
          </div>
          <span
            className={`text-lg font-semibold font-mono tabular-nums shrink-0 ${
              item.valueClassName ?? 'text-slate-900'
            }`}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
};
