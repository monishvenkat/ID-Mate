import JSZip from 'jszip';
import { parseSpreadsheetFile } from './spreadsheetParser.js';

const SUPPORTED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function getExtension(fileName) {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

function getBaseName(fileName) {
  const clean = fileName.split('/').pop().split('\\').pop();
  const idx = clean.lastIndexOf('.');
  return (idx === -1 ? clean : clean.slice(0, idx)).trim();
}

/**
 * Checks magic bytes of a file buffer to catch corrupted or misnamed images.
 */
export function validateImageSignature(bytes, ext) {
  if (!bytes || bytes.length < 12) return false;

  if (ext === 'jpg' || ext === 'jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (ext === 'png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (ext === 'webp') {
    const riff =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    const webp =
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    return riff && webp;
  }

  return false;
}

function createPhotoRecord(fileName, blob) {
  const cleanName = fileName.split('/').pop().split('\\').pop();
  const ext = getExtension(cleanName);
  const baseName = getBaseName(cleanName);
  const objectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(blob)
      : null;

  return {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: cleanName,
    baseName,
    ext,
    size: blob.size,
    blob,
    objectUrl,
  };
}

/**
 * Processes individual image files and/or ZIP archives into validated photo objects
 * and a list of invalid/corrupted files.
 */
export async function processPhotoFiles(fileList) {
  const files = Array.from(fileList || []);
  const validPhotos = [];
  const invalidFiles = [];

  for (const file of files) {
    const name = file.name || 'unknown';
    const ext = getExtension(name);

    if (ext === 'zip') {
      try {
        const buffer = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buffer);
        const entries = Object.values(zip.files);

        for (const entry of entries) {
          if (entry.dir) continue;
          const entryName = entry.name;
          // Skip macOS resource fork metadata
          if (
            entryName.startsWith('__MACOSX/') ||
            entryName.split('/').pop().startsWith('._') ||
            entryName.endsWith('.DS_Store')
          ) {
            continue;
          }

          const cleanEntryName = entryName.split('/').pop().split('\\').pop();
          const entryExt = getExtension(cleanEntryName);

          if (!SUPPORTED_EXTENSIONS.has(entryExt)) {
            invalidFiles.push({
              fileName: cleanEntryName,
              reason: `Unsupported file type (.${entryExt || 'none'}) inside ${name}`,
            });
            continue;
          }

          try {
            const uint8 = await entry.async('uint8array');
            if (uint8.length === 0 || !validateImageSignature(uint8, entryExt)) {
              invalidFiles.push({
                fileName: cleanEntryName,
                reason: `Corrupted or invalid ${entryExt.toUpperCase()} image inside ${name}`,
              });
              continue;
            }
            const mime = entryExt === 'jpg' ? 'image/jpeg' : `image/${entryExt}`;
            const blob = new Blob([uint8], { type: mime });
            validPhotos.push(createPhotoRecord(cleanEntryName, blob));
          } catch {
            invalidFiles.push({
              fileName: cleanEntryName,
              reason: `Failed to extract image from ${name}`,
            });
          }
        }
      } catch {
        invalidFiles.push({
          fileName: name,
          reason: 'Corrupted or unreadable ZIP archive',
        });
      }
      continue;
    }

    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      invalidFiles.push({
        fileName: name,
        reason: `Unsupported format (.${ext || 'none'}). Use JPG, JPEG, PNG, or WEBP.`,
      });
      continue;
    }

    if (file.size === 0) {
      invalidFiles.push({
        fileName: name,
        reason: 'File is empty (0 bytes)',
      });
      continue;
    }

    try {
      const slice = file.slice(0, 16);
      const headerBytes = new Uint8Array(await slice.arrayBuffer());
      if (!validateImageSignature(headerBytes, ext)) {
        invalidFiles.push({
          fileName: name,
          reason: `Corrupted or invalid ${ext.toUpperCase()} image file`,
        });
        continue;
      }
      validPhotos.push(createPhotoRecord(name, file));
    } catch {
      invalidFiles.push({
        fileName: name,
        reason: 'Could not read image file',
      });
    }
  }

  return { validPhotos, invalidFiles };
}

/**
 * Revokes object URLs to release browser memory when photos are removed or replaced.
 */
export function revokePhotoUrls(photos) {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  for (const photo of photos || []) {
    if (photo.objectUrl) {
      URL.revokeObjectURL(photo.objectUrl);
    }
  }
}

/**
 * Automatically matches photos to student records by comparing normalized
 * photo base filename against Student ID / Roll Number.
 * Never silently assigns ambiguous matches (e.g. two photos with the same base name).
 */
export function autoMatchPhotos(records, photos, { overwriteExisting = false } = {}) {
  const byBaseName = new Map();
  for (const photo of photos) {
    const key = photo.baseName.trim().toLowerCase();
    if (!key) continue;
    if (!byBaseName.has(key)) byBaseName.set(key, []);
    byBaseName.get(key).push(photo);
  }

  let matchedCount = 0;
  let ambiguousCount = 0;
  let unmatchedCount = 0;
  const ambiguousNotes = [];

  const updatedRecords = records.map((rec) => {
    if (!overwriteExisting && rec.photoId) {
      matchedCount++;
      return rec;
    }

    const idKey = String(rec.studentId || '').trim().toLowerCase();
    const candidates = idKey ? byBaseName.get(idKey) || [] : [];

    if (candidates.length === 1) {
      matchedCount++;
      return {
        ...rec,
        photoId: candidates[0].id,
        photoMatchMethod: 'auto',
      };
    }

    if (candidates.length > 1) {
      ambiguousCount++;
      ambiguousNotes.push(
        `Ambiguous match for "${rec.studentId}": ${candidates.length} photos share filename "${idKey}" (${candidates.map((c) => c.fileName).join(', ')})`
      );
      return {
        ...rec,
        photoId: overwriteExisting ? null : rec.photoId,
        photoMatchMethod: overwriteExisting ? null : rec.photoMatchMethod,
      };
    }

    unmatchedCount++;
    return {
      ...rec,
      photoId: overwriteExisting ? null : rec.photoId,
      photoMatchMethod: overwriteExisting ? null : rec.photoMatchMethod,
    };
  });

  return {
    updatedRecords,
    stats: { matchedCount, ambiguousCount, unmatchedCount },
    ambiguousNotes,
  };
}

/**
 * Parses an XLSX or CSV photo mapping spreadsheet and suggests Student ID & Photo Filename columns.
 */
export async function parsePhotoMappingSpreadsheet(file) {
  const parsed = await parseSpreadsheetFile(file);
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  const idAliases = ['studentid', 'id', 'rollno', 'rollnumber', 'roll', 'regno', 'empid'];
  const fileAliases = ['photofilename', 'photo', 'filename', 'image', 'imagename', 'picture', 'file'];

  const studentIdCol =
    parsed.headers.find((h) => idAliases.includes(norm(h))) ||
    parsed.headers.find((h) => idAliases.some((a) => a.length >= 4 && norm(h).includes(a))) ||
    '';

  const photoFileCol =
    parsed.headers.find((h) => h !== studentIdCol && fileAliases.includes(norm(h))) ||
    parsed.headers.find(
      (h) => h !== studentIdCol && fileAliases.some((a) => norm(h).includes(a))
    ) ||
    '';

  return {
    ...parsed,
    suggestedColumns: { studentIdCol, photoFileCol },
  };
}

/**
 * Applies a photo mapping sheet to student records.
 * Reports missing students, missing/ambiguous photo files, and existing assignments
 * that would be overwritten if overwriteExisting is false.
 */
export function applyExcelPhotoMapping(
  records,
  photos,
  mappingRows,
  { studentIdCol, photoFileCol, overwriteExisting = false }
) {
  if (!studentIdCol || !photoFileCol) {
    throw new Error('Both Student ID and Photo Filename columns must be selected.');
  }

  // Index photos by exact lowercase fileName and by baseName
  const byFileName = new Map();
  const byBaseName = new Map();
  for (const photo of photos) {
    const fnKey = photo.fileName.trim().toLowerCase();
    if (!byFileName.has(fnKey)) byFileName.set(fnKey, []);
    byFileName.get(fnKey).push(photo);

    const bnKey = photo.baseName.trim().toLowerCase();
    if (!byBaseName.has(bnKey)) byBaseName.set(bnKey, []);
    byBaseName.get(bnKey).push(photo);
  }

  const recordById = new Map();
  records.forEach((rec, idx) => {
    const key = String(rec.studentId || '').trim().toLowerCase();
    if (key) recordById.set(key, idx);
  });

  const nextRecords = [...records];
  const errors = [];
  let appliedCount = 0;
  let conflictOverwriteCount = 0;

  mappingRows.forEach((row, idx) => {
    const rowNum = idx + 2; // 1-indexed with header on row 1
    const rawId = String(row[studentIdCol] ?? '').trim();
    const rawPhoto = String(row[photoFileCol] ?? '').trim();

    if (!rawId && !rawPhoto) return;
    if (!rawId || !rawPhoto) {
      errors.push(`Row ${rowNum}: Missing Student ID or Photo Filename.`);
      return;
    }

    const recIndex = recordById.get(rawId.toLowerCase());
    if (recIndex === undefined) {
      errors.push(`Row ${rowNum}: Student ID "${rawId}" was not found in the imported dataset.`);
      return;
    }

    const photoKey = rawPhoto.split('/').pop().split('\\').pop().toLowerCase();
    let matches = byFileName.get(photoKey) || [];
    if (matches.length === 0 && !photoKey.includes('.')) {
      matches = byBaseName.get(photoKey) || [];
    }

    if (matches.length === 0) {
      errors.push(`Row ${rowNum}: Photo "${rawPhoto}" is not among the uploaded photographs.`);
      return;
    }

    if (matches.length > 1) {
      errors.push(`Row ${rowNum}: Multiple uploaded photos match "${rawPhoto}".`);
      return;
    }

    const targetRecord = nextRecords[recIndex];
    if (targetRecord.photoId && !overwriteExisting) {
      conflictOverwriteCount++;
      return;
    }

    nextRecords[recIndex] = {
      ...targetRecord,
      photoId: matches[0].id,
      photoMatchMethod: 'excel',
    };
    appliedCount++;
  });

  return {
    updatedRecords: nextRecords,
    appliedCount,
    conflictOverwriteCount,
    errors,
  };
}

/**
 * Computes full matching review metrics, unused photos, and duplicate photo assignments.
 */
export function computePhotoReview(records, photos, invalidFiles = []) {
  const photoMap = new Map(photos.map((p) => [p.id, p]));
  const assignedCountByPhotoId = new Map();
  const studentsByPhotoId = new Map();

  let matchedStudents = 0;
  let unmatchedStudents = 0;

  for (const rec of records) {
    if (rec.photoId && photoMap.has(rec.photoId)) {
      matchedStudents++;
      assignedCountByPhotoId.set(
        rec.photoId,
        (assignedCountByPhotoId.get(rec.photoId) || 0) + 1
      );
      if (!studentsByPhotoId.has(rec.photoId)) {
        studentsByPhotoId.set(rec.photoId, []);
      }
      studentsByPhotoId.get(rec.photoId).push(rec.studentId || rec.fullName);
    } else {
      unmatchedStudents++;
    }
  }

  const unusedPhotos = photos.filter((p) => !assignedCountByPhotoId.has(p.id));
  const duplicateAssignments = [];
  for (const [photoId, studentIds] of studentsByPhotoId.entries()) {
    if (studentIds.length > 1) {
      const photo = photoMap.get(photoId);
      duplicateAssignments.push({
        photoId,
        fileName: photo?.fileName || photoId,
        studentIds,
      });
    }
  }

  return {
    totalStudents: records.length,
    matchedStudents,
    unmatchedStudents,
    unusedPhotos,
    duplicateAssignments,
    invalidFiles,
    photoMap,
    assignedCountByPhotoId,
    canApprove:
      records.length > 0 &&
      unmatchedStudents === 0 &&
      duplicateAssignments.length === 0,
  };
}
