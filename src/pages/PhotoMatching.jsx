import { useState, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import FileDropzone from '../components/common/FileDropzone';
import { useJob } from '../context/JobContext';
import {
  processPhotoFiles,
  revokePhotoUrls,
  autoMatchPhotos,
  parsePhotoMappingSpreadsheet,
  applyExcelPhotoMapping,
  computePhotoReview,
} from '../utils/photoMatcher';

export default function PhotoMatching() {
  const {
    records,
    setRecords,
    photos,
    setPhotos,
    invalidPhotoFiles,
    setInvalidPhotoFiles,
    photosApproved,
    setPhotosApproved,
    addActivity,
    setActivePage,
  } = useJob();

  const [isProcessing, setIsProcessing] = useState(false);
  const [ambiguousWarnings, setAmbiguousWarnings] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | matched | unmatched | duplicate

  // Manual picker modal state
  const [pickerStudentRowId, setPickerStudentRowId] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Full-size photo preview modal state
  const [previewPhotoEntry, setPreviewPhotoEntry] = useState(null); // { student, photo }

  // Excel mapping state
  const [mappingSheet, setMappingSheet] = useState(null);
  const [mappingCols, setMappingCols] = useState({ studentIdCol: '', photoFileCol: '' });
  const [mappingResult, setMappingResult] = useState(null);
  const [mappingError, setMappingError] = useState('');
  const [pendingOverwriteConfirm, setPendingOverwriteConfirm] = useState(false);

  const review = useMemo(
    () => computePhotoReview(records, photos, invalidPhotoFiles),
    [records, photos, invalidPhotoFiles]
  );

  const duplicatePhotoIdSet = useMemo(
    () => new Set(review.duplicateAssignments.map((d) => d.photoId)),
    [review.duplicateAssignments]
  );

  const handlePhotoUpload = async (fileList) => {
    setIsProcessing(true);
    try {
      const { validPhotos, invalidFiles } = await processPhotoFiles(fileList);
      const nextPhotos = [...photos, ...validPhotos];
      setPhotos(nextPhotos);
      if (invalidFiles.length > 0) {
        setInvalidPhotoFiles((prev) => [...prev, ...invalidFiles]);
      }

      if (validPhotos.length > 0 && records.length > 0) {
        const auto = autoMatchPhotos(records, nextPhotos, { overwriteExisting: false });
        setRecords(auto.updatedRecords);
        setAmbiguousWarnings(auto.ambiguousNotes);
        setPhotosApproved(false);
        addActivity(
          `Uploaded ${validPhotos.length} photo(s); ${auto.stats.matchedCount} matched`
        );
      } else if (validPhotos.length > 0) {
        addActivity(`Uploaded ${validPhotos.length} photo(s)`);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRunAutoMatch = (overwriteExisting) => {
    const auto = autoMatchPhotos(records, photos, { overwriteExisting });
    setRecords(auto.updatedRecords);
    setAmbiguousWarnings(auto.ambiguousNotes);
    setPhotosApproved(false);
    addActivity(
      `Auto-matched photos (${auto.stats.matchedCount} matched, ${auto.stats.ambiguousCount} ambiguous)`
    );
  };

  const handleClearPhotos = () => {
    revokePhotoUrls(photos);
    setPhotos([]);
    setInvalidPhotoFiles([]);
    setAmbiguousWarnings([]);
    setMappingResult(null);
    setPhotosApproved(false);
    setRecords((prev) =>
      prev.map((r) => ({ ...r, photoId: null, photoMatchMethod: null }))
    );
    addActivity('Cleared all uploaded photographs');
  };

  const handleManualAssign = (rowId, photoId) => {
    setRecords((prev) =>
      prev.map((r) =>
        r._rowId === rowId
          ? { ...r, photoId, photoMatchMethod: 'manual' }
          : r
      )
    );
    setPhotosApproved(false);
    setPickerStudentRowId(null);
    setPickerSearch('');
  };

  const handleRemoveAssignment = (rowId) => {
    setRecords((prev) =>
      prev.map((r) =>
        r._rowId === rowId
          ? { ...r, photoId: null, photoMatchMethod: null }
          : r
      )
    );
    setPhotosApproved(false);
  };

  const handleMappingFile = async (file) => {
    setMappingError('');
    setMappingResult(null);
    setPendingOverwriteConfirm(false);
    try {
      const parsed = await parsePhotoMappingSpreadsheet(file);
      setMappingSheet(parsed);
      setMappingCols(parsed.suggestedColumns);
    } catch (err) {
      setMappingError(err.message || 'Could not read mapping spreadsheet.');
    }
  };

  const handleApplyExcelMapping = (overwriteExisting = false) => {
    if (!mappingSheet) return;
    setMappingError('');
    try {
      const res = applyExcelPhotoMapping(records, photos, mappingSheet.rows, {
        studentIdCol: mappingCols.studentIdCol,
        photoFileCol: mappingCols.photoFileCol,
        overwriteExisting,
      });

      if (res.conflictOverwriteCount > 0 && !overwriteExisting) {
        setPendingOverwriteConfirm(true);
        setMappingResult(res);
        return;
      }

      setPendingOverwriteConfirm(false);
      setRecords(res.updatedRecords);
      setMappingResult(res);
      setPhotosApproved(false);
      addActivity(`Applied Excel photo mapping (${res.appliedCount} assigned)`);
    } catch (err) {
      setMappingError(err.message || 'Failed to apply mapping.');
    }
  };

  const handleApprovePhotos = () => {
    if (!review.canApprove) return;
    setPhotosApproved(true);
    addActivity(
      `Approved photo assignments for all ${review.totalStudents} students`,
      'success'
    );
    setActivePage('templates');
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const hasPhoto = Boolean(rec.photoId && review.photoMap.has(rec.photoId));
      const isDup = hasPhoto && duplicatePhotoIdSet.has(rec.photoId);

      if (statusFilter === 'matched' && !hasPhoto) return false;
      if (statusFilter === 'unmatched' && hasPhoto) return false;
      if (statusFilter === 'duplicate' && !isDup) return false;

      if (!q) return true;
      return (
        String(rec.studentId || '').toLowerCase().includes(q) ||
        String(rec.fullName || '').toLowerCase().includes(q) ||
        String(rec.department || '').toLowerCase().includes(q)
      );
    });
  }, [records, review.photoMap, duplicatePhotoIdSet, statusFilter, searchQuery]);

  const pickerStudent = records.find((r) => r._rowId === pickerStudentRowId) || null;
  const pickerPhotos = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const list = photos.filter((p) => !q || p.fileName.toLowerCase().includes(q));
    // Show unused photos first for convenience
    return [...list].sort((a, b) => {
      const aUsed = review.assignedCountByPhotoId.has(a.id) ? 1 : 0;
      const bUsed = review.assignedCountByPhotoId.has(b.id) ? 1 : 0;
      return aUsed - bUsed;
    });
  }, [photos, pickerSearch, review.assignedCountByPhotoId]);

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <ImageIcon className="mx-auto h-10 w-10 text-slate-400" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">
          No Student Records Loaded
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Please import and approve your student/employee spreadsheet before matching photographs.
        </p>
        <button
          type="button"
          onClick={() => setActivePage('import')}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <span>Go to Data Import</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Upload & Matching Tools */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Photo Upload */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Upload Photographs
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload individual JPG, PNG, WEBP files or a ZIP archive.
              </p>
            </div>
            {photos.length > 0 && (
              <button
                type="button"
                onClick={handleClearPhotos}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>

          <div className="mt-4">
            <FileDropzone
              accept=".jpg,.jpeg,.png,.webp,.zip"
              multiple
              title={isProcessing ? 'Processing photos...' : 'Drop images or .zip archive here'}
              subtitle="Supports JPG, JPEG, PNG, WEBP, and ZIP"
              onFilesSelected={handlePhotoUpload}
              disabled={isProcessing}
            />
          </div>

          {photos.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRunAutoMatch(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Auto-Match Unmatched</span>
              </button>
              <button
                type="button"
                onClick={() => handleRunAutoMatch(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Re-run Auto-Match All</span>
              </button>
            </div>
          )}
        </section>

        {/* Excel / CSV Mapping */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. Excel / CSV Photo Mapping (Optional)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Map Student IDs to photo filenames using a separate spreadsheet.
              </p>
            </div>
            {mappingSheet && (
              <button
                type="button"
                onClick={() => {
                  setMappingSheet(null);
                  setMappingResult(null);
                  setMappingError('');
                  setPendingOverwriteConfirm(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Reset
              </button>
            )}
          </div>

          {!mappingSheet ? (
            <div className="mt-4">
              <FileDropzone
                accept=".xlsx,.csv"
                title="Drop mapping .xlsx or .csv file"
                subtitle="Requires Student ID and Photo Filename columns"
                onFilesSelected={handleMappingFile}
                disabled={photos.length === 0}
              />
              {photos.length === 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  Upload photographs first before applying an Excel mapping sheet.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <FileSpreadsheet className="h-4 w-4 text-blue-600" />
                <span className="font-medium">{mappingSheet.fileName}</span>
                <span>({mappingSheet.rows.length} rows)</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Student ID Column
                  </label>
                  <select
                    value={mappingCols.studentIdCol}
                    onChange={(e) =>
                      setMappingCols({ ...mappingCols, studentIdCol: e.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- Select --</option>
                    {mappingSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Photo Filename Column
                  </label>
                  <select
                    value={mappingCols.photoFileCol}
                    onChange={(e) =>
                      setMappingCols({ ...mappingCols, photoFileCol: e.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- Select --</option>
                    {mappingSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleApplyExcelMapping(false)}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Apply Mapping Sheet
              </button>

              {pendingOverwriteConfirm && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-medium">
                    {mappingResult?.conflictOverwriteCount} student(s) already have photos assigned. Overwrite them?
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyExcelMapping(true)}
                      className="rounded bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                    >
                      Yes, Overwrite Existing
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingOverwriteConfirm(false)}
                      className="rounded border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {mappingError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{mappingError}</span>
            </div>
          )}

          {mappingResult && !pendingOverwriteConfirm && (
            <div className="mt-3 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-medium text-slate-800">
                Mapping applied: {mappingResult.appliedCount} student(s) updated.
              </p>
              {mappingResult.errors.length > 0 && (
                <ul className="max-h-28 list-disc space-y-0.5 overflow-y-auto pl-4 text-red-700">
                  {mappingResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Warnings: Ambiguous filenames & Invalid/Corrupted images */}
      {(ambiguousWarnings.length > 0 || invalidPhotoFiles.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {ambiguousWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Ambiguous Filenames Not Auto-Assigned ({ambiguousWarnings.length})
              </p>
              <ul className="mt-2 max-h-28 list-disc space-y-1 overflow-y-auto pl-4">
                {ambiguousWarnings.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {invalidPhotoFiles.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 text-red-600" />
                Rejected / Invalid Photographs ({invalidPhotoFiles.length})
              </p>
              <ul className="mt-2 max-h-28 list-disc space-y-1 overflow-y-auto pl-4">
                {invalidPhotoFiles.map((item, idx) => (
                  <li key={idx}>
                    <span className="font-medium">{item.fileName}:</span> {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 2. Review Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Total Students</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{review.totalStudents}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
          <p className="text-xs text-emerald-700">Matched</p>
          <p className="mt-1 text-xl font-bold text-emerald-800">{review.matchedStudents}</p>
        </div>
        <div
          className={`rounded-lg border p-3.5 ${
            review.unmatchedStudents > 0
              ? 'border-amber-200 bg-amber-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-xs text-slate-600">Unmatched</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{review.unmatchedStudents}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Unused Photos</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{review.unusedPhotos.length}</p>
        </div>
        <div
          className={`rounded-lg border p-3.5 ${
            review.duplicateAssignments.length > 0
              ? 'border-red-200 bg-red-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-xs text-slate-600">Duplicate Assigns</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {review.duplicateAssignments.length}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Invalid Photos</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{review.invalidFiles.length}</p>
        </div>
      </section>

      {/* Duplicate Assignment Alert */}
      {review.duplicateAssignments.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
          <p className="font-semibold">
            Duplicate Photo Assignments Detected
          </p>
          <p className="mt-0.5">
            The same photograph is assigned to multiple students. Please replace or remove duplicates before approving:
          </p>
          <ul className="mt-2 list-disc space-y-0.5 pl-4">
            {review.duplicateAssignments.map((dup) => (
              <li key={dup.photoId}>
                <span className="font-medium">{dup.fileName}</span> is assigned to:{' '}
                {dup.studentIds.join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 3. Student Photo Assignment Table */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student ID, name, class..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `All (${review.totalStudents})` },
              { id: 'matched', label: `Matched (${review.matchedStudents})` },
              { id: 'unmatched', label: `Unmatched (${review.unmatchedStudents})` },
              { id: 'duplicate', label: `Duplicates (${review.duplicateAssignments.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Photo</th>
                <th className="px-4 py-3">Student ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Class / Dept</th>
                <th className="px-4 py-3">Match Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    No students match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const photo = rec.photoId ? review.photoMap.get(rec.photoId) : null;
                  const isDup = photo && duplicatePhotoIdSet.has(photo.id);
                  return (
                    <tr key={rec._rowId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        {photo?.objectUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoEntry({ student: rec, photo })}
                            title="Click to view full-size photo"
                            className="group relative block overflow-hidden rounded border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <img
                              src={photo.objectUrl}
                              alt={rec.fullName}
                              className="h-12 w-10 object-cover transition-transform group-hover:scale-105"
                            />
                          </button>
                        ) : (
                          <div className="flex h-12 w-10 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                            <ImageIcon className="h-4 w-4" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold text-slate-900">
                        {rec.studentId}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-800">{rec.fullName}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {rec.department || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {photo ? (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                                isDup
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {isDup ? (
                                <AlertTriangle className="h-3 w-3" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3" />
                              )}
                              {isDup
                                ? 'Duplicate'
                                : rec.photoMatchMethod === 'excel'
                                  ? 'Excel Map'
                                  : rec.photoMatchMethod === 'manual'
                                    ? 'Manual'
                                    : 'Auto-Matched'}
                            </span>
                            <p className="truncate text-[11px] text-slate-500 max-w-[160px]">
                              {photo.fileName}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                            Unmatched
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPickerStudentRowId(rec._rowId)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {photo ? 'Replace' : 'Assign'}
                          </button>
                          {photo && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAssignment(rec._rowId)}
                              className="rounded border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Approval Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs">
            {review.unmatchedStudents > 0 ? (
              <p className="font-medium text-amber-800">
                {review.unmatchedStudents} student{review.unmatchedStudents === 1 ? '' : 's'} still need a photograph before approval.
              </p>
            ) : review.duplicateAssignments.length > 0 ? (
              <p className="font-medium text-red-700">
                Resolve duplicate photo assignments before proceeding.
              </p>
            ) : (
              <p className="font-medium text-emerald-700">
                <UserCheck className="mr-1 inline h-4 w-4" />
                All {review.totalStudents} students have unique valid photographs assigned.
                {photosApproved ? ' (Approved)' : ''}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!review.canApprove}
            onClick={handleApprovePhotos}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors ${
              review.canApprove
                ? 'bg-blue-600 hover:bg-blue-700'
                : 'cursor-not-allowed bg-slate-300'
            }`}
          >
            <span>Approve Photos &amp; Continue to Templates</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Full-Size Photo Preview Modal */}
      {previewPhotoEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {previewPhotoEntry.student.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  Student ID: {previewPhotoEntry.student.studentId} • {previewPhotoEntry.photo.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoEntry(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close photo preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-6">
              <img
                src={previewPhotoEntry.photo.objectUrl}
                alt={`${previewPhotoEntry.student.fullName} (${previewPhotoEntry.student.studentId})`}
                className="max-h-[65vh] w-auto max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-xs"
              />
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setPreviewPhotoEntry(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Photo Picker Modal */}
      {pickerStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Select Photo for {pickerStudent.fullName} ({pickerStudent.studentId})
                </h3>
                <p className="text-xs text-slate-500">
                  Unused photos are shown first.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerStudentRowId(null);
                  setPickerSearch('');
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Filter by photo filename..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {pickerPhotos.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No uploaded photos available.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {pickerPhotos.map((photo) => {
                    const usedCount = review.assignedCountByPhotoId.get(photo.id) || 0;
                    const isSelected = pickerStudent.photoId === photo.id;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => handleManualAssign(pickerStudent._rowId, photo.id)}
                        className={`flex flex-col items-center rounded-lg border p-2 text-center transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                        }`}
                      >
                        {photo.objectUrl ? (
                          <img
                            src={photo.objectUrl}
                            alt={photo.fileName}
                            className="h-24 w-20 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-24 w-20 items-center justify-center rounded bg-slate-100 text-slate-400">
                            <ImageIcon className="h-6 w-6" />
                          </div>
                        )}
                        <p className="mt-1.5 w-full truncate text-[11px] font-medium text-slate-800">
                          {photo.fileName}
                        </p>
                        {usedCount > 0 && (
                          <span className="mt-0.5 text-[10px] text-amber-700">
                            Used ({usedCount})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
