import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Disc3, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useToast } from '../../contexts/ToastContext';
import { updatePageMeta } from '../../lib/formatters';

export default function AdminLoginPage() {
  const { admin, loading, login } = useAdminAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    updatePageMeta({ title: 'Administrator Sign In', noindex: true });
  }, []);

  if (!loading && admin) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Enter your administrator username and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(username.trim(), password);
      notify('Signed in to A$AP Sky Administration.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-app text-primary-app flex items-center justify-center p-4 studio-grid-bg">
      <div className="w-full max-w-md rounded-3xl bg-surface-app border border-strong-app p-7 sm:p-9 shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-violet-600/20 border border-violet-500/40 flex items-center justify-center">
            <Disc3 className="w-6 h-6 text-violet-400" />
          </div>
          <div>
            <div className="font-display font-extrabold text-xl">
              A$AP <span className="text-violet-500">SKY</span>
            </div>
            <div className="font-mono-tech text-[11px] uppercase tracking-widest text-muted-app">
              PRIVATE OPERATIONS CONSOLE
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app flex items-start gap-2.5 text-xs text-secondary-app">
          <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
          <span>
            Restricted access. All login attempts and administrative operations are recorded in audit logs.
          </span>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Username</label>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Administrator username"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Verifying Credentials...' : 'Enter Operations Console'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
