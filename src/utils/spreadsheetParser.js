import ExcelJS from 'exceljs';
import Papa from 'papaparse';

export const STANDARD_FIELDS = [
  { key: 'studentId', label: 'Student ID / Roll Number', required: true },
  { key: 'fullName', label: 'Full Name', required: true },
  { key: 'department', label: 'Class / Department', required: false },
  { key: 'institution', label: 'Institution', required: false },
  { key: 'validityDate', label: 'Validity Date', required: false },
];

const FIELD_ALIASES = {
  studentId: [
    'studentid', 'id', 'rollno', 'rollnumber', 'roll', 'regno',
    'registrationno', 'registrationnumber', 'admissionno', 'empid',
    'employeeid', 'cardno', 'code',
  ],
  fullName: [
    'fullname', 'name', 'studentname', 'employeename', 'candidatename', 'personname',
  ],
  department: [
    'class', 'department', 'dept', 'grade', 'section', 'course',
    'branch', 'stream', 'division', 'classdepartment',
  ],
  institution: [
    'institution', 'school', 'college', 'university', 'organization',
    'org', 'company', 'institute', 'schoolname',
  ],
  validityDate: [
    'validitydate', 'validuntil', 'validupto', 'validtill', 'expiry',
    'expirydate', 'validdt', 'validity', 'expdate',
  ],
};

function normalizeHeaderKey(header) {
  return String(header || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Converts an ExcelJS cell value into a clean display string.
 */
function formatExcelCellValue(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || '').join('').trim();
    }
    if ('result' in value && value.result !== undefined) {
      return formatExcelCellValue(value.result);
    }
    if ('text' in value && value.text !== undefined) {
      return String(value.text).trim();
    }
    if ('hyperlink' in value && value.hyperlink !== undefined) {
      return String(value.text || value.hyperlink).trim();
    }
  }
  return String(value).trim();
}

/**
 * Parses an uploaded .xlsx or .csv File (or Blob/ArrayBuffer-like object)
 * into normalized headers and row objects.
 */
export async function parseSpreadsheetFile(file) {
  if (!file) {
    throw new Error('No file was provided.');
  }

  const fileName = file.name || 'uploaded-file';
  const lowerName = fileName.toLowerCase();

  if (file.size === 0) {
    throw new Error(`The file "${fileName}" is empty.`);
  }

  if (lowerName.endsWith('.csv')) {
    return parseCsvFile(file, fileName);
  }

  if (lowerName.endsWith('.xlsx')) {
    return parseXlsxFile(file, fileName);
  }

  throw new Error(
    `Unsupported file format for "${fileName}". Please upload a .xlsx or .csv file.`
  );
}

async function parseCsvFile(file, fileName) {
  const text = await file.text();
  return new Promise((resolve, reject) => {
    Papa.parse(text, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => String(h || '').trim(),
      complete: (results) => {
        if (results.errors && results.errors.length > 0) {
          const firstErr = results.errors[0];
          // Ignore minor trailing delimiter warnings if data parsed, otherwise fail clearly
          if (!results.data || results.data.length === 0) {
            reject(new Error(`CSV parsing failed: ${firstErr.message}`));
            return;
          }
        }

        const headers = (results.meta?.fields || []).filter((h) => h.length > 0);
        if (headers.length === 0) {
          reject(new Error(`No column headers found in "${fileName}".`));
          return;
        }

        const rows = (results.data || [])
          .map((row) => {
            const cleanRow = {};
            let hasAnyValue = false;
            for (const header of headers) {
              const val = row[header] !== undefined && row[header] !== null
                ? String(row[header]).trim()
                : '';
              cleanRow[header] = val;
              if (val !== '') hasAnyValue = true;
            }
            return hasAnyValue ? cleanRow : null;
          })
          .filter(Boolean);

        if (rows.length === 0) {
          reject(new Error(`"${fileName}" contains headers but no data rows.`));
          return;
        }

        resolve({ headers, rows, fileName, fileType: 'csv' });
      },
      error: (err) => {
        reject(new Error(`Could not read CSV file: ${err.message}`));
      },
    });
  });
}

async function parseXlsxFile(file, fileName) {
  let workbook;
  try {
    const buffer = await file.arrayBuffer();
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
  } catch (err) {
    throw new Error(`Could not read Excel file "${fileName}". Make sure it is a valid .xlsx file.`);
  }

  const worksheet = workbook.worksheets.find((ws) => ws.rowCount > 0);
  if (!worksheet) {
    throw new Error(`"${fileName}" does not contain any worksheets with data.`);
  }

  const headerRow = worksheet.getRow(1);
  const colIndexToHeader = new Map();
  const seenHeaders = new Set();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    let headerText = formatExcelCellValue(cell.value);
    if (!headerText) return;
    // Ensure unique header names if spreadsheet has duplicate column titles
    let uniqueHeader = headerText;
    let suffix = 2;
    while (seenHeaders.has(uniqueHeader)) {
      uniqueHeader = `${headerText} (${suffix++})`;
    }
    seenHeaders.add(uniqueHeader);
    colIndexToHeader.set(colNumber, uniqueHeader);
  });

  const headers = Array.from(colIndexToHeader.values());
  if (headers.length === 0) {
    throw new Error(`No column headers found in row 1 of "${fileName}".`);
  }

  const rows = [];
  for (let rowIdx = 2; rowIdx <= worksheet.rowCount; rowIdx++) {
    const row = worksheet.getRow(rowIdx);
    const cleanRow = {};
    let hasAnyValue = false;

    for (const [colNum, headerName] of colIndexToHeader.entries()) {
      const cellVal = formatExcelCellValue(row.getCell(colNum).value);
      cleanRow[headerName] = cellVal;
      if (cellVal !== '') hasAnyValue = true;
    }

    if (hasAnyValue) {
      rows.push(cleanRow);
    }
  }

  if (rows.length === 0) {
    throw new Error(`"${fileName}" contains headers but no data rows.`);
  }

  return { headers, rows, fileName, fileType: 'xlsx' };
}

/**
 * Automatically suggests mappings from spreadsheet headers to standard fields,
 * and returns remaining headers as available custom fields.
 */
export function suggestColumnMappings(headers) {
  const mappings = {
    studentId: '',
    fullName: '',
    department: '',
    institution: '',
    validityDate: '',
  };

  const usedHeaders = new Set();

  for (const field of STANDARD_FIELDS) {
    const aliases = FIELD_ALIASES[field.key] || [];
    // Exact alias match first, then substring match
    let matched = headers.find((h) => {
      if (usedHeaders.has(h)) return false;
      const norm = normalizeHeaderKey(h);
      return aliases.includes(norm);
    });

    if (!matched) {
      matched = headers.find((h) => {
        if (usedHeaders.has(h)) return false;
        const norm = normalizeHeaderKey(h);
        return aliases.some((alias) => alias.length >= 4 && norm.includes(alias));
      });
    }

    if (matched) {
      mappings[field.key] = matched;
      usedHeaders.add(matched);
    }
  }

  const customColumns = headers.filter((h) => !usedHeaders.has(h));
  return { mappings, customColumns };
}

/**
 * Builds normalized student/employee records from raw rows + mappings,
 * validates required fields and duplicate IDs, and returns a summary.
 */
export function validateAndBuildRecords(rawRows, mappings, customColumns = []) {
  const idCounts = new Map();

  // First pass: extract mapped values and count normalized Student IDs
  const draftRecords = rawRows.map((raw, index) => {
    const studentId = mappings.studentId ? String(raw[mappings.studentId] ?? '').trim() : '';
    const fullName = mappings.fullName ? String(raw[mappings.fullName] ?? '').trim() : '';
    const department = mappings.department ? String(raw[mappings.department] ?? '').trim() : '';
    const institution = mappings.institution ? String(raw[mappings.institution] ?? '').trim() : '';
    const validityDate = mappings.validityDate ? String(raw[mappings.validityDate] ?? '').trim() : '';

    const customFields = {};
    for (const col of customColumns) {
      customFields[col] = String(raw[col] ?? '').trim();
    }

    if (studentId) {
      const normId = studentId.toLowerCase();
      idCounts.set(normId, (idCounts.get(normId) || 0) + 1);
    }

    return {
      _rowId: index + 1,
      studentId,
      fullName,
      department,
      institution,
      validityDate,
      customFields,
      photoId: null,
    };
  });

  // Second pass: collect per-record validation errors
  let validCount = 0;
  let invalidCount = 0;
  let missingIdCount = 0;
  let missingNameCount = 0;
  let duplicateIdCount = 0;

  const records = draftRecords.map((rec) => {
    const errors = [];

    if (!rec.studentId) {
      errors.push('Missing Student ID / Roll Number');
      missingIdCount++;
    } else if (idCounts.get(rec.studentId.toLowerCase()) > 1) {
      errors.push(`Duplicate Student ID "${rec.studentId}"`);
      duplicateIdCount++;
    }

    if (!rec.fullName) {
      errors.push('Missing Full Name');
      missingNameCount++;
    }

    const isValid = errors.length === 0;
    if (isValid) validCount++;
    else invalidCount++;

    return {
      ...rec,
      errors,
      isValid,
    };
  });

  return {
    records,
    summary: {
      total: records.length,
      valid: validCount,
      invalid: invalidCount,
      missingIdCount,
      missingNameCount,
      duplicateIdCount,
    },
  };
}
