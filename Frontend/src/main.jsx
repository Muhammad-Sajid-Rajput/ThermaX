import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import App from './App.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';
import UserLocationInit from './components/layout/UserLocationInit.jsx';
import './index.css';
import {
  installBlankRootWatchdog,
  installChunkRecoveryListeners,
  scheduleChunkGuardClear,
  stripFreshParam,
} from './utils/chunkRecovery.js';

// A deploy replaces hashed lazy-route chunks; a tab holding the old
// index.html then fails its dynamic import. Navigate to a
// cache-busting URL for fresh hashes instead of landing on the error
// boundary or a blank page, then clean the parameter back off.
stripFreshParam();
installChunkRecoveryListeners();
installBlankRootWatchdog();
scheduleChunkGuardClear();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <UserLocationInit />
      <App />
      <Toaster
        position="top-right"
        containerClassName="no-print"
        toastOptions={{
          style: {
            borderRadius: '18px',
            background: '#ffffff',
            color: '#1f2937',
            border: '1px solid #e5e7eb',
            boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)',
          },
        }}
      />
    </BrowserRouter>
    </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
