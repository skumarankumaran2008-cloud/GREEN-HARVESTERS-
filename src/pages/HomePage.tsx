import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  FilePlus2,
  HardHat,
  IndianRupee,
  MapPin,
  Search,
  ShieldCheck,
  Sprout,
  Tractor,
} from 'lucide-react';
import { formatDate } from '../data/firestoreService';
import type { Job, PageRoute } from '../types';

const HERO_IMAGE_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrAZbxZoB8qUZKyhIpFswNqmU9VaHXxEaTvIjaWhoJrfeVzkuRuD0JZJcOLSU4ZSa6sYtr7SUod0A3QO2qipx2LhtewIv-d8_ycIEdaX_xIUJbMGADmo2M1SXy0rR0IR9pyG3ZXYypYEa07ku3H8LI6sABw04bHLzRHz4Wd63w56awsqpk7J75QmFkrzUQUrjMaQR6kcBGQzzcX1fmno1z229EcjJ0rYUB-k3fmh17enMjTg';

interface HomePageProps {
  jobs: Job[];
  onNavigate: (page: PageRoute) => void;
}

export function HomePage({ jobs, onNavigate }: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const previewJobs = jobs.slice(0, 4);

  return (
    <main className="flex-1">
      {/* Hero Introduction Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-secondary-container text-on-secondary-container">
              <Sprout className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="font-label text-label-sm">Simple Agricultural Job Portal</span>
            </div>

            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
              Connecting Farmers &amp; Skilled Farm Workers
            </h1>

            <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
              Need reliable helpers for harvesting, planting, or irrigation? Or looking for
              fair-paying farm work near your village? Post jobs or apply in just a few clicks.
            </p>

            {/* Primary Login Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('farmer')}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-[10px] bg-primary text-on-primary border-2 border-primary font-label text-label-lg hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-120 cursor-pointer"
              >
                <Tractor className="w-[22px] h-[22px]" aria-hidden="true" />
                <span>Farmer Login</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('worker')}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-[10px] bg-surface-container-lowest text-primary border-2 border-primary font-label text-label-lg hover:bg-secondary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-120 cursor-pointer"
              >
                <HardHat className="w-[22px] h-[22px]" aria-hidden="true" />
                <span>Worker Login</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-lg overflow-hidden border border-outline-variant shadow-sm bg-surface-container-lowest">
              {heroImgFailed ? (
                <div className="w-full h-72 sm:h-96 bg-gradient-to-br from-primary via-primary-container to-secondary flex flex-col items-center justify-center gap-3 text-on-primary p-8 text-center">
                  <Sprout className="w-16 h-16 opacity-90" aria-hidden="true" />
                  <p className="font-headline text-headline-md">Fresh Opportunities Across Local Farms</p>
                  <p className="font-body text-body-md opacity-90 max-w-sm">
                    Verified openings for harvesting, orchard picking, planting, and irrigation work.
                  </p>
                </div>
              ) : (
                <img
                  src={HERO_IMAGE_URL}
                  alt="Lush green agricultural crop rows at sunrise"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-72 sm:h-96 object-cover"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works / Portal Cards */}
      <section className="bg-surface-container-low border-y border-outline-variant py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="mb-8">
            <h2 className="font-headline text-headline-lg text-on-surface mb-2">
              Choose Your Portal
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Simple steps for farmers, farm workers, and portal administrators.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <button
              type="button"
              onClick={() => onNavigate('farmer')}
              className="h-full text-left bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm gh-card-hover flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
                  <FilePlus2 className="w-6 h-6" aria-hidden="true" />
                </span>
                <h3 className="font-title text-title-lg text-on-surface">For Farmers</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Register your farm, post job openings with daily pay, and accept or reject worker
                  applications.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary">
                <span>Go to Farmer Portal</span>
                <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('worker')}
              className="h-full text-left bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm gh-card-hover flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
                  <Search className="w-6 h-6" aria-hidden="true" />
                </span>
                <h3 className="font-title text-title-lg text-on-surface">For Workers</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Search available farm jobs by village or city, apply in one tap, and track your
                  status.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary">
                <span>Find Farm Jobs</span>
                <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="h-full text-left bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm gh-card-hover flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-secondary-container text-primary">
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                </span>
                <h3 className="font-title text-title-lg text-on-surface">For Admin</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Manage registered farmers, workers, job postings, and applications from one clean
                  dashboard.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary">
                <span>Open Admin Panel</span>
                <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Latest Open Farm Jobs Preview */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="font-headline text-headline-lg text-on-surface mb-1">
              Latest Farm Jobs
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Sample openings currently available on the portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('worker')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-surface-container-lowest border border-primary text-primary font-label text-label-lg hover:bg-secondary-container transition-colors duration-120 cursor-pointer self-start sm:self-auto"
          >
            <span>View All Jobs</span>
            <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {previewJobs.length === 0 ? (
            <div className="md:col-span-2 p-8 rounded-md bg-surface-container-lowest border border-outline-variant text-center">
              <p className="font-body text-body-lg text-on-surface-variant">
                No farm jobs posted yet. Farmers can post a new job in the Farmer Portal.
              </p>
            </div>
          ) : (
            previewJobs.map((job) => (
              <article
                key={job.id}
                className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <header className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-title text-title-lg text-on-surface">{job.title}</h3>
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
                      <IndianRupee className="w-[16px] h-[16px] text-primary" aria-hidden="true" />
                      {job.salary} / day
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
                      {formatDate(job.date)}
                    </span>
                  </div>
                </div>
                <footer className="pt-3 border-t border-outline-variant flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('worker')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-120 cursor-pointer"
                  >
                    Apply in Worker Portal
                  </button>
                </footer>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
