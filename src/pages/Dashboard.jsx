import { useState } from 'react';
import {
  PlusCircle,
  FileSpreadsheet,
  Images,
  Layers,
  Printer,
  Clock,
  ArrowRight,
  CheckCircle2,
  Play,
  Trash2,
  FolderOpen,
  AlertCircle,
} from 'lucide-react';
import { useJob } from '../context/JobContext';
import { NAV_ITEMS } from '../navigation';

function getStageLabel(pageId) {
  const found = NAV_ITEMS.find((n) => n.id === pageId);
  return found ? found.label : 'Data Import';
}

function formatDateTime(iso) {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function Dashboard() {
  const {
    jobId,
    jobName,
    records,
    photos,
    templates,
    savedJobs,
    recentActivity,
    stats,
    saveError,
    openNewJobModal,
    resumeJob,
    removeJob,
    setActivePage,
  } = useJob();

  const [deleteConfirmJobId, setDeleteConfirmJobId] = useState(null);

  const matchedCount = records.filter((r) => Boolean(r.photoId)).length;

  const inProgressJobs = savedJobs.filter((j) => j.status !== 'completed');
  const completedJobs = savedJobs.filter((j) => j.status === 'completed');

  const statCards = [
    {
      label: 'Imported Records',
      value: records.length,
      helper: jobName ? `Active: ${jobName}` : 'No active job',
      icon: FileSpreadsheet,
    },
    {
      label: 'Matched Photos',
      value: matchedCount,
      helper: `${photos.length} uploaded in active job`,
      icon: Images,
    },
    {
      label: 'Saved Templates',
      value: templates.length,
      helper: 'Stored locally in IndexedDB',
      icon: Layers,
    },
    {
      label: 'Cards Generated',
      value: stats.cardsGenerated,
      helper: `${stats.pdfsExported} PDF exports`,
      icon: Printer,
    },
  ];

  const workflowSteps = [
    { id: 'import', step: '1', title: 'Import Student / Employee Data', detail: 'Upload XLSX or CSV and map columns' },
    { id: 'photos', step: '2', title: 'Match Photographs', detail: 'Auto-match filenames, Excel map, or assign manually' },
    { id: 'templates', step: '3', title: 'Choose or Design Template', detail: 'Import PNG/JPG/PDF or build front & back layout' },
    { id: 'preview', step: '4', title: 'Preview & Verify Cards', detail: 'Check real data and photos on both sides' },
    { id: 'generate', step: '5', title: 'Export Print-Ready PDFs', detail: 'Generate single cards or multi-card print sheets' },
  ];

  const renderJobRow = (job) => {
    const totalRecs = (job.records || []).length;
    const matchedRecs = (job.records || []).filter((r) => Boolean(r.photoId)).length;
    const isActive = job.id === jobId;

    return (
      <div
        key={job.id}
        className={`rounded-lg border p-4 transition-colors ${
          isActive ? 'border-blue-300 bg-blue-50/40' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-900">
                {job.jobName}
              </p>
              {isActive && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                  Active
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {getStageLabel(job.activePage)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{totalRecs} records</span>
              <span>•</span>
              <span>
                Photos: {matchedRecs}/{totalRecs} matched
              </span>
              <span>•</span>
              <span>Updated {formatDateTime(job.updatedAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => resumeJob(job.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Resume</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteConfirmJobId(job.id)}
              title="Delete Job"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {deleteConfirmJobId === job.id && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            <span className="font-medium">
              Permanently delete &ldquo;{job.jobName}&rdquo; and its saved photos?
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await removeJob(job.id);
                  setDeleteConfirmJobId(null);
                }}
                className="rounded bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmJobId(null)}
                className="rounded border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {saveError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Start New Job Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Start a New ID Card Production Job
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create a named job to import records, match photographs, apply a template, and export print-ready PDFs. Progress is saved automatically in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewJobModal}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <PlusCircle className="h-4 w-4" />
            <span>New Job</span>
          </button>
        </div>
      </section>

      {/* Generation Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">{card.label}</span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
              <p className="mt-1 text-xs text-slate-500">{card.helper}</p>
            </div>
          );
        })}
      </section>

      {/* In Progress Jobs */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">
              In Progress Jobs ({inProgressJobs.length})
            </h3>
          </div>
        </div>

        {inProgressJobs.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-700">No saved jobs in progress</p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;New Job&rdquo; above to create your first ID card batch.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">{inProgressJobs.map(renderJobRow)}</div>
        )}

        {completedJobs.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h4 className="mb-3 text-sm font-semibold text-slate-800">
              Completed Jobs ({completedJobs.length})
            </h4>
            <div className="space-y-3">{completedJobs.map(renderJobRow)}</div>
          </div>
        )}
      </section>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Saved Templates + Workflow */}
        <div className="space-y-6 lg:col-span-2">
          {/* Saved Templates */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Saved Templates</h3>
              <button
                type="button"
                onClick={() => setActivePage('templates')}
                className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                <span>Open Library</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {templates.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <p className="text-sm font-medium text-slate-700">No saved templates yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Import a PNG, JPG, or PDF background or create a blank template in the Template Library.
                </p>
                <button
                  type="button"
                  onClick={() => setActivePage('templates')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Go to Template Library
                </button>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {templates.slice(0, 4).map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{tpl.name}</p>
                      <p className="text-xs text-slate-500">
                        {tpl.widthMm} × {tpl.heightMm} mm
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePage('templates')}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Production Workflow Steps */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Production Workflow</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {workflowSteps.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className="flex w-full items-center justify-between py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                      {item.step}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.detail}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Recent Activity */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Recent Activity</h3>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>

          {recentActivity.length === 0 ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-xs text-slate-500">
              No activity recorded in this session yet. Create or resume a job to begin.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800">{entry.message}</p>
                    <p className="text-xs text-slate-400">{entry.timestamp}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
