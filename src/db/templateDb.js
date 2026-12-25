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
    request.onerror = () => reject(request.error);
  });
}

export async function getAllTemplates() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readonly');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTemplate(template) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readwrite');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.put(template);
    req.onsuccess = () => resolve(template);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteTemplate(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATES_STORE, 'readwrite');
    const store = tx.objectStore(TEMPLATES_STORE);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getSettings() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const store = tx.objectStore(SETTINGS_STORE);
    const req = store.get('preferences');
    req.onsuccess = () => resolve(req.result ? { ...DEFAULT_SETTINGS, ...req.result } : DEFAULT_SETTINGS);
    req.onerror = () => reject(req.error);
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
    req.onerror = () => reject(req.error);
  });
}
