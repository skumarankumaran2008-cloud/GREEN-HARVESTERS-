import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ADMIN_AUTHORIZED_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from '../firebase';
import type { Application, ApplicationStatus, Farmer, Job, Worker } from '../types';

// Validation constraints synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  NAME_MAX: 100,
  FARM_NAME_MAX: 120,
  SKILL_MAX: 120,
  LOCATION_MAX: 120,
  JOB_TITLE_MAX: 120,
  FARMER_DISPLAY_MAX: 200,
  EMAIL_MAX: 160,
  SALARY_MIN: 100,
  SALARY_MAX: 50000,
  WORKERS_MIN: 1,
  WORKERS_MAX: 500,
  PHONE_REGEX: /^[0-9]{10,15}$/,
  DATE_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
} as const;

export function makeSafeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthIndex = parseInt(parts[1], 10) - 1;
  return `${parts[2]} ${months[monthIndex] ?? parts[1]} ${parts[0]}`;
}

export function isVerifiedAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  return Boolean(emailVerified && email && email.toLowerCase() === ADMIN_AUTHORIZED_EMAIL);
}

// ---------------------------------------------------------------------------
// Real-time Subscriptions (bounded with limit() for quota efficiency)
// ---------------------------------------------------------------------------

export function subscribePublicJobs(
  onData: (jobs: Job[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const jobsPath = 'jobs';
  const q = query(collection(db, jobsPath), where('workersNeeded', '>=', 1), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Job[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          farmerId: String(d.farmerId ?? ''),
          farmerOwnerId: String(d.farmerOwnerId ?? ''),
          farmerName: String(d.farmerName ?? ''),
          title: String(d.title ?? ''),
          location: String(d.location ?? ''),
          salary: Number(d.salary ?? 0),
          date: String(d.date ?? ''),
          workersNeeded: Number(d.workersNeeded ?? 1),
        };
      });
      items.sort((a, b) => b.id.localeCompare(a.id));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, jobsPath);
      }
    },
  );
}

async function fetchContactInfo(
  parentCollection: 'farmers' | 'workers',
  parentId: string,
): Promise<{ phone: string; email: string }> {
  const contactPath = `${parentCollection}/${parentId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, parentCollection, parentId, 'private', 'contact'));
    if (!snap.exists()) return { phone: '', email: '' };
    const data = snap.data();
    return {
      phone: String(data.phone ?? ''),
      email: String(data.email ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, contactPath);
  }
}

export function subscribeMyFarmerProfile(
  uid: string,
  onData: (farmer: Farmer | null) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'farmers';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(1));
  return onSnapshot(
    q,
    async (snapshot) => {
      if (snapshot.empty) {
        onData(null);
        return;
      }
      const docSnap = snapshot.docs[0];
      const d = docSnap.data();
      let contact = { phone: '', email: '' };
      try {
        contact = await fetchContactInfo('farmers', docSnap.id);
      } catch {
        // Keep empty contact if unavailable
      }
      onData({
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        name: String(d.name ?? ''),
        farmName: String(d.farmName ?? ''),
        location: String(d.location ?? ''),
        phone: contact.phone,
        email: contact.email,
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeMyWorkerProfile(
  uid: string,
  onData: (worker: Worker | null) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'workers';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(1));
  return onSnapshot(
    q,
    async (snapshot) => {
      if (snapshot.empty) {
        onData(null);
        return;
      }
      const docSnap = snapshot.docs[0];
      const d = docSnap.data();
      let contact = { phone: '', email: '' };
      try {
        contact = await fetchContactInfo('workers', docSnap.id);
      } catch {
        // Keep empty contact if unavailable
      }
      onData({
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        name: String(d.name ?? ''),
        skill: String(d.skill ?? ''),
        location: String(d.location ?? ''),
        phone: contact.phone,
        email: contact.email,
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeApplicationsByFarmer(
  farmerOwnerId: string,
  onData: (apps: Application[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'applications';
  const q = query(collection(db, path), where('farmerOwnerId', '==', farmerOwnerId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(mapApplications(snapshot.docs));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeApplicationsByWorker(
  workerOwnerId: string,
  onData: (apps: Application[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'applications';
  const q = query(collection(db, path), where('workerOwnerId', '==', workerOwnerId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(mapApplications(snapshot.docs));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

function mapApplications(
  docs: { id: string; data: () => Record<string, unknown> }[],
): Application[] {
  const items: Application[] = docs.map((docSnap) => {
    const d = docSnap.data();
    const rawStatus = String(d.status ?? 'Pending');
    const status: ApplicationStatus =
      rawStatus === 'Accepted' || rawStatus === 'Rejected' ? rawStatus : 'Pending';
    return {
      id: docSnap.id,
      jobId: String(d.jobId ?? ''),
      jobTitle: String(d.jobTitle ?? ''),
      location: String(d.location ?? ''),
      salary: Number(d.salary ?? 0),
      farmerOwnerId: String(d.farmerOwnerId ?? ''),
      workerId: String(d.workerId ?? ''),
      workerOwnerId: String(d.workerOwnerId ?? ''),
      workerName: String(d.workerName ?? ''),
      workerPhone: String(d.workerPhone ?? ''),
      status,
    };
  });
  items.sort((a, b) => b.id.localeCompare(a.id));
  return items;
}

// Admin-only full collection loaders (enforced server-side by firestore.rules isAdmin())
export async function loadAllAdminData(): Promise<{
  farmers: Farmer[];
  workers: Worker[];
  jobs: Job[];
  applications: Application[];
}> {
  let farmers: Farmer[] = [];
  let workers: Worker[] = [];
  let jobs: Job[] = [];
  let applications: Application[] = [];

  try {
    const farmerSnap = await getDocs(query(collection(db, 'farmers'), limit(100)));
    farmers = await Promise.all(
      farmerSnap.docs.map(async (docSnap) => {
        const d = docSnap.data();
        const contact = await fetchContactInfo('farmers', docSnap.id).catch(() => ({
          phone: '',
          email: '',
        }));
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          name: String(d.name ?? ''),
          farmName: String(d.farmName ?? ''),
          location: String(d.location ?? ''),
          phone: contact.phone,
          email: contact.email,
        };
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'farmers');
  }

  try {
    const workerSnap = await getDocs(query(collection(db, 'workers'), limit(100)));
    workers = await Promise.all(
      workerSnap.docs.map(async (docSnap) => {
        const d = docSnap.data();
        const contact = await fetchContactInfo('workers', docSnap.id).catch(() => ({
          phone: '',
          email: '',
        }));
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          name: String(d.name ?? ''),
          skill: String(d.skill ?? ''),
          location: String(d.location ?? ''),
          phone: contact.phone,
          email: contact.email,
        };
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workers');
  }

  try {
    const jobSnap = await getDocs(
      query(collection(db, 'jobs'), where('workersNeeded', '>=', 1), limit(100)),
    );
    jobs = jobSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        farmerId: String(d.farmerId ?? ''),
        farmerOwnerId: String(d.farmerOwnerId ?? ''),
        farmerName: String(d.farmerName ?? ''),
        title: String(d.title ?? ''),
        location: String(d.location ?? ''),
        salary: Number(d.salary ?? 0),
        date: String(d.date ?? ''),
        workersNeeded: Number(d.workersNeeded ?? 1),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'jobs');
  }

  try {
    const appSnap = await getDocs(query(collection(db, 'applications'), limit(100)));
    applications = mapApplications(appSnap.docs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'applications');
  }

  return { farmers, workers, jobs, applications };
}

// ---------------------------------------------------------------------------
// Writes & Atomic Batches
// ---------------------------------------------------------------------------

export async function createFarmerProfile(
  ownerId: string,
  input: { name: string; farmName: string; location: string; phone: string; email: string },
): Promise<Farmer> {
  const farmerId = makeSafeId('F');
  const farmerPath = `farmers/${farmerId}`;
  const cleanName = input.name.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const cleanFarm = input.farmName.trim().slice(0, FIELD_LIMITS.FARM_NAME_MAX);
  const cleanLocation = input.location.trim().slice(0, FIELD_LIMITS.LOCATION_MAX);
  const cleanPhone = input.phone.trim();
  const cleanEmail = input.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'farmers', farmerId), {
      ownerId,
      name: cleanName,
      farmName: cleanFarm,
      location: cleanLocation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'farmers', farmerId, 'private', 'contact'), {
      ownerId,
      phone: cleanPhone,
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, farmerPath);
  }

  return {
    id: farmerId,
    ownerId,
    name: cleanName,
    farmName: cleanFarm,
    location: cleanLocation,
    phone: cleanPhone,
    email: cleanEmail,
  };
}

export async function createWorkerProfile(
  ownerId: string,
  input: { name: string; skill: string; location: string; phone: string; email: string },
): Promise<Worker> {
  const workerId = makeSafeId('W');
  const workerPath = `workers/${workerId}`;
  const cleanName = input.name.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const cleanSkill = input.skill.trim().slice(0, FIELD_LIMITS.SKILL_MAX);
  const cleanLocation = input.location.trim().slice(0, FIELD_LIMITS.LOCATION_MAX);
  const cleanPhone = input.phone.trim();
  const cleanEmail = input.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workers', workerId), {
      ownerId,
      name: cleanName,
      skill: cleanSkill,
      location: cleanLocation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workers', workerId, 'private', 'contact'), {
      ownerId,
      phone: cleanPhone,
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, workerPath);
  }

  return {
    id: workerId,
    ownerId,
    name: cleanName,
    skill: cleanSkill,
    location: cleanLocation,
    phone: cleanPhone,
    email: cleanEmail,
  };
}

export async function createJobPosting(
  farmer: Farmer,
  input: { title: string; location: string; salary: number; workersNeeded: number; date: string },
): Promise<string> {
  const jobId = makeSafeId('J');
  const jobPath = `jobs/${jobId}`;
  const displayFarmerName = `${farmer.name} (${farmer.farmName})`.slice(
    0,
    FIELD_LIMITS.FARMER_DISPLAY_MAX,
  );
  const salary = Math.min(FIELD_LIMITS.SALARY_MAX, Math.max(FIELD_LIMITS.SALARY_MIN, Math.round(input.salary)));
  const workersNeeded = Math.min(
    FIELD_LIMITS.WORKERS_MAX,
    Math.max(FIELD_LIMITS.WORKERS_MIN, Math.round(input.workersNeeded)),
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'jobs', jobId), {
      farmerId: farmer.id,
      farmerOwnerId: farmer.ownerId,
      farmerName: displayFarmerName,
      title: input.title.trim().slice(0, FIELD_LIMITS.JOB_TITLE_MAX),
      location: input.location.trim().slice(0, FIELD_LIMITS.LOCATION_MAX),
      salary,
      date: input.date,
      workersNeeded,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, jobPath);
  }

  return jobId;
}

export async function createJobApplication(
  job: Job,
  worker: Worker,
): Promise<string> {
  const appId = makeSafeId('A');
  const appPath = `applications/${appId}`;
  const safePhone = FIELD_LIMITS.PHONE_REGEX.test(worker.phone) ? worker.phone : '0000000000';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'applications', appId), {
      jobId: job.id,
      jobTitle: job.title.slice(0, FIELD_LIMITS.JOB_TITLE_MAX),
      location: job.location.slice(0, FIELD_LIMITS.LOCATION_MAX),
      salary: job.salary,
      farmerOwnerId: job.farmerOwnerId,
      workerId: worker.id,
      workerOwnerId: worker.ownerId,
      workerName: worker.name.slice(0, FIELD_LIMITS.NAME_MAX),
      workerPhone: safePhone,
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, appPath);
  }

  return appId;
}

export async function updateApplicationStatusInDb(
  applicationId: string,
  status: ApplicationStatus,
): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJobAndApplications(
  jobId: string,
  relatedApplications: Application[],
): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'jobs', jobId));
    for (const app of relatedApplications) {
      if (app.jobId === jobId) {
        batch.delete(doc(db, 'applications', app.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteFarmerRecord(farmerId: string): Promise<void> {
  const path = `farmers/${farmerId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'farmers', farmerId, 'private', 'contact'));
    batch.delete(doc(db, 'farmers', farmerId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteWorkerRecord(workerId: string): Promise<void> {
  const path = `workers/${workerId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workers', workerId, 'private', 'contact'));
    batch.delete(doc(db, 'workers', workerId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteApplicationRecord(applicationId: string): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await deleteDoc(doc(db, 'applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Explicit one-time admin seed (guarded by meta/seed sentinel doc)
export async function seedSampleDataOnce(adminUid: string): Promise<boolean> {
  const seedRef = doc(db, 'meta', 'seed');
  try {
    const existingSeed = await getDoc(seedRef);
    if (existingSeed.exists()) {
      return false;
    }

    const batch = writeBatch(db);

    // 3 sample farmers + private contacts
    const sampleFarmers = [
      {
        id: 'F-101',
        name: 'Ramesh Patil',
        farmName: 'Green Valley Farm',
        location: 'Nashik, Maharashtra',
        phone: '9876543210',
        email: 'ramesh@greenvalley.in',
      },
      {
        id: 'F-102',
        name: 'Savitri Devi',
        farmName: 'Sunrise Orchards',
        location: 'Pune, Maharashtra',
        phone: '9823456789',
        email: 'savitri@sunrise.in',
      },
      {
        id: 'F-103',
        name: 'Harpreet Singh',
        farmName: 'Golden Wheat Acres',
        location: 'Ludhiana, Punjab',
        phone: '9811223344',
        email: 'harpreet@goldenwheat.in',
      },
    ];

    for (const f of sampleFarmers) {
      batch.set(doc(db, 'farmers', f.id), {
        ownerId: adminUid,
        name: f.name,
        farmName: f.farmName,
        location: f.location,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'farmers', f.id, 'private', 'contact'), {
        ownerId: adminUid,
        phone: f.phone,
        email: f.email,
        updatedAt: serverTimestamp(),
      });
    }

    // 3 sample workers + private contacts
    const sampleWorkers = [
      {
        id: 'W-201',
        name: 'Suresh Kumar',
        skill: 'Harvesting & Sowing',
        location: 'Nashik, Maharashtra',
        phone: '9765432109',
        email: 'suresh.k@example.in',
      },
      {
        id: 'W-202',
        name: 'Meena Kumari',
        skill: 'Fruit Picking & Packing',
        location: 'Pune, Maharashtra',
        phone: '9712345678',
        email: 'meena.k@example.in',
      },
      {
        id: 'W-203',
        name: 'Vikram Yadav',
        skill: 'Irrigation & Tractor Work',
        location: 'Ludhiana, Punjab',
        phone: '9654321098',
        email: 'vikram.y@example.in',
      },
    ];

    for (const w of sampleWorkers) {
      batch.set(doc(db, 'workers', w.id), {
        ownerId: adminUid,
        name: w.name,
        skill: w.skill,
        location: w.location,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'workers', w.id, 'private', 'contact'), {
        ownerId: adminUid,
        phone: w.phone,
        email: w.email,
        updatedAt: serverTimestamp(),
      });
    }

    // 4 sample jobs
    const sampleJobs = [
      {
        id: 'J-301',
        farmerId: 'F-101',
        farmerName: 'Ramesh Patil (Green Valley Farm)',
        title: 'Wheat Harvesting Helper',
        location: 'Nashik',
        salary: 650,
        date: '2027-01-15',
        workersNeeded: 4,
      },
      {
        id: 'J-302',
        farmerId: 'F-102',
        farmerName: 'Savitri Devi (Sunrise Orchards)',
        title: 'Mango & Guava Picking',
        location: 'Pune',
        salary: 700,
        date: '2027-01-20',
        workersNeeded: 6,
      },
      {
        id: 'J-303',
        farmerId: 'F-103',
        farmerName: 'Harpreet Singh (Golden Wheat Acres)',
        title: 'Drip Irrigation Setup',
        location: 'Ludhiana',
        salary: 800,
        date: '2027-01-25',
        workersNeeded: 3,
      },
      {
        id: 'J-304',
        farmerId: 'F-101',
        farmerName: 'Ramesh Patil (Green Valley Farm)',
        title: 'Onion Planting Crew',
        location: 'Nashik',
        salary: 600,
        date: '2027-02-02',
        workersNeeded: 5,
      },
    ];

    for (const j of sampleJobs) {
      batch.set(doc(db, 'jobs', j.id), {
        farmerId: j.farmerId,
        farmerOwnerId: adminUid,
        farmerName: j.farmerName,
        title: j.title,
        location: j.location,
        salary: j.salary,
        date: j.date,
        workersNeeded: j.workersNeeded,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    // Commit applications & sentinel after jobs exist so rules exists() checks succeed
    const appBatch = writeBatch(db);

    const sampleApps = [
      {
        id: 'A-401',
        jobId: 'J-301',
        jobTitle: 'Wheat Harvesting Helper',
        location: 'Nashik',
        salary: 650,
        workerId: 'W-201',
        workerName: 'Suresh Kumar',
        workerPhone: '9765432109',
        status: 'Pending',
      },
      {
        id: 'A-402',
        jobId: 'J-302',
        jobTitle: 'Mango & Guava Picking',
        location: 'Pune',
        salary: 700,
        workerId: 'W-202',
        workerName: 'Meena Kumari',
        workerPhone: '9712345678',
        status: 'Accepted',
      },
      {
        id: 'A-403',
        jobId: 'J-303',
        jobTitle: 'Drip Irrigation Setup',
        location: 'Ludhiana',
        salary: 800,
        workerId: 'W-203',
        workerName: 'Vikram Yadav',
        workerPhone: '9654321098',
        status: 'Rejected',
      },
    ];

    for (const a of sampleApps) {
      appBatch.set(doc(db, 'applications', a.id), {
        jobId: a.jobId,
        jobTitle: a.jobTitle,
        location: a.location,
        salary: a.salary,
        farmerOwnerId: adminUid,
        workerId: a.workerId,
        workerOwnerId: adminUid,
        workerName: a.workerName,
        workerPhone: a.workerPhone,
        status: a.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    appBatch.set(seedRef, {
      seededBy: adminUid,
      seededAt: serverTimestamp(),
    });

    await appBatch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed');
  }
}
