export type PageRoute = 'home' | 'farmer' | 'worker' | 'admin';

export type ApplicationStatus = 'Pending' | 'Accepted' | 'Rejected';

export type AdminTab = 'farmers' | 'workers' | 'jobs' | 'applications';

export interface Farmer {
  id: string;
  ownerId: string;
  name: string;
  farmName: string;
  location: string;
  phone: string;
  email: string;
}

export interface Worker {
  id: string;
  ownerId: string;
  name: string;
  skill: string;
  location: string;
  phone: string;
  email: string;
}

export interface Job {
  id: string;
  farmerId: string;
  farmerOwnerId: string;
  farmerName: string;
  title: string;
  location: string;
  salary: number;
  date: string;
  workersNeeded: number;
}

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  location: string;
  salary: number;
  farmerOwnerId: string;
  workerId: string;
  workerOwnerId: string;
  workerName: string;
  workerPhone: string;
  status: ApplicationStatus;
}

export interface AlertState {
  type: 'success' | 'error';
  message: string;
}
