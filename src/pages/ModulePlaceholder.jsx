import { ArrowLeft } from 'lucide-react';
import { NAV_ITEMS } from '../navigation';
import { useJob } from '../context/JobContext';

export default function ModulePlaceholder({ pageId }) {
  const { setActivePage } = useJob();
  const item = NAV_ITEMS.find((nav) => nav.id === pageId);

  if (!item) return null;

  const Icon = item.icon;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-semibold text-slate-900">{item.label}</h2>
            {item.milestone && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Scheduled: {item.milestone}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">{item.description}</p>
          <p className="mt-4 text-xs text-slate-500">
            This module is part of the application shell and will be implemented in {item.milestone || 'an upcoming milestone'}.
          </p>
          <button
            type="button"
            onClick={() => setActivePage('dashboard')}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  );
}
