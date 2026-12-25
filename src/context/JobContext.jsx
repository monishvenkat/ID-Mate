import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getAllTemplates, getSettings, DEFAULT_SETTINGS } from '../db/templateDb';
import { revokePhotoUrls } from '../utils/photoMatcher';

const JobContext = createContext(null);

/**
 * Provides in-memory state for the active ID card production job,
 * plus cached templates and settings loaded from IndexedDB.
 */
export function JobProvider({ children }) {
  const [activePage, setActivePage] = useState('dashboard');
  const [jobName, setJobName] = useState('');
  const [importMeta, setImportMeta] = useState(null); // { fileName, headers, rawRows, customColumns }
  const [records, setRecords] = useState([]);
  const [columnMappings, setColumnMappings] = useState({});
  const [dataApproved, setDataApproved] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [invalidPhotoFiles, setInvalidPhotoFiles] = useState([]);
  const [photosApproved, setPhotosApproved] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [recentActivity, setRecentActivity] = useState([]);
  const [stats, setStats] = useState({
    cardsGenerated: 0,
    pdfsExported: 0,
  });

  const refreshTemplates = useCallback(async () => {
    try {
      const saved = await getAllTemplates();
      setTemplates(saved);
    } catch (err) {
      console.error('Failed to load templates from IndexedDB:', err);
    }
  }, []);

  useEffect(() => {
    getAllTemplates()
      .then((saved) => setTemplates(saved))
      .catch((err) => console.error('Failed to load templates from IndexedDB:', err));

    getSettings()
      .then((loaded) => setSettings(loaded))
      .catch((err) => console.error('Failed to load settings from IndexedDB:', err));
  }, []);

  const addActivity = useCallback((message, type = 'info') => {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      type,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setRecentActivity((prev) => [entry, ...prev].slice(0, 15));
  }, []);

  const startNewJob = useCallback((name = '') => {
    const trimmed = name.trim() || `Job ${new Date().toLocaleDateString()}`;
    setJobName(trimmed);
    setImportMeta(null);
    setRecords([]);
    setColumnMappings({});
    setDataApproved(false);
    setPhotos((prev) => {
      revokePhotoUrls(prev);
      return [];
    });
    setInvalidPhotoFiles([]);
    setPhotosApproved(false);
    addActivity(`Started new job: ${trimmed}`, 'success');
    setActivePage('import');
  }, [addActivity]);

  const value = {
    activePage,
    setActivePage,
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
    photos,
    setPhotos,
    invalidPhotoFiles,
    setInvalidPhotoFiles,
    photosApproved,
    setPhotosApproved,
    selectedTemplateId,
    setSelectedTemplateId,
    templates,
    refreshTemplates,
    settings,
    setSettings,
    recentActivity,
    addActivity,
    stats,
    setStats,
    startNewJob,
  };

  return <JobContext.Provider value={value}>{children}</JobContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useJob() {
  const ctx = useContext(JobContext);
  if (!ctx) {
    throw new Error('useJob must be used within a JobProvider');
  }
  return ctx;
}
