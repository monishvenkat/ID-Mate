/**
 * Dedicated IndexedDB database for persistent ID card production jobs.
 * Kept separate from templateDb.js so saved templates and settings remain isolated.
 * Stores photo Blobs (never object URLs) and recreates object URLs on restore.
 */

const JOB_DB_NAME = 'id_card_jobs_db';
const JOB_DB_VERSION = 1;
const JOBS_STORE = 'jobs';

function openJobDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = indexedDB.open(JOB_DB_NAME, JOB_DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(JOBS_STORE)) {
        db.createObjectStore(JOBS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open jobs database.'));
  });
}

function mapStorageError(err, fallbackMessage) {
  if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
    return new Error(
      'Browser storage quota exceeded. Please delete unused jobs or clear old data to free space.'
    );
  }
  return err instanceof Error ? err : new Error(fallbackMessage);
}

/**
 * Strips non-persistent objectUrl fields before writing photo Blobs to IndexedDB.
 */
export function serializeJobForStorage(job) {
  if (!job || !job.id || !String(job.jobName || '').trim()) {
    throw new Error('Job ID and Job Name are required.');
  }

  const sanitizedPhotos = (job.photos || []).map((p) => ({
    id: p.id,
    fileName: p.fileName,
    baseName: p.baseName,
    ext: p.ext,
    size: p.size,
    blob: p.blob || null,
  }));

  return {
    id: job.id,
    jobName: String(job.jobName).trim(),
    activePage: job.activePage || 'import',
    status: job.status || 'in_progress',
    records: Array.isArray(job.records) ? job.records : [],
    importMeta: job.importMeta || null,
    columnMappings: job.columnMappings || {},
    photos: sanitizedPhotos,
    invalidPhotoFiles: Array.isArray(job.invalidPhotoFiles)
      ? job.invalidPhotoFiles
      : [],
    dataApproved: Boolean(job.dataApproved),
    photosApproved: Boolean(job.photosApproved),
    selectedTemplateId: job.selectedTemplateId || null,
    recentActivity: Array.isArray(job.recentActivity) ? job.recentActivity : [],
    stats: job.stats || { cardsGenerated: 0, pdfsExported: 0 },
    createdAt: job.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Recreates fresh object URLs from stored Blob data when restoring a job.
 */
export function hydrateJobFromStorage(storedJob) {
  if (!storedJob) return null;

  const hydratedPhotos = (storedJob.photos || []).map((p) => {
    const objectUrl =
      p.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(p.blob)
        : null;
    return {
      ...p,
      objectUrl,
    };
  });

  return {
    ...storedJob,
    photos: hydratedPhotos,
  };
}

export async function saveJobToDb(job) {
  const payload = serializeJobForStorage(job);
  const db = await openJobDatabase();

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(JOBS_STORE, 'readwrite');
      const store = tx.objectStore(JOBS_STORE);
      const req = store.put(payload);

      tx.oncomplete = () => resolve(payload);
      tx.onerror = () =>
        reject(mapStorageError(tx.error || req.error, 'Failed to save job.'));
      tx.onabort = () =>
        reject(mapStorageError(tx.error || req.error, 'Job save transaction aborted.'));
    } catch (err) {
      reject(mapStorageError(err, 'Failed to save job.'));
    }
  });
}

export async function getJobFromDb(jobId) {
  const db = await openJobDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOBS_STORE, 'readonly');
    const store = tx.objectStore(JOBS_STORE);
    const req = store.get(jobId);

    req.onsuccess = () => resolve(hydrateJobFromStorage(req.result || null));
    req.onerror = () =>
      reject(mapStorageError(req.error, 'Failed to load job from storage.'));
  });
}

export async function getAllJobsFromDb() {
  const db = await openJobDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOBS_STORE, 'readonly');
    const store = tx.objectStore(JOBS_STORE);
    const req = store.getAll();

    req.onsuccess = () => {
      const jobs = (req.result || []).sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || '')
      );
      resolve(jobs);
    };
    req.onerror = () =>
      reject(mapStorageError(req.error, 'Failed to list saved jobs.'));
  });
}

export async function deleteJobFromDb(jobId) {
  const db = await openJobDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOBS_STORE, 'readwrite');
    const store = tx.objectStore(JOBS_STORE);
    const req = store.delete(jobId);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(mapStorageError(tx.error || req.error, 'Failed to delete job.'));
  });
}
