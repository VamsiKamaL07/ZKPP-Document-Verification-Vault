import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AdministrationPage } from './pages/AdministrationPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentSubmissionPage } from './pages/DocumentSubmissionPage';
import { VerificationPage } from './pages/VerificationPage';
import { fetchBackendHealth } from './services/apiClient';
import { HealthResponseData } from './types/api';

export const App: React.FC = () => {
  const [health, setHealth] = useState<HealthResponseData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBackendHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const apiOnline = loading && health === null && error === null ? null : health !== null;

  return (
    <BrowserRouter>
      <Layout apiOnline={apiOnline}>
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                health={health}
                loading={loading}
                error={error}
                onRefresh={() => void loadHealth()}
              />
            }
          />
          <Route path="/verification" element={<VerificationPage />} />
          <Route path="/documents" element={<DocumentSubmissionPage />} />
          <Route path="/admin" element={<AdministrationPage health={health} />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
};

export default App;
