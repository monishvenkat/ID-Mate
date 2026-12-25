import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getAllTemplates, getSettings, DEFAULT_SETTINGS } from '../db/templateDb';
import {
  saveJobToDb,
  getJobFromDb,
  getAllJobsFromDb,
  deleteJobFromDb,
} from '../db/jobDb';
import { revokePhotoUrls } from '../utils/photoMatcher';

const JobContext = createContext(null);

/**
 * Provides active job state, automatic IndexedDB persistence,
 * job resume/delete actions, and cached templates/settings.
 */
export function JobProvider({ children }) {
  const [activePage, setActivePage] = useState('dashboard');
  const [jobId, setJobId] = useState(null);
  const [jobName, setJobName] = useState('');
  const [jobCreatedAt, setJobCreatedAt] = useState(null);
  const [jobStatus, setJobStatus] = useState('in_progress');
  const [lastWorkflowPage, setLastWorkflowPage] = useState('import');

  const [importMeta, setImportMeta] = useState(null);
  const [records, setRecords] = useState([]);
  const [columnMappings, setColumnMappings] = useState({});
  const [dataApproved, setDataApproved] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [invalidPhotoFiles, setInvalidPhotoFiles] = useState([]);
  const [photosApproved, setPhotosApproved] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);

  const [templates, setTemplates] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [savedJobs, setSavedJobs] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [stats, setStats] = useState({
    cardsGenerated: 0,
    pdfsExported: 0,
  });

  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | error
  const [saveError, setSaveError] = useState('');
  const [isNewJobModalOpen, setIsNewJobModalOpen] = useState(false);

  // Skip autosave on the immediate render after loading/creating a job
  const skipNextAutosaveRef = useRef(false);
  const autosaveTimerRef = useRef(null);

  const refreshTemplates = useCallback(async () => {
    try {
      const saved = await getAllTemplates();
      setTemplates(saved);
    } catch (err) {
      console.error('Failed to load templates from IndexedDB:', err);
    }
  }, []);

  const refreshSavedJobs = useCallback(async () => {
    try {
      const list = await getAllJobsFromDb();
      setSavedJobs(list);
    } catch (err) {
      console.error('Failed to load saved jobs from IndexedDB:', err);
    }
  }, []);

  useEffect(() => {
    getAllTemplates()
      .then((saved) => setTemplates(saved))
      .catch((err) => console.error('Failed to load templates from IndexedDB:', err));

    getSettings()
      .then((loaded) => setSettings(loaded))
      .catch((err) => console.error('Failed to load settings from IndexedDB:', err));

    getAllJobsFromDb()
      .then((list) => setSavedJobs(list))
      .catch((err) => console.error('Failed to load saved jobs from IndexedDB:', err));
  }, []);

  // Track the most recent non-dashboard workflow step for resuming
  useEffect(() => {
    if (jobId && activePage !== 'dashboard' && activePage !== 'settings') {
      setLastWorkflowPage(activePage);
    }
  }, [jobId, activePage]);

  const addActivity = useCallback(
    (message, type = 'info', explicitJobName = null) => {
      const activeName = explicitJobName ?? jobName;
      const formattedMessage =
        activeName && !message.startsWith(`[${activeName}]`)
          ? `[${activeName}] ${message}`
          : message;

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobName: activeName || null,
        message: formattedMessage,
        type,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setRecentActivity((prev) => [entry, ...prev].slice(0, 20));
    },
    [jobName]
  );

  // Debounced autosave whenever active job state changes
  useEffect(() => {
    if (!jobId || !jobName) return;

    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    setSaveStatus('saving');
    setSaveError('');

    const workflowStep =
      activePage !== 'dashboard' && activePage !== 'settings'
        ? activePage
        : lastWorkflowPage;

    autosaveTimerRef.current = setTimeout(async () => {
      try {
        await saveJobToDb({
          id: jobId,
          jobName,
          activePage: workflowStep,
          status: jobStatus,
          records,
          importMeta,
          columnMappings,
          photos,
          invalidPhotoFiles,
          dataApproved,
          photosApproved,
          selectedTemplateId,
          recentActivity,
          stats,
          createdAt: jobCreatedAt,
        });
        setSaveStatus('saved');
        await refreshSavedJobs();
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err.message || 'Failed to save job.');
      }
    }, 400);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [
    jobId,
    jobName,
    jobCreatedAt,
    jobStatus,
    activePage,
    lastWorkflowPage,
    records,
    importMeta,
    columnMappings,
    photos,
    invalidPhotoFiles,
    dataApproved,
    photosApproved,
    selectedTemplateId,
    recentActivity,
    stats,
    refreshSavedJobs,
  ]);

  const openNewJobModal = useCallback(() => {
    setIsNewJobModalOpen(true);
  }, []);

  const closeNewJobModal = useCallback(() => {
    setIsNewJobModalOpen(false);
  }, []);

  const createAndStartJob = useCallback(
    async (name) => {
      const trimmed = String(name || '').trim();
      if (!trimmed) return;

      const newId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();
      const firstEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobName: trimmed,
        message: `[${trimmed}] Created new job.`,
        type: 'success',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setPhotos((prev) => {
        revokePhotoUrls(prev);
        return [];
      });

      skipNextAutosaveRef.current = true;
      setJobId(newId);
      setJobName(trimmed);
      setJobCreatedAt(createdAt);
      setJobStatus('in_progress');
      setLastWorkflowPage('import');
      setImportMeta(null);
      setRecords([]);
      setColumnMappings({});
      setDataApproved(false);
      setInvalidPhotoFiles([]);
      setPhotosApproved(false);
      setSelectedTemplateId(null);
      setStats({ cardsGenerated: 0, pdfsExported: 0 });
      setRecentActivity((prev) => [firstEntry, ...prev].slice(0, 20));
      setIsNewJobModalOpen(false);
      setActivePage('import');

      try {
        setSaveStatus('saving');
        await saveJobToDb({
          id: newId,
          jobName: trimmed,
          activePage: 'import',
          status: 'in_progress',
          records: [],
          importMeta: null,
          columnMappings: {},
          photos: [],
          invalidPhotoFiles: [],
          dataApproved: false,
          photosApproved: false,
          selectedTemplateId: null,
          recentActivity: [firstEntry],
          stats: { cardsGenerated: 0, pdfsExported: 0 },
          createdAt,
        });
        setSaveStatus('saved');
        await refreshSavedJobs();
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err.message || 'Failed to save new job.');
      }
    },
    [refreshSavedJobs]
  );

  const resumeJob = useCallback(async (targetJobId) => {
    try {
      const loaded = await getJobFromDb(targetJobId);
      if (!loaded) {
        throw new Error('Saved job could not be found.');
      }

      setPhotos((prev) => {
        revokePhotoUrls(prev);
        return loaded.photos || [];
      });

      skipNextAutosaveRef.current = true;
      setJobId(loaded.id);
      setJobName(loaded.jobName);
      setJobCreatedAt(loaded.createdAt);
      setJobStatus(loaded.status || 'in_progress');
      setImportMeta(loaded.importMeta || null);
      setRecords(loaded.records || []);
      setColumnMappings(loaded.columnMappings || {});
      setDataApproved(Boolean(loaded.dataApproved));
      setInvalidPhotoFiles(loaded.invalidPhotoFiles || []);
      setPhotosApproved(Boolean(loaded.photosApproved));
      setSelectedTemplateId(loaded.selectedTemplateId || null);
      setStats(loaded.stats || { cardsGenerated: 0, pdfsExported: 0 });
      setSaveStatus('saved');
      setSaveError('');

      const resumePage =
        loaded.activePage && loaded.activePage !== 'dashboard'
          ? loaded.activePage
          : 'import';
      setLastWorkflowPage(resumePage);
      setActivePage(resumePage);

      const resumeEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobName: loaded.jobName,
        message: `[${loaded.jobName}] Resumed job.`,
        type: 'info',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setRecentActivity((prev) => [resumeEntry, ...prev].slice(0, 20));
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err.message || 'Failed to resume job.');
    }
  }, []);

  const removeJob = useCallback(
    async (targetJobId) => {
      try {
        await deleteJobFromDb(targetJobId);
        if (jobId === targetJobId) {
          setPhotos((prev) => {
            revokePhotoUrls(prev);
            return [];
          });
          setJobId(null);
          setJobName('');
          setJobCreatedAt(null);
          setImportMeta(null);
          setRecords([]);
          setColumnMappings({});
          setDataApproved(false);
          setInvalidPhotoFiles([]);
          setPhotosApproved(false);
          setSelectedTemplateId(null);
          setSaveStatus('idle');
        }
        await refreshSavedJobs();
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err.message || 'Failed to delete job.');
      }
    },
    [jobId, refreshSavedJobs]
  );

  const value = {
    activePage,
    setActivePage,
    jobId,
    jobName,
    setJobName,
    jobStatus,
    setJobStatus,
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
    savedJobs,
    refreshSavedJobs,
    recentActivity,
    addActivity,
    stats,
    setStats,
    saveStatus,
    saveError,
    isNewJobModalOpen,
    openNewJobModal,
    closeNewJobModal,
    createAndStartJob,
    resumeJob,
    removeJob,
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
