# GreenHarvest Firestore Security Specification

## 1. Data Invariants

1. **Identity Ownership**: Every `farmers/{farmerId}`, `workers/{workerId}`, `farmers/{farmerId}/private/contact`, `workers/{workerId}/private/contact` document must have `ownerId == request.auth.uid` on creation (unless created by a verified admin during sample data seeding) and `ownerId` is immutable on update.
2. **PII Isolation**: Phone numbers and emails for farmers and workers live strictly inside `/farmers/{farmerId}/private/contact` and `/workers/{workerId}/private/contact`, readable only by the owning user or a verified admin. Job postings (`/jobs/{jobId}`) contain zero PII.
3. **Referential Integrity**: Creating a job requires an existing `/farmers/{farmerId}` owned by `request.auth.uid` (or admin). Creating an application requires an existing `/jobs/{jobId}` whose `farmerOwnerId` matches `incoming().farmerOwnerId`.
4. **Application State Integrity**: Applications must start with `status == 'Pending'`. Only the owning farmer (or verified admin) can transition `Pending` to `Accepted` or `Rejected`. Once finalized (`Accepted` or `Rejected`), non-admin updates are locked.
5. **Verified Users & Admin Trust**: Standard writes require `request.auth.token.email_verified == true`. Admin privileges require `email_verified == true` and exact match on `skumarankumaran2008@gmail.com` or existence in `/admins/{uid}` (client writes to `/admins` are strictly denied).
6. **Temporal & Schema Integrity**: `createdAt` and `updatedAt` must equal `request.time`. Strict `hasAll` + `hasOnly` checks block shadow fields on create, and `affectedKeys().hasOnly(...)` restricts update mutations. All IDs match `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Shadow Field Injection on Job Create**: Posting a job with an extra `isVerified: true` field -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Job Create**: Creating a job with `farmerOwnerId` set to another user's UID -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Request with `email: 'skumarankumaran2008@gmail.com'` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin Escalation**: Authenticated user writing `/admins/{ownUid}` -> `PERMISSION_DENIED`.
5. **PII Cross-User Read (Farmer Contact)**: Non-owner, non-admin reading `/farmers/{otherId}/private/contact` -> `PERMISSION_DENIED`.
6. **PII Cross-User Read (Worker Contact)**: Non-owner, non-admin reading `/workers/{otherId}/private/contact` -> `PERMISSION_DENIED`.
7. **Status Shortcutting on Application Create**: Worker creating an application with `status: 'Accepted'` -> `PERMISSION_DENIED`.
8. **Worker Self-Approval on Application Update**: Worker attempting to update their own application status to `Accepted` -> `PERMISSION_DENIED`.
9. **Terminal State Reopening**: Farmer attempting to change an `Accepted` application back to `Pending` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/jobs/{1500-char-id}` or `/jobs/bad$id` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Job Update**: Updating `salary` to `-500` or string `"lots"` -> `PERMISSION_DENIED`.
12. **Blanket Application Scraping**: Non-admin issuing an unfiltered `list` query across `/applications` -> `PERMISSION_DENIED`.
