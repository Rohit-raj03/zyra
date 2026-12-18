import React from 'react';

export const PageHeader = ({ title, subtitle, action }) => {
  return (
    <div className="flex items-center justify-between gap-3 sm:gap-4 mb-6 min-w-0">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
