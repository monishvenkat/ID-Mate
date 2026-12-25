/**
 * IndexedDB storage for reusable ID card templates and default application settings.
 * Student records and photographs are intentionally NOT stored here to protect privacy.
 */

const DB_NAME = 'id_card_automation_db';
const DB_VERSION = 1;
const TEMPLATES_STORE = 'templates';
const SETTINGS_STORE = 'settings';

export const DEFAULT_SETTINGS = {
  id: 'preferences',
  cardWidthMm: 85.6,   // Standard CR80 width
  cardHeightMm: 53.98, // Standard CR80 height
  pageSize: 'A4',
  marginTopMm: 10,
  marginLeftMm: 10,
  cardSpacingMm: 5,
  defaultTemplateId: null,
};

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(TEMPLATES_STORE)) {
        db.createObjectStore(TEMPLATES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

/**
 * Validates and normalizes a template object before storing or after reading.
 */
export function normalizeTemplate(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid template data.');
  }

  const name = String(raw.name || '').trim();
  if (!name) {
    throw new Error('Template name is required.');
  }

  const widthMm = Number(raw.widthMm);
  const heightMm = Number(raw.heightMm);
  if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(heightMm) || heightMm <= 0) {
    throw new Error('Card width and height must be positive numbers.');
  }

  const now = new Date().toISOString();
  const isTwoSided = Boolean(raw.isTwoSided);

  return {
    id: raw.id || `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    unit: raw.unit === 'in' ? 'in' : 'mm',
    widthMm,
    heightMm,
    orientation: widthMm >= heightMm ? 'landscape' : 'portrait',
    isTwoSided,
    front: {
      background: raw.front?.background || null,
      elements: Array.isArray(raw.front?.elements) ? raw.front.elements : [],
    },
    back: isTwoSided
      ? {
          background: raw.back?.background || null,
          elements: Array.isArray(raw.back?.elements) ? raw.back.elements : [],
        }
      : { background: null, elements: [] },
    createdAt: raw.createdAt || now,
    updatedAt: now,
  };
}

export async function getAllTemplates() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readonly');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result || [])
        .map((item) => {
          try {
            return normalizeTemplate(item);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      resolve(list);
    };
    req.onerror = () => reject(req.error || new Error('Failed to read templates.'));
  });
}

export async function saveTemplate(template) {
  const normalized = normalizeTemplate(template);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readwrite');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.put(normalized);
    req.onsuccess = () => resolve(normalized);
    req.onerror = () => reject(req.error || new Error('Failed to save template.'));
  });
}

export async function deleteTemplate(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readwrite');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to delete template.'));
  });
}

export async function getSettings() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const store = tx.objectStore(SETTINGS_STORE);
    const req = store.get('preferences');
    req.onsuccess = () => resolve(req.result ? { ...DEFAULT_SETTINGS, ...req.result } : DEFAULT_SETTINGS);
    req.onerror = () => reject(req.error || new Error('Failed to load settings.'));
  });
}

export async function saveSettings(settings) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    const payload = { ...DEFAULT_SETTINGS, ...settings, id: 'preferences' };
    const req = store.put(payload);
    req.onsuccess = () => resolve(payload);
    req.onerror = () => reject(req.error || new Error('Failed to save settings.'));
  });
}
