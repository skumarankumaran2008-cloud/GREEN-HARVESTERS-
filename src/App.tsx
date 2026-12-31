import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import {
  createFarmerProfile,
  createJobApplication,
  createJobPosting,
  createWorkerProfile,
  deleteJobAndApplications,
  subscribeApplicationsByFarmer,
  subscribeApplicationsByWorker,
  subscribeMyFarmerProfile,
  subscribeMyWorkerProfile,
  subscribePublicJobs,
  updateApplicationStatusInDb,
} from './data/firestoreService';
import { auth, googleProvider } from './firebase';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { FarmerPortalPage } from './pages/FarmerPortalPage';
import { HomePage } from './pages/HomePage';
import { WorkerPortalPage } from './pages/WorkerPortalPage';
import type { Application, ApplicationStatus, Farmer, Job, PageRoute, Worker } from './types';

function getPageFromHash(): PageRoute {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  if (hash === 'farmer' || hash === 'worker' || hash === 'admin') {
    return hash;
  }
  return 'home';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageRoute>(() => getPageFromHash());

  // Firebase Authentication readiness gate
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);

  // Live Firestore collections
  const [jobs, setJobs] = useState<Job[]>([]);
  const [farmerProfile, setFarmerProfile] = useState<Farmer | null>(null);
  const [workerProfile, setWorkerProfile] = useState<Worker | null>(null);
  const [farmerApplications, setFarmerApplications] = useState<Application[]>([]);
  const [workerApplications, setWorkerApplications] = useState<Application[]>([]);

  // Backend admin session token lives strictly in JS memory
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentPage(getPageFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Public non-PII job board listener (bounded with limit(50))
  useEffect(() => {
    const unsubscribe = subscribePublicJobs(
      (liveJobs) => setJobs(liveJobs),
      (err) => {
        console.error('Public jobs listener error:', err);
      },
    );
    return unsubscribe;
  }, []);

  // Signed-in user scoped listeners
  const uid = authUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setFarmerProfile(null);
      setWorkerProfile(null);
      setFarmerApplications([]);
      setWorkerApplications([]);
      return;
    }

    const unsubFarmer = subscribeMyFarmerProfile(
      uid,
      (profile) => setFarmerProfile(profile),
      (err) => console.error('Farmer profile listener error:', err),
    );
    const unsubWorker = subscribeMyWorkerProfile(
      uid,
      (profile) => setWorkerProfile(profile),
      (err) => console.error('Worker profile listener error:', err),
    );
    const unsubFarmerApps = subscribeApplicationsByFarmer(
      uid,
      (apps) => setFarmerApplications(apps),
      (err) => console.error('Farmer applications listener error:', err),
    );
    const unsubWorkerApps = subscribeApplicationsByWorker(
      uid,
      (apps) => setWorkerApplications(apps),
      (err) => console.error('Worker applications listener error:', err),
    );

    return () => {
      unsubFarmer();
      unsubWorker();
      unsubFarmerApps();
      unsubWorkerApps();
    };
  }, [authReady, uid]);

  const handleNavigate = useCallback((page: PageRoute) => {
    setCurrentPage(page);
    const targetHash = page === 'home' ? '' : `#${page}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    await signOut(auth);
  }, []);

  const handleRegisterFarmer = useCallback(
    async (input: {
      name: string;
      farmName: string;
      location: string;
      phone: string;
      email: string;
    }) => {
      if (!authUser) throw new Error('Sign in required');
      const created = await createFarmerProfile(authUser.uid, input);
      setFarmerProfile(created);
    },
    [authUser],
  );

  const handlePostJob = useCallback(
    async (input: {
      title: string;
      location: string;
      salary: number;
      workersNeeded: number;
      date: string;
    }) => {
      if (!farmerProfile) throw new Error('Farmer profile required');
      await createJobPosting(farmerProfile, input);
    },
    [farmerProfile],
  );

  const handleDeleteJob = useCallback(
    async (jobId: string) => {
      await deleteJobAndApplications(jobId, farmerApplications);
    },
    [farmerApplications],
  );

  const handleUpdateApplicationStatus = useCallback(
    async (appId: string, status: ApplicationStatus) => {
      await updateApplicationStatusInDb(appId, status);
    },
    [],
  );

  const handleRegisterWorker = useCallback(
    async (input: {
      name: string;
      skill: string;
      location: string;
      phone: string;
      email: string;
    }) => {
      if (!authUser) throw new Error('Sign in required');
      const created = await createWorkerProfile(authUser.uid, input);
      setWorkerProfile(created);
    },
    [authUser],
  );

  const handleApplyForJob = useCallback(
    async (job: Job) => {
      if (!workerProfile) throw new Error('Worker profile required');
      await createJobApplication(job, workerProfile);
    },
    [workerProfile],
  );

  const handleAdminAuthSuccess = useCallback((token: string, email: string) => {
    setAdminToken(token);
    setAdminEmail(email);
  }, []);

  const handleAdminLogout = useCallback(() => {
    setAdminToken(null);
    setAdminEmail(null);
  }, []);

  return (
    <ErrorBoundary>
      <Layout currentPage={currentPage} onNavigate={handleNavigate}>
        {currentPage === 'home' && <HomePage jobs={jobs} onNavigate={handleNavigate} />}
        {currentPage === 'farmer' && (
          <FarmerPortalPage
            authUser={authUser}
            farmerProfile={farmerProfile}
            jobs={jobs}
            applications={farmerApplications}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            onRegisterFarmer={handleRegisterFarmer}
            onPostJob={handlePostJob}
            onDeleteJob={handleDeleteJob}
            onUpdateApplicationStatus={handleUpdateApplicationStatus}
          />
        )}
        {currentPage === 'worker' && (
          <WorkerPortalPage
            authUser={authUser}
            workerProfile={workerProfile}
            jobs={jobs}
            applications={workerApplications}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            onRegisterWorker={handleRegisterWorker}
            onApply={handleApplyForJob}
          />
        )}
        {currentPage === 'admin' && (
          <AdminPanelPage
            authUser={authUser}
            adminToken={adminToken}
            adminEmail={adminEmail}
            onGoogleSignIn={handleGoogleSignIn}
            onAdminAuthSuccess={handleAdminAuthSuccess}
            onAdminLogout={handleAdminLogout}
          />
        )}
      </Layout>
    </ErrorBoundary>
  );
}
