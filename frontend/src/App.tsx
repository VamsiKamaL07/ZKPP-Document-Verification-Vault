import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { VaultProvider } from './context/VaultContext';
import { AdministrationPage } from './pages/AdministrationPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentSubmissionPage } from './pages/DocumentSubmissionPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { VerificationPage } from './pages/VerificationPage';
import { VerificationStatusPage } from './pages/VerificationStatusPage';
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
    <VaultProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage apiOnline={apiOnline} />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/dashboard"
            element={
              <Layout apiOnline={apiOnline}>
                <DashboardPage
                  health={health}
                  loading={loading}
                  error={error}
                  onRefresh={() => void loadHealth()}
                />
              </Layout>
            }
          />
          <Route
            path="/documents"
            element={
              <Layout apiOnline={apiOnline}>
                <DocumentSubmissionPage />
              </Layout>
            }
          />
          <Route
            path="/verification-status"
            element={
              <Layout apiOnline={apiOnline}>
                <VerificationStatusPage />
              </Layout>
            }
          />
          <Route
            path="/verification"
            element={
              <Layout apiOnline={apiOnline}>
                <VerificationPage />
              </Layout>
            }
          />
          <Route
            path="/admin"
            element={
              <Layout apiOnline={apiOnline}>
                <AdministrationPage health={health} />
              </Layout>
            }
          />
          <Route
            path="/profile"
            element={
              <Layout apiOnline={apiOnline}>
                <ProfilePage />
              </Layout>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </VaultProvider>
  );
};

export default App;
