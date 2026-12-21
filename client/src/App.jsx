import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Upload from './pages/Upload.jsx';
import ArtworkPage from './pages/ArtworkPage.jsx';
import AuditPage from './pages/AuditPage.jsx';

export default function App() {
  const { user, loading, bootError, retry, logout } = useAuth();
  if (loading) return <div className="center-screen muted">Loading…</div>;
  if (bootError) {
    return (
      <div className="center-screen">
        <div className="sheet stack narrow">
          <h2>Can't reach the server</h2>
          <p className="muted">{bootError} If the app has been idle, the server may still be starting; this can take up to a minute.</p>
          <div className="row gap">
            <button className="btn primary" onClick={retry}>Try again</button>
            <button className="btn quiet" onClick={logout}>Sign in as someone else</button>
          </div>
        </div>
      </div>
    );
  }
  if (!user) return <Login />;

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/artworks/:id" element={<ArtworkPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
