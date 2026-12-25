import { useState, useMemo } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  ArrowRight,
  RotateCcw,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import FileDropzone from '../components/common/FileDropzone';
import { useJob } from '../context/JobContext';
import {
  STANDARD_FIELDS,
  parseSpreadsheetFile,
  suggestColumnMappings,
  validateAndBuildRecords,
} from '../utils/spreadsheetParser';

export default function DataImport() {
  const {
    jobName,
    setJobName,
    importMeta,
    setImportMeta,
    records,
    setRecords,
    columnMappings,
    setColumnMappings,
    dataApproved,
    setDataApproved,
    addActivity,
    setActivePage,
  } = useJob();

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);

  // Recompute validation summary from current records
  const summary = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let missingIdCount = 0;
    let missingNameCount = 0;
    let duplicateIdCount = 0;

    for (const rec of records) {
      if (rec.isValid) valid++;
      else invalid++;
      for (const err of rec.errors) {
        if (err.startsWith('Missing Student ID')) missingIdCount++;
        else if (err.startsWith('Missing Full Name')) missingNameCount++;
        else if (err.startsWith('Duplicate Student ID')) duplicateIdCount++;
      }
    }

    return {
      total: records.length,
      valid,
      invalid,
      missingIdCount,
      missingNameCount,
      duplicateIdCount,
    };
  }, [records]);

  const applyMappingsAndValidate = (rawRows, mappings, customCols) => {
    const result = validateAndBuildRecords(rawRows, mappings, customCols);
    setRecords(result.records);
    setDataApproved(false);
  };

  const handleFileSelected = async (file) => {
    setParseError('');
    setIsParsing(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const { mappings, customColumns } = suggestColumnMappings(parsed.headers);

      if (!jobName) {
        const baseName = parsed.fileName.replace(/\.[^.]+$/, '');
        setJobName(baseName);
      }

      setImportMeta({
        fileName: parsed.fileName,
        fileType: parsed.fileType,
        headers: parsed.headers,
        rawRows: parsed.rows,
        customColumns,
      });
      setColumnMappings(mappings);
      applyMappingsAndValidate(parsed.rows, mappings, customColumns);
      setShowErrorsOnly(false);
      addActivity(`Imported ${parsed.rows.length} rows from ${parsed.fileName}`);
    } catch (err) {
      setParseError(err.message || 'Failed to parse the uploaded file.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleMappingChange = (fieldKey, selectedHeader) => {
    if (!importMeta) return;
    const nextMappings = {
      ...columnMappings,
      [fieldKey]: selectedHeader,
    };

    // Remove newly mapped header from customColumns if it was selected as custom
    const mappedSet = new Set(Object.values(nextMappings).filter(Boolean));
    const nextCustom = importMeta.customColumns.filter((col) => !mappedSet.has(col));

    setColumnMappings(nextMappings);
    setImportMeta({ ...importMeta, customColumns: nextCustom });
    applyMappingsAndValidate(importMeta.rawRows, nextMappings, nextCustom);
  };

  const handleToggleCustomColumn = (header) => {
    if (!importMeta) return;
    const exists = importMeta.customColumns.includes(header);
    const nextCustom = exists
      ? importMeta.customColumns.filter((c) => c !== header)
      : [...importMeta.customColumns, header];

    setImportMeta({ ...importMeta, customColumns: nextCustom });
    applyMappingsAndValidate(importMeta.rawRows, columnMappings, nextCustom);
  };

  const handleInlineCellEdit = (rowIndex, targetHeader, newValue) => {
    if (!importMeta || !targetHeader) return;
    const nextRawRows = importMeta.rawRows.map((row, idx) =>
      idx === rowIndex ? { ...row, [targetHeader]: newValue } : row
    );
    setImportMeta({ ...importMeta, rawRows: nextRawRows });
    applyMappingsAndValidate(nextRawRows, columnMappings, importMeta.customColumns);
  };

  const handleDeleteRow = (rowIndex) => {
    if (!importMeta) return;
    const nextRawRows = importMeta.rawRows.filter((_, idx) => idx !== rowIndex);
    setImportMeta({ ...importMeta, rawRows: nextRawRows });
    applyMappingsAndValidate(nextRawRows, columnMappings, importMeta.customColumns);
  };

  const handleResetImport = () => {
    setImportMeta(null);
    setRecords([]);
    setColumnMappings({});
    setDataApproved(false);
    setParseError('');
    setShowErrorsOnly(false);
  };

  const requiredMappingsMissing =
    !columnMappings.studentId || !columnMappings.fullName;

  const canApprove =
    records.length > 0 &&
    !requiredMappingsMissing &&
    summary.invalid === 0;

  const handleApprove = () => {
    if (!canApprove) return;
    setDataApproved(true);
    addActivity(
      `Approved ${records.length} student/employee records for photo matching`,
      'success'
    );
    setActivePage('photos');
  };

  const mappedHeadersSet = new Set(Object.values(columnMappings).filter(Boolean));
  const unmappedHeaders = importMeta
    ? importMeta.headers.filter((h) => !mappedHeadersSet.has(h))
    : [];

  const displayedRecords = showErrorsOnly
    ? records.filter((r) => !r.isValid)
    : records;

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      {!importMeta ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Upload Student or Employee Spreadsheet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Select an Excel (.xlsx) or CSV (.csv) file. Row 1 should contain column headers. Data stays in your browser and is never uploaded to a server.
          </p>

          <div className="mt-4">
            <FileDropzone
              accept=".xlsx,.csv"
              title={isParsing ? 'Reading spreadsheet...' : 'Drop .xlsx or .csv file here, or click to browse'}
              subtitle="Supports Excel (.xlsx) and comma-separated values (.csv)"
              onFilesSelected={handleFileSelected}
              disabled={isParsing}
            />
          </div>

          {parseError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{parseError}</span>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* File Summary Bar */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {importMeta.fileName}
                </p>
                <p className="text-xs text-slate-500">
                  {importMeta.rawRows.length} rows • {importMeta.headers.length} columns detected
                  {dataApproved && (
                    <span className="ml-2 font-medium text-emerald-600">• Approved</span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Upload Different File</span>
            </button>
          </section>

          {/* Column Mapping Controls */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Column Mapping
                </h2>
                <p className="text-xs text-slate-500">
                  Verify auto-suggested mappings or adjust them manually. Required fields are marked with *.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STANDARD_FIELDS.map((field) => {
                const value = columnMappings[field.key] || '';
                const isMissingRequired = field.required && !value;
                return (
                  <div key={field.key}>
                    <label
                      htmlFor={`map-${field.key}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      {field.label}
                      {field.required && <span className="ml-0.5 text-red-600">*</span>}
                    </label>
                    <select
                      id={`map-${field.key}`}
                      value={value}
                      onChange={(e) => handleMappingChange(field.key, e.target.value)}
                      className={`mt-1 block w-full rounded-lg border px-2.5 py-2 text-sm focus:outline-none ${
                        isMissingRequired
                          ? 'border-red-300 bg-red-50 text-red-900 focus:border-red-500'
                          : 'border-slate-300 bg-white text-slate-900 focus:border-blue-500'
                      }`}
                    >
                      <option value="">-- Not mapped --</option>
                      {importMeta.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {/* Custom Fields */}
            {unmappedHeaders.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-medium text-slate-700">
                  Additional Custom Fields (from unmapped columns)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {unmappedHeaders.map((header) => {
                    const checked = importMeta.customColumns.includes(header);
                    return (
                      <label
                        key={header}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          checked
                            ? 'border-blue-300 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCustomColumn(header)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span>{header}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Validation Summary */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Total Rows</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.total}</p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
              <p className="text-xs text-emerald-700">Valid Records</p>
              <p className="mt-1 text-xl font-bold text-emerald-800">{summary.valid}</p>
            </div>
            <div
              className={`rounded-lg border p-3.5 ${
                summary.invalid > 0
                  ? 'border-red-200 bg-red-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <p className={`text-xs ${summary.invalid > 0 ? 'text-red-700' : 'text-slate-500'}`}>
                Invalid Records
              </p>
              <p className={`mt-1 text-xl font-bold ${summary.invalid > 0 ? 'text-red-800' : 'text-slate-900'}`}>
                {summary.invalid}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Missing IDs</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.missingIdCount}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Missing Names</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.missingNameCount}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Duplicate IDs</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.duplicateIdCount}</p>
            </div>
          </section>

          {/* Data Preview & Inline Editor */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Data Preview &amp; Inline Corrections
                </h3>
                <p className="text-xs text-slate-500">
                  Click any cell to edit values directly. Validation updates automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowErrorsOnly(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    !showErrorsOnly
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All ({records.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowErrorsOnly(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    showErrorsOnly
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Errors Only ({summary.invalid})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Status</th>
                    {STANDARD_FIELDS.map((f) => (
                      <th key={f.key} className="min-w-[150px] px-3 py-3">
                        {f.label}
                        {f.required && <span className="ml-0.5 text-red-600">*</span>}
                      </th>
                    ))}
                    {importMeta.customColumns.map((col) => (
                      <th key={col} className="min-w-[130px] px-3 py-3">
                        {col}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={STANDARD_FIELDS.length + importMeta.customColumns.length + 3}
                        className="px-6 py-8 text-center text-sm text-slate-500"
                      >
                        {showErrorsOnly
                          ? 'No invalid records found.'
                          : 'No records available.'}
                      </td>
                    </tr>
                  ) : (
                    displayedRecords.map((rec) => {
                      const rawIdx = rec._rowId - 1;
                      return (
                        <tr
                          key={rec._rowId}
                          className={rec.isValid ? 'bg-white hover:bg-slate-50/70' : 'bg-red-50/50'}
                        >
                          <td className="px-4 py-2.5 text-xs font-medium text-slate-500">
                            {rec._rowId}
                          </td>
                          <td className="px-4 py-2.5">
                            {rec.isValid ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Valid
                              </span>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Invalid
                                </span>
                                <p className="text-xs text-red-700">
                                  {rec.errors.join('; ')}
                                </p>
                              </div>
                            )}
                          </td>
                          {STANDARD_FIELDS.map((field) => {
                            const mappedHeader = columnMappings[field.key];
                            const cellVal = rec[field.key] ?? '';
                            const isFieldError =
                              (field.key === 'studentId' &&
                                rec.errors.some((e) => e.includes('Student ID'))) ||
                              (field.key === 'fullName' &&
                                rec.errors.some((e) => e.includes('Full Name')));

                            return (
                              <td key={field.key} className="px-3 py-2">
                                {mappedHeader ? (
                                  <input
                                    type="text"
                                    value={cellVal}
                                    onChange={(e) =>
                                      handleInlineCellEdit(rawIdx, mappedHeader, e.target.value)
                                    }
                                    aria-label={`Row ${rec._rowId} ${field.label}`}
                                    className={`w-full rounded border px-2 py-1 text-xs focus:outline-none ${
                                      isFieldError
                                        ? 'border-red-300 bg-white text-red-900 focus:border-red-500'
                                        : 'border-slate-200 bg-white text-slate-900 focus:border-blue-500'
                                    }`}
                                  />
                                ) : (
                                  <span className="text-xs italic text-slate-400">
                                    Unmapped
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          {importMeta.customColumns.map((col) => (
                            <td key={col} className="px-3 py-2">
                              <input
                                type="text"
                                value={rec.customFields[col] ?? ''}
                                onChange={(e) =>
                                  handleInlineCellEdit(rawIdx, col, e.target.value)
                                }
                                aria-label={`Row ${rec._rowId} ${col}`}
                                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                              />
                            </td>
                          ))}
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(rawIdx)}
                              title="Remove row"
                              aria-label={`Remove row ${rec._rowId}`}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
                {requiredMappingsMissing ? (
                  <p className="font-medium text-red-700">
                    Please map both required fields (Student ID / Roll Number and Full Name) before approving.
                  </p>
                ) : summary.invalid > 0 ? (
                  <p className="font-medium text-red-700">
                    Resolve {summary.invalid} invalid record{summary.invalid === 1 ? '' : 's'} above before approving.
                  </p>
                ) : records.length === 0 ? (
                  <p className="text-slate-500">No records to approve.</p>
                ) : (
                  <p className="font-medium text-emerald-700">
                    All {records.length} records are valid and ready for photo matching.
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={!canApprove}
                onClick={handleApprove}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors ${
                  canApprove
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'cursor-not-allowed bg-slate-300'
                }`}
              >
                <span>Approve &amp; Continue to Photo Matching</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
