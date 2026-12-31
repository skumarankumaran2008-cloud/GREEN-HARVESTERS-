import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Database,
  FolderOpen,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import {
  deleteApplicationRecord,
  deleteFarmerRecord,
  deleteJobAndApplications,
  deleteWorkerRecord,
  isVerifiedAdminEmail,
  loadAllAdminData,
  seedSampleDataOnce,
} from '../data/firestoreService';
import type { AdminTab, AlertState, Application, Farmer, Job, Worker } from '../types';

interface AdminPanelPageProps {
  authUser: FirebaseUser | null;
  adminToken: string | null;
  adminEmail: string | null;
  onGoogleSignIn: () => Promise<void>;
  onAdminAuthSuccess: (token: string, email: string) => void;
  onAdminLogout: () => void;
}

const ADMIN_TABS: { id: AdminTab; label: string }[] = [
  { id: 'farmers', label: 'Manage Farmers' },
  { id: 'workers', label: 'Manage Workers' },
  { id: 'jobs', label: 'Manage Jobs' },
  { id: 'applications', label: 'Manage Applications' },
];

export function AdminPanelPage({
  authUser,
  adminToken,
  adminEmail,
  onGoogleSignIn,
  onAdminAuthSuccess,
  onAdminLogout,
}: AdminPanelPageProps) {
  const [authChecking, setAuthChecking] = useState(true);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const justAuthenticatedTokenRef = useRef<string | null>(null);

  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  const [activeTab, setActiveTab] = useState<AdminTab>('farmers');
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ type: AdminTab; id: string } | null>(null);

  // Admin login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginErrors, setLoginErrors] = useState<{ email?: boolean; pass?: boolean }>({});

  // One-time initial setup form state (shown only when no server credentials exist yet)
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPass, setSetupPass] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupErrors, setSetupErrors] = useState<{
    email?: boolean;
    pass?: boolean;
    confirm?: boolean;
  }>({});

  const isFirebaseAdmin = isVerifiedAdminEmail(authUser?.email, authUser?.emailVerified);

  const refreshAdminRecords = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    setDataLoading(true);
    try {
      const snapshot = await loadAllAdminData();
      setFarmers(snapshot.farmers);
      setWorkers(snapshot.workers);
      setJobs(snapshot.jobs);
      setApplications(snapshot.applications);
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not load database records. Confirm you are signed in with the admin Google account.',
      });
    } finally {
      setDataLoading(false);
    }
  }, [isFirebaseAdmin]);

  // Verify admin configuration and active Bearer token with Express backend
  useEffect(() => {
    if (adminToken && justAuthenticatedTokenRef.current === adminToken) {
      setIsAuthenticated(true);
      setAuthChecking(false);
      return;
    }

    let cancelled = false;

    async function checkStatus() {
      setAuthChecking(true);
      try {
        const headers: Record<string, string> = {};
        if (adminToken) {
          headers.Authorization = `Bearer ${adminToken}`;
        }
        const res = await fetch('/api/admin/status', { headers });
        if (!res.ok) {
          throw new Error('Unable to verify admin status.');
        }
        const result = (await res.json()) as {
          configured: boolean;
          authenticated: boolean;
          adminEmail?: string;
        };
        if (cancelled) return;

        setIsConfigured(Boolean(result.configured));
        if (result.authenticated && adminToken) {
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
          if (adminToken) {
            onAdminLogout();
          }
        }
      } catch {
        if (!cancelled) {
          setIsAuthenticated(false);
          setAlert({
            type: 'error',
            message: 'Unable to reach authentication server. Please try again.',
          });
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    }

    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, [adminToken, onAdminLogout]);

  // Load Firestore data once both backend session and verified admin Google Auth are active
  useEffect(() => {
    if (isAuthenticated && isFirebaseAdmin) {
      void refreshAdminRecords();
    }
  }, [isAuthenticated, isFirebaseAdmin, refreshAdminRecords]);

  const authorizeProtectedAction = async (
    action: 'delete_record' | 'reset_sample_data',
  ): Promise<boolean> => {
    if (!adminToken) {
      setIsAuthenticated(false);
      onAdminLogout();
      return false;
    }

    try {
      const res = await fetch('/api/admin/authorize-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ action }),
      });

      if (res.status === 401) {
        setIsAuthenticated(false);
        onAdminLogout();
        setAlert({
          type: 'error',
          message: 'Your admin session has expired. Please sign in again.',
        });
        return false;
      }

      if (!res.ok) {
        setAlert({ type: 'error', message: 'Action could not be authorized.' });
        return false;
      }

      return true;
    } catch {
      setAlert({ type: 'error', message: 'Unable to verify authorization with the server.' });
      return false;
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = loginEmail.trim();
    const emailInvalid = trimmedEmail.length === 0;
    const passInvalid = loginPass.length === 0;
    setLoginErrors({ email: emailInvalid, pass: passInvalid });

    if (emailInvalid || passInvalid) {
      setAlert({ type: 'error', message: 'Invalid Admin Credentials' });
      return;
    }

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password: loginPass }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        token?: string;
        adminEmail?: string;
        error?: string;
      };

      if (!res.ok || !body.token || !body.adminEmail) {
        setAlert({
          type: 'error',
          message: body.error || 'Invalid Admin Credentials',
        });
        setLoginPass('');
        return;
      }

      justAuthenticatedTokenRef.current = body.token;
      setLoginEmail('');
      setLoginPass('');
      setLoginErrors({});
      setIsAuthenticated(true);
      setIsConfigured(true);
      onAdminAuthSuccess(body.token, body.adminEmail);
      setAlert({ type: 'success', message: 'Signed in to Admin Panel.' });
    } catch {
      setAlert({ type: 'error', message: 'Unable to connect to authentication server.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = setupEmail.trim();
    const errors = {
      email: trimmedEmail.length < 3,
      pass: setupPass.length < 8,
      confirm: setupPass !== setupConfirm,
    };
    setSetupErrors(errors);

    if (errors.email || errors.pass || errors.confirm) {
      setAlert({
        type: 'error',
        message: 'Please fix the highlighted fields to set up your admin account.',
      });
      return;
    }

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password: setupPass,
          confirmPassword: setupConfirm,
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        token?: string;
        adminEmail?: string;
        error?: string;
      };

      if (!res.ok || !body.token || !body.adminEmail) {
        if (res.status === 409) {
          setIsConfigured(true);
        }
        setAlert({ type: 'error', message: body.error || 'Could not complete admin setup.' });
        return;
      }

      justAuthenticatedTokenRef.current = body.token;
      setSetupEmail('');
      setSetupPass('');
      setSetupConfirm('');
      setSetupErrors({});
      setIsConfigured(true);
      setIsAuthenticated(true);
      onAdminAuthSuccess(body.token, body.adminEmail);
      setAlert({
        type: 'success',
        message: 'Admin account configured securely. You are now signed in.',
      });
    } catch {
      setAlert({ type: 'error', message: 'Unable to connect to authentication server.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutClick = async () => {
    const tokenToRevoke = adminToken;
    justAuthenticatedTokenRef.current = null;
    setIsAuthenticated(false);
    setFarmers([]);
    setWorkers([]);
    setJobs([]);
    setApplications([]);
    setPendingDelete(null);
    setActiveTab('farmers');
    setLoginEmail('');
    setLoginPass('');
    onAdminLogout();
    setAlert({ type: 'success', message: 'You have been logged out securely.' });

    if (tokenToRevoke) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Local in-memory session is already cleared
      }
    }
  };

  const handleSeedData = async () => {
    if (!authUser || !isFirebaseAdmin) return;
    const allowed = await authorizeProtectedAction('reset_sample_data');
    if (!allowed) return;

    setDataLoading(true);
    try {
      const seeded = await seedSampleDataOnce(authUser.uid);
      await refreshAdminRecords();
      setAlert({
        type: 'success',
        message: seeded
          ? 'Sample records saved to Firestore database.'
          : 'Sample data was already initialized in Firestore.',
      });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not seed sample records into Firestore.',
      });
    } finally {
      setDataLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target || !isFirebaseAdmin) return;

    const allowed = await authorizeProtectedAction('delete_record');
    if (!allowed) return;

    setDataLoading(true);
    try {
      if (target.type === 'farmers') {
        await deleteFarmerRecord(target.id);
      } else if (target.type === 'workers') {
        await deleteWorkerRecord(target.id);
      } else if (target.type === 'jobs') {
        await deleteJobAndApplications(target.id, applications);
      } else {
        await deleteApplicationRecord(target.id);
      }
      await refreshAdminRecords();
      setAlert({ type: 'success', message: 'Record deleted from database.' });
    } catch {
      setAlert({ type: 'error', message: 'Could not delete the record from Firestore.' });
    } finally {
      setDataLoading(false);
    }
  };

  const renderEmptyState = (label: string) => (
    <div className="p-8 text-center flex flex-col items-center gap-2">
      <FolderOpen className="w-9 h-9 text-on-surface-variant" aria-hidden="true" />
      <p className="font-title text-title-lg text-on-surface">No {label} found</p>
      <p className="font-body text-body-md text-on-surface-variant">
        Click &ldquo;Seed Sample Data&rdquo; above to add initial demo records to Firestore.
      </p>
    </div>
  );

  // Strict route guard: show only verification spinner, setup form, or login form when not authenticated
  if (authChecking) {
    return (
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
        <div className="text-center flex flex-col items-center gap-3">
          <Lock className="w-8 h-8 text-primary" aria-hidden="true" />
          <p className="font-body text-body-md text-on-surface-variant">
            Checking admin access...
          </p>
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-12">
        <div className="max-w-md mx-auto">
          <AlertBanner alert={alert} onDismiss={() => setAlert(null)} />

          {!isConfigured ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-[10px] bg-secondary-container text-primary shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="font-headline text-headline-md text-on-surface">
                    Admin Account Setup
                  </h1>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Set the authorized admin credentials to protect the dashboard.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleSetupSubmit(e)} noValidate className="flex flex-col gap-4 mt-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Admin Email</span>
                  <input
                    type="text"
                    autoComplete="username"
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="Enter admin email or username"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {setupErrors.email && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter an admin email or username (at least 3 characters).
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">
                    Create Password
                  </span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={setupPass}
                    onChange={(e) => setSetupPass(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {setupErrors.pass && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Password must be at least 8 characters long.
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">
                    Confirm Password
                  </span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {setupErrors.confirm && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Passwords do not match.
                    </span>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Saving...' : 'Save Admin Credentials & Sign In'}
                </button>
              </form>
            </section>
          ) : (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-[10px] bg-secondary-container text-primary shrink-0">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="font-headline text-headline-md text-on-surface">Admin Login</h1>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Authorized administrator access only.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleLoginSubmit(e)} noValidate className="flex flex-col gap-4 mt-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Admin Email</span>
                  <input
                    type="text"
                    autoComplete="username"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Enter admin email"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {loginErrors.email && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your admin email.
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Password</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {loginErrors.pass && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your password.
                    </span>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Verifying...' : 'Sign In as Admin'}
                </button>
              </form>
            </section>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Admin Panel</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Signed in as {adminEmail || 'Administrator'} · Manage registered farmers, workers, job
            postings, and applications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isFirebaseAdmin && (
            <button
              type="button"
              disabled={dataLoading}
              onClick={() => void handleSeedData()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Seed Sample Data</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLogoutClick()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity cursor-pointer"
          >
            <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      <AlertBanner alert={alert} onDismiss={() => setAlert(null)} />

      {/* Require verified admin Google account to unlock Firestore database read/write */}
      {!isFirebaseAdmin ? (
        <section className="max-w-lg mx-auto bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
            <Database className="w-6 h-6" aria-hidden="true" />
          </span>
          <h2 className="font-headline text-headline-md text-on-surface">
            Connect Admin Database
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Sign in with your authorized Google account to load and manage Cloud Firestore records
            securely.
          </p>
          <button
            type="button"
            onClick={() => void onGoogleSignIn()}
            className="px-6 py-3 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors cursor-pointer"
          >
            Connect with Google
          </button>
        </section>
      ) : (
        /* Admin Dashboard */
        <div className="flex flex-col gap-8">
          {/* Summary Metrics */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 shadow-sm">
              <span className="font-label text-label-sm text-on-surface-variant">Farmers</span>
              <p className="font-display text-display-lg text-primary tabular-nums mt-1">
                {farmers.length}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 shadow-sm">
              <span className="font-label text-label-sm text-on-surface-variant">Workers</span>
              <p className="font-display text-display-lg text-primary tabular-nums mt-1">
                {workers.length}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 shadow-sm">
              <span className="font-label text-label-sm text-on-surface-variant">
                Job Postings
              </span>
              <p className="font-display text-display-lg text-primary tabular-nums mt-1">
                {jobs.length}
              </p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 shadow-sm">
              <span className="font-label text-label-sm text-on-surface-variant">
                Applications
              </span>
              <p className="font-display text-display-lg text-primary tabular-nums mt-1">
                {applications.length}
              </p>
            </article>
          </section>

          {/* Management Tabs */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-3" role="tablist">
              {ADMIN_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2 rounded-[10px] font-label text-label-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto shadow-sm">
              {dataLoading ? (
                <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
                  Loading records from Firestore...
                </div>
              ) : (
                <>
                  {activeTab === 'farmers' &&
                    (farmers.length === 0 ? (
                      renderEmptyState('farmers')
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              ID
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Farmer &amp; Farm
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Location
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Phone
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase text-right"
                            >
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {farmers.map((f) => (
                            <tr key={f.id}>
                              <td className="px-5 py-4 font-mono text-mono-md text-on-surface-variant">
                                {f.id}
                              </td>
                              <td className="px-5 py-4">
                                <div className="font-body text-body-md font-bold text-on-surface">
                                  {f.name}
                                </div>
                                <div className="font-body text-body-md text-on-surface-variant">
                                  {f.farmName}
                                </div>
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                                {f.location}
                              </td>
                              <td className="px-5 py-4 font-mono text-mono-md text-on-surface-variant">
                                {f.phone || '—'}
                              </td>
                              <td className="px-5 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete({ type: 'farmers', id: f.id })}
                                  className="px-3.5 py-1.5 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}

                  {activeTab === 'workers' &&
                    (workers.length === 0 ? (
                      renderEmptyState('workers')
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              ID
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Worker &amp; Skill
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Location
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Phone
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase text-right"
                            >
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {workers.map((w) => (
                            <tr key={w.id}>
                              <td className="px-5 py-4 font-mono text-mono-md text-on-surface-variant">
                                {w.id}
                              </td>
                              <td className="px-5 py-4">
                                <div className="font-body text-body-md font-bold text-on-surface">
                                  {w.name}
                                </div>
                                <div className="font-body text-body-md text-on-surface-variant">
                                  {w.skill}
                                </div>
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                                {w.location}
                              </td>
                              <td className="px-5 py-4 font-mono text-mono-md text-on-surface-variant">
                                {w.phone || '—'}
                              </td>
                              <td className="px-5 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete({ type: 'workers', id: w.id })}
                                  className="px-3.5 py-1.5 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}

                  {activeTab === 'jobs' &&
                    (jobs.length === 0 ? (
                      renderEmptyState('job postings')
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Job Title
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Location
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Daily Pay
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Workers
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase text-right"
                            >
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {jobs.map((j) => (
                            <tr key={j.id}>
                              <td className="px-5 py-4">
                                <div className="font-body text-body-md font-bold text-on-surface">
                                  {j.title}
                                </div>
                                <div className="font-body text-body-md text-on-surface-variant">
                                  {j.farmerName}
                                </div>
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                                {j.location}
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant tabular-nums">
                                ₹{j.salary}
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant tabular-nums">
                                {j.workersNeeded}
                              </td>
                              <td className="px-5 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete({ type: 'jobs', id: j.id })}
                                  className="px-3.5 py-1.5 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}

                  {activeTab === 'applications' &&
                    (applications.length === 0 ? (
                      renderEmptyState('applications')
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Worker
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Job Title
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase"
                            >
                              Status
                            </th>
                            <th
                              scope="col"
                              className="px-5 py-3.5 font-label text-label-sm text-on-surface-variant uppercase text-right"
                            >
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {applications.map((a) => (
                            <tr key={a.id}>
                              <td className="px-5 py-4 font-body text-body-md font-bold text-on-surface">
                                {a.workerName}
                              </td>
                              <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                                {a.jobTitle}
                              </td>
                              <td className="px-5 py-4">
                                <StatusBadge status={a.status} />
                              </td>
                              <td className="px-5 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDelete({ type: 'applications', id: a.id })
                                  }
                                  className="px-3.5 py-1.5 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Confirm Delete"
        description="Are you sure you want to remove this record from the database? This action cannot be undone."
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </main>
  );
}
