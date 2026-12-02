import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { ScanProvider } from './context/ScanContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Scanner from './pages/Scanner';
import Transactions from './pages/Transactions';
import Sweeper from './pages/Sweeper';
import Permissions from './pages/Permissions';
import Resources from './pages/Resources';
import Risk from './pages/Risk';
import Rescue from './pages/Rescue';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <ScanProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/scanner" element={<Scanner />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/sweeper" element={<Sweeper />} />
            <Route path="/permissions" element={<Permissions />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/risk" element={<Risk />} />
            <Route path="/rescue" element={<Rescue />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </Layout>
      </ScanProvider>
    </HashRouter>
  </React.StrictMode>
);