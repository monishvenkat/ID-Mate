import { useState } from 'react';
import { JobProvider, useJob } from './context/JobContext';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import NewJobModal from './components/common/NewJobModal';
import Dashboard from './pages/Dashboard';
import DataImport from './pages/DataImport';
import PhotoMatching from './pages/PhotoMatching';
import TemplateLibrary from './pages/TemplateLibrary';
import ModulePlaceholder from './pages/ModulePlaceholder';

function AppShell() {
  const {
    activePage,
    isNewJobModalOpen,
    closeNewJobModal,
    createAndStartJob,
  } = useJob();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <Dashboard />;
      case 'import':
        return <DataImport />;
      case 'photos':
        return <PhotoMatching />;
      case 'templates':
        return <TemplateLibrary />;
      default:
        return <ModulePlaceholder pageId={activePage} />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMenu={() => setSidebarOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">{renderPage()}</div>
        </main>
      </div>

      <NewJobModal
        isOpen={isNewJobModalOpen}
        onClose={closeNewJobModal}
        onConfirm={createAndStartJob}
      />
    </div>
  );
}

export default function App() {
  return (
    <JobProvider>
      <AppShell />
    </JobProvider>
  );
}
