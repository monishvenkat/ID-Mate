import { Menu, Plus } from 'lucide-react';
import { NAV_ITEMS } from '../../navigation';
import { useJob } from '../../context/JobContext';

export default function Header({ onOpenMenu }) {
  const { activePage, jobName, records, photos, startNewJob } = useJob();
  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0];

  const matchedCount = records.filter((r) => Boolean(r.photoId)).length;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-slate-900 sm:text-lg">
            {currentNav.label}
          </h1>
          <p className="hidden text-xs text-slate-500 sm:block">
            {currentNav.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {jobName ? (
          <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 md:flex">
            <span className="font-medium text-slate-900">{jobName}</span>
            <span className="text-slate-300">|</span>
            <span>{records.length} records</span>
            <span className="text-slate-300">|</span>
            <span>{matchedCount}/{photos.length} photos</span>
          </div>
        ) : (
          <span className="hidden text-xs text-slate-400 md:inline">
            No active job
          </span>
        )}

        <button
          type="button"
          onClick={() => startNewJob()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>New Job</span>
        </button>
      </div>
    </header>
  );
}
