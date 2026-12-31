import { useState, type FormEvent } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Inbox,
  IndianRupee,
  LogOut,
  MapPin,
  PlusCircle,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { FIELD_LIMITS, formatDate } from '../data/firestoreService';
import type { AlertState, Application, ApplicationStatus, Farmer, Job } from '../types';

interface FarmerPortalPageProps {
  authUser: FirebaseUser | null;
  farmerProfile: Farmer | null;
  jobs: Job[];
  applications: Application[];
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onRegisterFarmer: (farmer: {
    name: string;
    farmName: string;
    location: string;
    phone: string;
    email: string;
  }) => Promise<void>;
  onPostJob: (job: {
    title: string;
    location: string;
    salary: number;
    workersNeeded: number;
    date: string;
  }) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onUpdateApplicationStatus: (appId: string, status: ApplicationStatus) => Promise<void>;
}

export function FarmerPortalPage({
  authUser,
  farmerProfile,
  jobs,
  applications,
  onGoogleSignIn,
  onGoogleSignOut,
  onRegisterFarmer,
  onPostJob,
  onDeleteJob,
  onUpdateApplicationStatus,
}: FarmerPortalPageProps) {
  const [showAuth, setShowAuth] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [pendingDeleteJobId, setPendingDeleteJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regFarm, setRegFarm] = useState('');
  const [regLoc, setRegLoc] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regErrors, setRegErrors] = useState<{
    name?: boolean;
    farm?: boolean;
    loc?: boolean;
    phone?: boolean;
    email?: boolean;
  }>({});

  // Post job form state
  const [jobTitle, setJobTitle] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobSalary, setJobSalary] = useState('');
  const [jobWorkers, setJobWorkers] = useState('');
  const [jobDate, setJobDate] = useState('');
  const [jobErrors, setJobErrors] = useState<{
    title?: boolean;
    location?: boolean;
    salary?: boolean;
    workers?: boolean;
    date?: boolean;
  }>({});

  const myJobs = authUser ? jobs.filter((j) => j.farmerOwnerId === authUser.uid) : [];
  const acceptedCount = applications.filter((a) => a.status === 'Accepted').length;

  const handleSignInClick = async () => {
    setBusy(true);
    setAlert(null);
    try {
      await onGoogleSignIn();
      setAlert({ type: 'success', message: 'Signed in with Google successfully!' });
    } catch {
      setAlert({
        type: 'error',
        message: 'Google Sign-In was cancelled or blocked. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setAlert({ type: 'error', message: 'Please sign in with Google first.' });
      return;
    }

    const errors = {
      name: !regName.trim() || regName.trim().length > FIELD_LIMITS.NAME_MAX,
      farm: !regFarm.trim() || regFarm.trim().length > FIELD_LIMITS.FARM_NAME_MAX,
      loc: !regLoc.trim() || regLoc.trim().length > FIELD_LIMITS.LOCATION_MAX,
      phone: !FIELD_LIMITS.PHONE_REGEX.test(regPhone.trim()),
      email: regEmail.trim().indexOf('@') <= 0,
    };
    setRegErrors(errors);

    if (errors.name || errors.farm || errors.loc || errors.phone || errors.email) {
      setAlert({
        type: 'error',
        message: 'Please check all registration fields and try again.',
      });
      return;
    }

    setBusy(true);
    try {
      await onRegisterFarmer({
        name: regName.trim(),
        farmName: regFarm.trim(),
        location: regLoc.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim(),
      });
      setRegName('');
      setRegFarm('');
      setRegLoc('');
      setRegPhone('');
      setRegEmail('');
      setShowAuth(false);
      setAlert({ type: 'success', message: 'Farmer account saved to database successfully!' });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not save your farmer profile. Please check your connection and try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePostJobSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setShowAuth(true);
      setAlert({ type: 'error', message: 'Please sign in with Google to post a farm job.' });
      return;
    }
    if (!farmerProfile) {
      setShowAuth(true);
      setAlert({
        type: 'error',
        message: 'Please register your farm profile first before posting a job.',
      });
      return;
    }

    const parsedSalary = parseInt(jobSalary, 10);
    const parsedWorkers = parseInt(jobWorkers, 10);

    const errors = {
      title: !jobTitle.trim() || jobTitle.trim().length > FIELD_LIMITS.JOB_TITLE_MAX,
      location: !jobLocation.trim() || jobLocation.trim().length > FIELD_LIMITS.LOCATION_MAX,
      salary:
        Number.isNaN(parsedSalary) ||
        parsedSalary < FIELD_LIMITS.SALARY_MIN ||
        parsedSalary > FIELD_LIMITS.SALARY_MAX,
      workers:
        Number.isNaN(parsedWorkers) ||
        parsedWorkers < FIELD_LIMITS.WORKERS_MIN ||
        parsedWorkers > FIELD_LIMITS.WORKERS_MAX,
      date: !FIELD_LIMITS.DATE_REGEX.test(jobDate),
    };
    setJobErrors(errors);

    if (errors.title || errors.location || errors.salary || errors.workers || errors.date) {
      setAlert({
        type: 'error',
        message: 'Please fill in all job posting fields correctly.',
      });
      return;
    }

    const title = jobTitle.trim();
    setBusy(true);
    try {
      await onPostJob({
        title,
        location: jobLocation.trim(),
        salary: parsedSalary,
        workersNeeded: parsedWorkers,
        date: jobDate,
      });
      setJobTitle('');
      setJobLocation('');
      setJobSalary('');
      setJobWorkers('');
      setJobDate('');
      setAlert({
        type: 'success',
        message: `Job "${title}" posted to database! Workers can now apply.`,
      });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not post the job right now. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    const jobId = pendingDeleteJobId;
    setPendingDeleteJobId(null);
    if (!jobId) return;
    setBusy(true);
    try {
      await onDeleteJob(jobId);
      setAlert({ type: 'success', message: 'Job posting deleted from database.' });
    } catch {
      setAlert({ type: 'error', message: 'Could not delete the job posting.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (appId: string, status: ApplicationStatus) => {
    setBusy(true);
    try {
      await onUpdateApplicationStatus(appId, status);
      setAlert({ type: 'success', message: `Application marked as ${status}.` });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not update application status. Finalized decisions cannot be changed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const showRegistrationView = showAuth || !authUser || !farmerProfile;

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-10">
      {/* Page Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Farmer Portal</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {farmerProfile
              ? `Signed in as ${farmerProfile.name} (${farmerProfile.farmName})`
              : authUser
                ? `Signed in as ${authUser.email ?? 'Farmer'} · Complete your farm profile`
                : 'Sign in with Google to register your farm and post jobs'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {authUser && farmerProfile && (
            <button
              type="button"
              onClick={() => setShowAuth((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              <User className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>{showAuth ? 'Back to Dashboard' : 'New Farm Profile'}</span>
            </button>
          )}
          {authUser && (
            <button
              type="button"
              onClick={() => void onGoogleSignOut()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Global Feedback Alert Banner */}
      <AlertBanner alert={alert} onDismiss={() => setAlert(null)} />

      {/* SECTION A: Google Sign-In & Farmer Registration */}
      {showRegistrationView ? (
        <section className="max-w-xl mx-auto bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm mb-10">
          {!authUser ? (
            <div className="flex flex-col items-center text-center gap-5 py-4">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
                <User className="w-6 h-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface mb-1">
                  Farmer Sign In
                </h2>
                <p className="font-body text-body-md text-on-surface-variant max-w-sm">
                  Sign in securely with your Google account to save your farm profile, post jobs,
                  and review worker applications.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSignInClick()}
                className="w-full py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="font-headline text-headline-md text-on-surface mb-1">
                  Register Your Farm Profile
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Your phone and email are stored privately and only visible to you and portal
                  administrators.
                </p>
              </div>

              <form onSubmit={(e) => void handleRegisterSubmit(e)} noValidate className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Full Name</span>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Ramesh Patil"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {regErrors.name && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your full name.
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Farm Name</span>
                  <input
                    type="text"
                    value={regFarm}
                    onChange={(e) => setRegFarm(e.target.value)}
                    placeholder="e.g. Green Valley Farm"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {regErrors.farm && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your farm name.
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Village / City
                    </span>
                    <input
                      type="text"
                      value={regLoc}
                      onChange={(e) => setRegLoc(e.target.value)}
                      placeholder="e.g. Nashik"
                      className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    {regErrors.loc && (
                      <span role="alert" className="font-label text-label-sm text-error">
                        Location is required.
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">Phone Number</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    {regErrors.phone && (
                      <span role="alert" className="font-label text-label-sm text-error">
                        Enter a valid 10–15 digit phone number.
                      </span>
                    )}
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Email Address</span>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder={authUser.email ?? 'you@farm.in'}
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {regErrors.email && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter a valid email address.
                    </span>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors mt-2 cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Register Farmer Account'}
                </button>
              </form>
            </>
          )}
        </section>
      ) : (
        /* SECTION B: Farmer Dashboard */
        <div className="flex flex-col gap-10">
          {/* Top Metrics */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Posted Jobs
                </span>
                <Briefcase className="w-[22px] h-[22px] text-primary" aria-hidden="true" />
              </div>
              <p className="font-display text-display-lg text-primary tabular-nums">
                {myJobs.length}
              </p>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Total Applications
                </span>
                <Users className="w-[22px] h-[22px] text-primary" aria-hidden="true" />
              </div>
              <p className="font-display text-display-lg text-primary tabular-nums">
                {applications.length}
              </p>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Accepted Workers
                </span>
                <CheckCircle2 className="w-[22px] h-[22px] text-success" aria-hidden="true" />
              </div>
              <p className="font-display text-display-lg text-success tabular-nums">
                {acceptedCount}
              </p>
            </article>
          </section>

          {/* Post a New Job Form + My Posted Jobs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Post Job Form */}
            <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm">
              <h2 className="font-headline text-headline-md text-on-surface mb-1">
                Post a Farm Job
              </h2>
              <p className="font-body text-body-md text-on-surface-variant mb-6 text-balance">
                Fill in the job details so nearby workers can apply.
              </p>

              <form onSubmit={(e) => void handlePostJobSubmit(e)} noValidate className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Job Title</span>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Sugarcane Harvesting"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {jobErrors.title && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter a job title.
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">
                    Location (Village / City)
                  </span>
                  <input
                    type="text"
                    value={jobLocation}
                    onChange={(e) => setJobLocation(e.target.value)}
                    placeholder="e.g. Nashik"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {jobErrors.location && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter the farm location.
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Daily Salary (₹)
                    </span>
                    <input
                      type="number"
                      min="100"
                      max="50000"
                      value={jobSalary}
                      onChange={(e) => setJobSalary(e.target.value)}
                      placeholder="650"
                      className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    {jobErrors.salary && (
                      <span role="alert" className="font-label text-label-sm text-error">
                        Enter a valid daily pay (₹100–₹50,000).
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Workers Needed
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={jobWorkers}
                      onChange={(e) => setJobWorkers(e.target.value)}
                      placeholder="4"
                      className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    {jobErrors.workers && (
                      <span role="alert" className="font-label text-label-sm text-error">
                        Enter 1 to 500 workers.
                      </span>
                    )}
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Start Date</span>
                  <input
                    type="date"
                    value={jobDate}
                    onChange={(e) => setJobDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {jobErrors.date && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please choose a start date.
                    </span>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors mt-2 cursor-pointer disabled:opacity-60"
                >
                  <PlusCircle className="w-5 h-5" aria-hidden="true" />
                  <span>{busy ? 'Posting...' : 'Post Farm Job'}</span>
                </button>
              </form>
            </section>

            {/* My Posted Jobs List */}
            <section className="lg:col-span-7 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">My Posted Jobs</h2>
              </div>

              <div className="flex flex-col gap-4">
                {myJobs.length === 0 ? (
                  <div className="p-8 rounded-md bg-surface-container-lowest border border-outline-variant text-center flex flex-col items-center gap-2">
                    <Inbox className="w-9 h-9 text-on-surface-variant" aria-hidden="true" />
                    <p className="font-title text-title-lg text-on-surface">No jobs posted yet</p>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Use the form on the left to post your first farm job.
                    </p>
                  </div>
                ) : (
                  myJobs.map((job) => (
                    <article
                      key={job.id}
                      className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex flex-col gap-1.5">
                        <h3 className="font-title text-title-lg text-on-surface">{job.title}</h3>
                        <div className="flex flex-wrap items-center gap-4 text-on-surface-variant font-body text-body-md">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
                            {job.location}
                          </span>
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <IndianRupee
                              className="w-[15px] h-[15px] text-primary"
                              aria-hidden="true"
                            />
                            {job.salary}/day
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="w-[17px] h-[17px] text-primary" aria-hidden="true" />
                            {job.workersNeeded} needed
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar
                              className="w-[17px] h-[17px] text-primary"
                              aria-hidden="true"
                            />
                            {formatDate(job.date)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteJobId(job.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* View Applications Section */}
          <section className="flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Worker Applications
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Review workers who applied to your farm jobs and Accept or Reject their
                application.
              </p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto shadow-sm">
              {applications.length === 0 ? (
                <div className="p-8 text-center flex flex-col items-center gap-2">
                  <ClipboardList
                    className="w-9 h-9 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <p className="font-title text-title-lg text-on-surface">No applications yet</p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    When farm workers apply to your jobs, they will appear here.
                  </p>
                </div>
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
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {applications.map((app) => (
                      <tr key={app.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-5 py-4">
                          <div className="font-body text-body-md font-bold text-on-surface">
                            {app.workerName}
                          </div>
                          <div className="font-mono text-mono-md text-on-surface-variant">
                            {app.workerPhone}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                          {app.jobTitle}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={app.status} />
                        </td>
                        <td className="px-5 py-4 text-right">
                          {app.status === 'Pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleStatusChange(app.id, 'Accepted')}
                                className="px-3.5 py-1.5 rounded-[10px] bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleStatusChange(app.id, 'Rejected')}
                                className="px-3.5 py-1.5 rounded-[10px] bg-error text-on-error font-label text-label-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="font-label text-label-sm text-on-surface-variant">
                              Finalized
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={pendingDeleteJobId !== null}
        title="Delete Job Posting?"
        description="Are you sure you want to delete this job posting? This action cannot be undone."
        onCancel={() => setPendingDeleteJobId(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </main>
  );
}
