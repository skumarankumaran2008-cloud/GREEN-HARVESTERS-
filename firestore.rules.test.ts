/**
 * Security test specification verifying the "Dirty Dozen" payloads
 * against firestore.rules using @firebase/rules-unit-testing (run in emulator).
 */
export interface DirtyDozenCase {
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    name: 'Shadow field injection on job create',
    collectionPath: 'jobs/J-shadow',
    operation: 'create',
    payload: { isVerified: true, title: 'Shadow Job', salary: 500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Identity spoofing on job create',
    collectionPath: 'jobs/J-spoof',
    operation: 'create',
    payload: { farmerOwnerId: 'victim-uid', title: 'Fake Job', salary: 500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified admin email spoof',
    collectionPath: 'farmers',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Self-assigned admin escalation',
    collectionPath: 'admins/attacker-uid',
    operation: 'create',
    payload: { email: 'attacker@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'PII cross-user read on farmer contact',
    collectionPath: 'farmers/F-101/private/contact',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'PII cross-user read on worker contact',
    collectionPath: 'workers/W-201/private/contact',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Status shortcutting on application create',
    collectionPath: 'applications/A-shortcut',
    operation: 'create',
    payload: { status: 'Accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Worker self-approval on application update',
    collectionPath: 'applications/A-401',
    operation: 'update',
    payload: { status: 'Accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Terminal state reopening',
    collectionPath: 'applications/A-402',
    operation: 'update',
    payload: { status: 'Pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'ID poisoning on job create',
    collectionPath: 'jobs/invalid$id',
    operation: 'create',
    payload: { title: 'Poisoned' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Value poisoning on job salary update',
    collectionPath: 'jobs/J-301',
    operation: 'update',
    payload: { salary: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Blanket application scraping by non-admin',
    collectionPath: 'applications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
];
