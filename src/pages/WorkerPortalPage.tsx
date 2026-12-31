import { useState, type FormEvent } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Calendar,
  ClipboardList,
  IndianRupee,
  LogOut,
  MapPin,
  Search,
  SearchX,
  User,
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { FIELD_LIMITS, formatDate } from '../data/firestoreService';
import type { AlertState, Application, Job, Worker } from '../types';

interface WorkerPortalPageProps {
  authUser: FirebaseUser | null;
  workerProfile: Worker | null;
  jobs: Job[];
  applications: Application[];
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onRegisterWorker: (worker: {
    name: string;
    skill: string;
    location: string;
    phone: string;
    email: string;
  }) => Promise<void>;
  onApply: (job: Job) => Promise<void>;
}

export function WorkerPortalPage({
  authUser,
  workerProfile,
  jobs,
  applications,
  onGoogleSignIn,
  onGoogleSignOut,
  onRegisterWorker,
  onApply,
}: WorkerPortalPageProps) {
  const [showAuth, setShowAuth] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regSkill, setRegSkill] = useState('');
  const [regLoc, setRegLoc] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regErrors, setRegErrors] = useState<{
    name?: boolean;
    skill?: boolean;
    loc?: boolean;
    phone?: boolean;
  }>({});

  const handleSignInClick = async () => {
    setBusy(true);
    setAlert(null);
    try {
      await onGoogleSignIn();
      setAlert({
        type: 'success',
        message: 'Signed in with Google! Complete your worker profile to apply for jobs.',
      });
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
      skill: !regSkill.trim() || regSkill.trim().length > FIELD_LIMITS.SKILL_MAX,
      loc: !regLoc.trim() || regLoc.trim().length > FIELD_LIMITS.LOCATION_MAX,
      phone: !FIELD_LIMITS.PHONE_REGEX.test(regPhone.trim()),
    };
    setRegErrors(errors);

    if (errors.name || errors.skill || errors.loc || errors.phone) {
      setAlert({ type: 'error', message: 'Please complete all registration fields.' });
      return;
    }

    setBusy(true);
    try {
      await onRegisterWorker({
        name: regName.trim(),
        skill: regSkill.trim(),
        location: regLoc.trim(),
        phone: regPhone.trim(),
        email: authUser.email ?? '',
      });
      setRegName('');
      setRegSkill('');
      setRegLoc('');
      setRegPhone('');
      setShowAuth(false);
      setAlert({
        type: 'success',
        message: 'Worker account saved to database! You can now apply for jobs.',
      });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not save your worker profile. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyClick = async (job: Job) => {
    if (!authUser || !workerProfile) {
      setShowAuth(true);
      setAlert({
        type: 'error',
        message: authUser
          ? 'Please complete your worker profile before applying.'
          : 'Please sign in with Google to apply for farm jobs.',
      });
      return;
    }

    const alreadyApplied = applications.some((a) => a.jobId === job.id);
    if (alreadyApplied) return;

    setBusy(true);
    try {
      await onApply(job);
      setAlert({
        type: 'success',
        message: `Application sent for "${job.title}"! Status is now Pending.`,
      });
    } catch {
      setAlert({
        type: 'error',
        message: 'Could not submit your application. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredJobs = jobs.filter(
    (j) =>
      !normalizedQuery ||
      j.location.toLowerCase().includes(normalizedQuery) ||
      j.title.toLowerCase().includes(normalizedQuery),
  );

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Worker Portal</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {workerProfile
              ? `Signed in as ${workerProfile.name} · ${workerProfile.skill}`
              : authUser
                ? `Signed in as ${authUser.email ?? 'Worker'} · Complete your worker profile`
                : 'Browse open farm jobs or sign in with Google to apply'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAuth((prev) => !prev)}
            className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            <User className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>
              {showAuth ? 'Back to Jobs' : workerProfile ? 'Profile / Register' : 'Sign In / Register'}
            </span>
          </button>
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

      <AlertBanner alert={alert} onDismiss={() => setAlert(null)} />

      {/* SECTION A: Google Sign-In & Worker Registration */}
      {showAuth ? (
        <section className="max-w-xl mx-auto bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm mb-10">
          {!authUser ? (
            <div className="flex flex-col items-center text-center gap-5 py-4">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
                <User className="w-6 h-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface mb-1">
                  Worker Sign In
                </h2>
                <p className="font-body text-body-md text-on-surface-variant max-w-sm">
                  Sign in securely with Google to register your farm skills, apply to jobs, and
                  track your application status.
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
                  Worker Registration
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Your phone number is stored privately and shared only with farmers whose jobs you
                  apply to.
                </p>
              </div>

              <form onSubmit={(e) => void handleRegisterSubmit(e)} noValidate className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Full Name</span>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Suresh Kumar"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {regErrors.name && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your full name.
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">Main Farm Skill</span>
                  <input
                    type="text"
                    value={regSkill}
                    onChange={(e) => setRegSkill(e.target.value)}
                    placeholder="e.g. Harvesting, Irrigation"
                    className="w-full px-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  {regErrors.skill && (
                    <span role="alert" className="font-label text-label-sm text-error">
                      Please enter your main skill.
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

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors mt-2 cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Register Worker Account'}
                </button>
              </form>
            </>
          )}
        </section>
      ) : (
        /* SECTION B: Available Jobs + Application Status */
        <div className="flex flex-col gap-12">
          {/* Available Jobs + Search by Location */}
          <section className="flex flex-col gap-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Available Farm Jobs
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Search by village or city and click Apply to send your request.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full md:w-96">
                <div className="relative flex-1 flex items-center">
                  <Search
                    className="w-5 h-5 text-on-surface-variant absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search jobs by location"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by location (e.g. Nashik, Pune)"
                    className="w-full pl-11 pr-4 py-3 rounded-[10px] bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
                {searchQuery.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-4 py-3 rounded-[10px] bg-surface-container-low text-on-surface font-label text-label-sm hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {filteredJobs.length === 0 ? (
                <div className="md:col-span-2 p-8 rounded-md bg-surface-container-lowest border border-outline-variant text-center flex flex-col items-center gap-2">
                  <SearchX className="w-9 h-9 text-on-surface-variant" aria-hidden="true" />
                  <p className="font-title text-title-lg text-on-surface">No farm jobs found</p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    {searchQuery.trim()
                      ? `No openings match "${searchQuery}". Try clearing your search filter.`
                      : 'No farm jobs are posted yet. Check back soon!'}
                  </p>
                </div>
              ) : (
                filteredJobs.map((job) => {
                  const applied = applications.some((a) => a.jobId === job.id);

                  return (
                    <article
                      key={job.id}
                      className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-3">
                        <header className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-title text-title-lg text-on-surface">
                              {job.title}
                            </h3>
                            <p className="font-body text-body-md text-on-surface-variant text-balance">
                              {job.farmerName}
                            </p>
                          </div>
                          <span className="inline-flex items-center px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm tabular-nums whitespace-nowrap shrink-0">
                            {job.workersNeeded} Workers
                          </span>
                        </header>
                        <div className="flex flex-wrap items-center gap-4 text-on-surface-variant font-body text-body-md">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
                            {job.location}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <IndianRupee
                              className="w-[16px] h-[16px] text-primary"
                              aria-hidden="true"
                            />
                            {job.salary} / day
                          </span>
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Calendar
                              className="w-[18px] h-[18px] text-primary"
                              aria-hidden="true"
                            />
                            {formatDate(job.date)}
                          </span>
                        </div>
                      </div>
                      <footer className="pt-3 border-t border-outline-variant flex items-center justify-end">
                        {applied ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg opacity-50 cursor-not-allowed"
                          >
                            Applied
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApplyClick(job)}
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60"
                          >
                            Apply Now
                          </button>
                        )}
                      </footer>
                    </article>
                  );
                })
              )}
            </div>
          </section>

          {/* My Application Status */}
          <section className="flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                My Application Status
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Track whether farmers have accepted or reviewed your job applications.
              </p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto shadow-sm">
              {!authUser ? (
                <div className="p-8 text-center flex flex-col items-center gap-3">
                  <ClipboardList
                    className="w-9 h-9 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <p className="font-title text-title-lg text-on-surface">
                    Sign in to track your applications
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAuth(true)}
                    className="px-5 py-2.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors cursor-pointer"
                  >
                    Sign In with Google
                  </button>
                </div>
              ) : applications.length === 0 ? (
                <div className="p-8 text-center flex flex-col items-center gap-2">
                  <ClipboardList
                    className="w-9 h-9 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <p className="font-title text-title-lg text-on-surface">No applications yet</p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Click &ldquo;Apply Now&rdquo; on any job above to submit your first application.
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
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {applications.map((app) => (
                      <tr key={app.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-5 py-4 font-body text-body-md font-bold text-on-surface">
                          {app.jobTitle}
                        </td>
                        <td className="px-5 py-4 font-body text-body-md text-on-surface-variant">
                          {app.location}
                        </td>
                        <td className="px-5 py-4 font-body text-body-md text-on-surface-variant tabular-nums">
                          ₹{app.salary} / day
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={app.status} />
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
    </main>
  );
}
