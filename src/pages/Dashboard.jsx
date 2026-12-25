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
} from 'lucide-react';
import { useJob } from '../context/JobContext';

export default function Dashboard() {
  const {
    jobName,
    records,
    photos,
    templates,
    recentActivity,
    stats,
    startNewJob,
    setActivePage,
  } = useJob();

  const [newJobTitle, setNewJobTitle] = useState('');

  const matchedCount = records.filter((r) => Boolean(r.photoId)).length;

  const handleStartJob = (e) => {
    e.preventDefault();
    startNewJob(newJobTitle);
    setNewJobTitle('');
  };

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
      helper: `${photos.length} uploaded in session`,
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
      helper: `${stats.pdfsExported} PDF exports this session`,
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

  return (
    <div className="space-y-6">
      {/* Start New Job Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Start a New ID Card Production Job
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Import a student or employee spreadsheet, match photographs, apply a front/back template, and export print-ready PDFs.
            </p>
          </div>
          <form onSubmit={handleStartJob} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newJobTitle}
              onChange={(e) => setNewJobTitle(e.target.value)}
              placeholder="e.g., St. Mary School 2026"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none sm:w-64"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Start Job</span>
            </button>
          </form>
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
                      onClick={() => setActivePage('editor')}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      Edit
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
              No activity recorded in this session yet. Start a new job or open a module to begin.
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
