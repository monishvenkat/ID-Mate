import { useState, useMemo } from 'react';
import {
  Plus,
  Upload,
  Eye,
  Pencil,
  Trash2,
  Layers,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  X,
  Lock,
  Unlock,
} from 'lucide-react';
import FileDropzone from '../components/common/FileDropzone';
import { useJob } from '../context/JobContext';
import { saveTemplate, deleteTemplate } from '../db/templateDb';
import {
  processBackgroundFile,
  validateBackgroundForCard,
  toMm,
  fromMm,
} from '../utils/pdfBackground';

function CardThumbnail({ side, widthMm, heightMm, label }) {
  const ratio = widthMm > 0 && heightMm > 0 ? widthMm / heightMm : 1.586;
  return (
    <div
      className="relative flex w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
      style={{ aspectRatio: `${ratio}` }}
    >
      {side?.background?.dataUrl ? (
        <img
          src={side.background.dataUrl}
          alt={label}
          className="h-full w-full object-contain"
        />
      ) : (
        <div className="px-3 text-center text-xs text-slate-400">
          <p className="font-medium text-slate-500">{label}</p>
          <p className="mt-0.5 text-[11px]">Blank Canvas</p>
        </div>
      )}
    </div>
  );
}

export default function TemplateLibrary() {
  const {
    templates,
    refreshTemplates,
    selectedTemplateId,
    setSelectedTemplateId,
    settings,
    addActivity,
  } = useJob();

  const [dbError, setDbError] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'blank' | 'import' | 'edit' | 'preview'
  const [activeTemplate, setActiveTemplate] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // Shared form state for Blank / Import / Edit
  const [formName, setFormName] = useState('');
  const [formUnit, setFormUnit] = useState('mm');
  const [formWidth, setFormWidth] = useState('85.6');
  const [formHeight, setFormHeight] = useState('53.98');
  const [formIsTwoSided, setFormIsTwoSided] = useState(true);
  const [formFrontBg, setFormFrontBg] = useState(null);
  const [formBackBg, setFormBackBg] = useState(null);
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const [bgAspectRatio, setBgAspectRatio] = useState(null);
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false);
  const [formError, setFormError] = useState('');
  const [isProcessingBg, setIsProcessingBg] = useState(false);

  const liveWidthMm = toMm(formWidth, formUnit);
  const liveHeightMm = toMm(formHeight, formUnit);

  const frontValidation = useMemo(
    () => validateBackgroundForCard(formFrontBg, liveWidthMm, liveHeightMm),
    [formFrontBg, liveWidthMm, liveHeightMm]
  );

  const backValidation = useMemo(
    () =>
      formIsTwoSided
        ? validateBackgroundForCard(formBackBg, liveWidthMm, liveHeightMm)
        : null,
    [formBackBg, formIsTwoSided, liveWidthMm, liveHeightMm]
  );

  const hasBgWarnings =
    frontValidation?.status === 'warning' || backValidation?.status === 'warning';

  const openBlankModal = () => {
    setFormError('');
    setFormName('');
    setFormUnit('mm');
    setFormWidth(String(settings.cardWidthMm || 85.6));
    setFormHeight(String(settings.cardHeightMm || 53.98));
    setFormIsTwoSided(true);
    setFormFrontBg(null);
    setFormBackBg(null);
    setLockAspectRatio(false);
    setBgAspectRatio(null);
    setActiveTemplate(null);
    setModalMode('blank');
  };

  const openImportModal = () => {
    setFormError('');
    setFormName('');
    setFormUnit('mm');
    setFormWidth(String(settings.cardWidthMm || 85.6));
    setFormHeight(String(settings.cardHeightMm || 53.98));
    setFormIsTwoSided(false);
    setFormFrontBg(null);
    setFormBackBg(null);
    setLockAspectRatio(true);
    setBgAspectRatio(null);
    setAcknowledgeWarnings(false);
    setActiveTemplate(null);
    setModalMode('import');
  };

  const openEditModal = (tpl) => {
    setFormError('');
    setActiveTemplate(tpl);
    setFormName(tpl.name);
    setFormUnit(tpl.unit || 'mm');
    setFormWidth(String(fromMm(tpl.widthMm, tpl.unit || 'mm')));
    setFormHeight(String(fromMm(tpl.heightMm, tpl.unit || 'mm')));
    setFormIsTwoSided(Boolean(tpl.isTwoSided));
    setFormFrontBg(tpl.front?.background || null);
    setFormBackBg(tpl.back?.background || null);
    const ratio = tpl.front?.background?.aspectRatio || null;
    setBgAspectRatio(ratio);
    setLockAspectRatio(Boolean(ratio));
    setAcknowledgeWarnings(false);
    setModalMode('edit');
  };

  const openPreviewModal = (tpl) => {
    setActiveTemplate(tpl);
    setModalMode('preview');
  };

  const handleOrientationChange = (nextOrientation) => {
    const w = parseFloat(formWidth);
    const h = parseFloat(formHeight);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return;
    const isCurrentlyLandscape = w >= h;
    if (
      (nextOrientation === 'landscape' && !isCurrentlyLandscape) ||
      (nextOrientation === 'portrait' && isCurrentlyLandscape)
    ) {
      setFormWidth(String(h));
      setFormHeight(String(w));
    }
  };

  const handleUnitChange = (nextUnit) => {
    if (nextUnit === formUnit) return;
    const wMm = toMm(formWidth, formUnit);
    const hMm = toMm(formHeight, formUnit);
    setFormUnit(nextUnit);
    if (wMm > 0) setFormWidth(String(fromMm(wMm, nextUnit)));
    if (hMm > 0) setFormHeight(String(fromMm(hMm, nextUnit)));
  };

  const handleWidthChange = (val) => {
    setFormWidth(val);
    if (lockAspectRatio && bgAspectRatio && Number(val) > 0) {
      const nextH = Number(val) / bgAspectRatio;
      setFormHeight(String(+nextH.toFixed(formUnit === 'in' ? 3 : 2)));
    }
  };

  const handleHeightChange = (val) => {
    setFormHeight(val);
    if (lockAspectRatio && bgAspectRatio && Number(val) > 0) {
      const nextW = Number(val) * bgAspectRatio;
      setFormWidth(String(+nextW.toFixed(formUnit === 'in' ? 3 : 2)));
    }
  };

  const handleUploadBg = async (file, side) => {
    setFormError('');
    setAcknowledgeWarnings(false);
    setIsProcessingBg(true);
    try {
      const asset = await processBackgroundFile(file);
      if (side === 'front') {
        setFormFrontBg(asset);
        setBgAspectRatio(asset.aspectRatio);
        if (!formName.trim()) {
          setFormName(asset.fileName.replace(/\.[^.]+$/, ''));
        }
      } else {
        setFormBackBg(asset);
      }
    } catch (err) {
      setFormError(err.message || 'Failed to import background file.');
    } finally {
      setIsProcessingBg(false);
    }
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('Please enter a template name.');
      return;
    }

    if (modalMode === 'import' && !formFrontBg) {
      setFormError('Please upload a PNG, JPG, or single-page PDF for the front design.');
      return;
    }

    const widthMm = toMm(formWidth, formUnit);
    const heightMm = toMm(formHeight, formUnit);
    if (widthMm <= 0 || heightMm <= 0) {
      setFormError('Width and height must be positive numbers.');
      return;
    }

    if (hasBgWarnings && !acknowledgeWarnings) {
      setFormError('Please acknowledge the background dimension/resolution warning before saving.');
      return;
    }

    try {
      const saved = await saveTemplate({
        id: activeTemplate?.id,
        createdAt: activeTemplate?.createdAt,
        name: trimmedName,
        unit: formUnit,
        widthMm,
        heightMm,
        isTwoSided: formIsTwoSided,
        front: {
          background: formFrontBg,
          elements: activeTemplate?.front?.elements || [],
        },
        back: {
          background: formIsTwoSided ? formBackBg : null,
          elements: formIsTwoSided ? activeTemplate?.back?.elements || [] : [],
        },
      });

      await refreshTemplates();
      setSelectedTemplateId(saved.id);
      addActivity(
        activeTemplate
          ? `Updated template "${saved.name}"`
          : `Saved new template "${saved.name}"`,
        'success'
      );
      setModalMode(null);
    } catch (err) {
      setFormError(err.message || 'Failed to save template to IndexedDB.');
    }
  };

  const handleDelete = async (tpl) => {
    setDbError('');
    try {
      await deleteTemplate(tpl.id);
      if (selectedTemplateId === tpl.id) {
        setSelectedTemplateId(null);
      }
      setDeleteConfirmId(null);
      await refreshTemplates();
      addActivity(`Deleted template "${tpl.name}"`);
    } catch (err) {
      setDbError(err.message || 'Failed to delete template.');
    }
  };

  const currentOrientation =
    parseFloat(formWidth) >= parseFloat(formHeight) ? 'landscape' : 'portrait';

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Template Library
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Create blank templates or import PNG, JPG, or single-page PDF designs. Templates are saved locally in IndexedDB.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>Import Template</span>
          </button>
          <button
            type="button"
            onClick={openBlankModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Blank Template</span>
          </button>
        </div>
      </section>

      {dbError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{dbError}</span>
        </div>
      )}

      {/* Saved Templates Grid */}
      {templates.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Layers className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No Saved Templates Yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Import an existing PNG, JPG, or single-page PDF background, or create a blank ID card template.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => {
            const isSelected = selectedTemplateId === tpl.id;
            const wDisplay = fromMm(tpl.widthMm, tpl.unit);
            const hDisplay = fromMm(tpl.heightMm, tpl.unit);

            return (
              <article
                key={tpl.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-xs transition-shadow ${
                  isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200'
                }`}
              >
                <div>
                  <CardThumbnail
                    side={tpl.front}
                    widthMm={tpl.widthMm}
                    heightMm={tpl.heightMm}
                    label="Front Side"
                  />

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900">
                        {tpl.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {wDisplay} × {hDisplay} {tpl.unit} ({tpl.orientation})
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        tpl.isTwoSided
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tpl.isTwoSided ? 'Front & Back' : 'One-Sided'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isSelected ? 'Selected' : 'Use Template'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openPreviewModal(tpl)}
                        title="Preview"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(tpl)}
                        title="Edit Metadata"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(tpl.id)}
                        title="Delete Template"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {deleteConfirmId === tpl.id && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-900">
                      <p className="font-medium">Delete &ldquo;{tpl.name}&rdquo;?</p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleDelete(tpl)}
                          className="rounded bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="rounded border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create / Import / Edit Modal */}
      {(modalMode === 'blank' || modalMode === 'import' || modalMode === 'edit') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveModal}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {modalMode === 'blank'
                  ? 'Create Blank Template'
                  : modalMode === 'import'
                    ? 'Import Existing Design'
                    : `Edit Template: ${activeTemplate?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {modalMode === 'import' && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                  Imported PNG, JPG, and single-page PDF designs are stored as flattened background images. Existing text in the image is not automatically editable.
                </div>
              )}

              {/* Name */}
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Template Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., High School Student ID"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Dimensions & Options */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Unit</label>
                  <select
                    value={formUnit}
                    onChange={(e) => handleUnitChange(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  >
                    <option value="mm">Millimeters (mm)</option>
                    <option value="in">Inches (in)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Width ({formUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={formWidth}
                    onChange={(e) => handleWidthChange(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Height ({formUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={formHeight}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Orientation
                  </label>
                  <select
                    value={currentOrientation}
                    onChange={(e) => handleOrientationChange(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  >
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Portrait</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formIsTwoSided}
                    onChange={(e) => setFormIsTwoSided(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Two-sided card (Front &amp; Back)</span>
                </label>

                {bgAspectRatio && (
                  <button
                    type="button"
                    onClick={() => setLockAspectRatio((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {lockAspectRatio ? (
                      <>
                        <Lock className="h-3.5 w-3.5 text-blue-600" />
                        <span>Aspect Ratio Locked</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5 text-slate-400" />
                        <span>Aspect Ratio Unlocked</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Background Uploads (Import & Edit modes) */}
              {(modalMode === 'import' || modalMode === 'edit') && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Front Background */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-700">
                        Front Background {modalMode === 'import' ? '*' : '(Optional)'}
                      </span>
                      {formFrontBg && (
                        <button
                          type="button"
                          onClick={() => setFormFrontBg(null)}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {formFrontBg ? (
                      <div className="space-y-1.5">
                        <CardThumbnail
                          side={{ background: formFrontBg }}
                          widthMm={toMm(formWidth, formUnit) || 85.6}
                          heightMm={toMm(formHeight, formUnit) || 53.98}
                          label="Front Preview"
                        />
                        <p className="truncate text-[11px] text-slate-500">
                          {formFrontBg.fileName} ({formFrontBg.pixelWidth}×{formFrontBg.pixelHeight}px)
                        </p>
                      </div>
                    ) : (
                      <FileDropzone
                        accept=".png,.jpg,.jpeg,.pdf"
                        title={isProcessingBg ? 'Processing...' : 'Upload Front Design'}
                        subtitle="PNG, JPG, or 1-page PDF"
                        onFilesSelected={(f) => handleUploadBg(f, 'front')}
                        disabled={isProcessingBg}
                      />
                    )}
                  </div>

                  {/* Back Background */}
                  {formIsTwoSided && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-700">
                          Back Background (Optional)
                        </span>
                        {formBackBg && (
                          <button
                            type="button"
                            onClick={() => setFormBackBg(null)}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {formBackBg ? (
                        <div className="space-y-1.5">
                          <CardThumbnail
                            side={{ background: formBackBg }}
                            widthMm={toMm(formWidth, formUnit) || 85.6}
                            heightMm={toMm(formHeight, formUnit) || 53.98}
                            label="Back Preview"
                          />
                          <p className="truncate text-[11px] text-slate-500">
                            {formBackBg.fileName} ({formBackBg.pixelWidth}×{formBackBg.pixelHeight}px)
                          </p>
                        </div>
                      ) : (
                        <FileDropzone
                          accept=".png,.jpg,.jpeg,.pdf"
                          title={isProcessingBg ? 'Processing...' : 'Upload Back Design'}
                          subtitle="PNG, JPG, or 1-page PDF"
                          onFilesSelected={(f) => handleUploadBg(f, 'back')}
                          disabled={isProcessingBg}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Background Validation Results */}
              {(frontValidation || backValidation) && (
                <div className="space-y-3">
                  {[
                    { label: 'Front Background', v: frontValidation },
                    { label: 'Back Background', v: backValidation },
                  ]
                    .filter((item) => Boolean(item.v))
                    .map(({ label, v }) =>
                      v.status === 'suitable' ? (
                        <div
                          key={label}
                          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <div>
                            <p className="font-semibold">{label}: Suitable dimensions &amp; print quality</p>
                            <p className="mt-0.5">
                              Effective print resolution: {v.effectiveDpi} DPI (target: 300 DPI) • Aspect ratio matches card.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={label}
                          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                        >
                          <p className="flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>{label}: Dimension / Quality Warning</span>
                          </p>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5">
                            {v.issues.map((issue, idx) => (
                              <li key={idx}>{issue}</li>
                            ))}
                          </ul>
                        </div>
                      )
                    )}

                  {hasBgWarnings && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs font-medium text-amber-950">
                      <input
                        type="checkbox"
                        checked={acknowledgeWarnings}
                        onChange={(e) => setAcknowledgeWarnings(e.target.checked)}
                        className="rounded border-amber-400 text-amber-600"
                      />
                      <span>
                        I acknowledge the dimension/resolution warning and want to continue without stretching or cropping.
                      </span>
                    </label>
                  )}
                </div>
              )}

              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessingBg}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Save Template
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
      {modalMode === 'preview' && activeTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {activeTemplate.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {fromMm(activeTemplate.widthMm, activeTemplate.unit)} ×{' '}
                  {fromMm(activeTemplate.heightMm, activeTemplate.unit)} {activeTemplate.unit} •{' '}
                  {activeTemplate.isTwoSided ? 'Front & Back' : 'One-Sided'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div
                className={`grid gap-6 ${
                  activeTemplate.isTwoSided ? 'grid-cols-1 md:grid-cols-2' : 'mx-auto max-w-md grid-cols-1'
                }`}
              >
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Front Side
                  </p>
                  <CardThumbnail
                    side={activeTemplate.front}
                    widthMm={activeTemplate.widthMm}
                    heightMm={activeTemplate.heightMm}
                    label="Front Side"
                  />
                </div>
                {activeTemplate.isTwoSided && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Back Side
                    </p>
                    <CardThumbnail
                      side={activeTemplate.back}
                      widthMm={activeTemplate.widthMm}
                      heightMm={activeTemplate.heightMm}
                      label="Back Side"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
