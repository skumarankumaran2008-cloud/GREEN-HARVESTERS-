import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 10;

interface AdminSessionPayload {
  email: string;
  iat: number;
  exp: number;
  jti: string;
}

interface ClaimedAdmin {
  email: string;
  salt: string;
  passwordHash: string;
}

interface RateLimitEntry {
  attempts: number;
  resetAt: number;
}

// Server-side in-memory stores (never exposed to frontend or localStorage)
const revokedTokenIds = new Map<string, number>();
const loginRateLimits = new Map<string, RateLimitEntry>();
const fallbackSessionSecret = crypto.randomBytes(32);
let claimedAdmin: ClaimedAdmin | null = null;

function getEnvAdminCredentials(): { email: string; password: string } | null {
  const email = (process.env.ADMIN_EMAIL ?? '').trim();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (email.length > 0 && password.length > 0) {
    return { email, password };
  }
  return null;
}

function getSessionSecret(): Buffer {
  const explicitSecret = (process.env.ADMIN_SESSION_SECRET ?? '').trim();
  if (explicitSecret.length >= 16) {
    return crypto.createHash('sha256').update(explicitSecret, 'utf8').digest();
  }
  const envCreds = getEnvAdminCredentials();
  if (envCreds) {
    return crypto
      .createHmac('sha256', 'greenharvest-admin-session-v1')
      .update(`${envCreds.email.toLowerCase()}\0${envCreds.password}`, 'utf8')
      .digest();
  }
  return fallbackSessionSecret;
}

function isAdminConfigured(): boolean {
  return getEnvAdminCredentials() !== null || claimedAdmin !== null;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

function signPayload(payloadB64: string): Buffer {
  return crypto.createHmac('sha256', getSessionSecret()).update(payloadB64, 'utf8').digest();
}

function createSession(email: string): string {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    email,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString('base64url'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = signPayload(payloadB64).toString('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): AdminSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  const expectedSig = signPayload(payloadB64);
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as Partial<AdminSessionPayload>;
  if (
    typeof candidate.email !== 'string' ||
    typeof candidate.iat !== 'number' ||
    typeof candidate.exp !== 'number' ||
    typeof candidate.jti !== 'string'
  ) {
    return null;
  }

  if (Date.now() > candidate.exp) return null;
  if (revokedTokenIds.has(candidate.jti)) return null;

  return {
    email: candidate.email,
    iat: candidate.iat,
    exp: candidate.exp,
    jti: candidate.jti,
  };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) return null;
  return parts[1];
}

function getValidSession(req: Request): { token: string; session: AdminSessionPayload } | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = verifySessionToken(token);
  if (!session) return null;
  return { token, session };
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const valid = getValidSession(req);
  if (!valid) {
    res.status(401).json({ error: 'Unauthorized. Please sign in as admin.' });
    return;
  }
  res.locals.adminToken = valid.token;
  res.locals.adminEmail = valid.session.email;
  next();
}

function getClientKey(req: Request): string {
  return req.ip || 'unknown';
}

function isRateLimited(clientKey: string): boolean {
  const entry = loginRateLimits.get(clientKey);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginRateLimits.delete(clientKey);
    return false;
  }
  return entry.attempts >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const entry = loginRateLimits.get(clientKey);
  if (!entry || now > entry.resetAt) {
    loginRateLimits.set(clientKey, { attempts: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.attempts += 1;
  }
}

function clearRateLimit(clientKey: string): void {
  loginRateLimits.delete(clientKey);
}

// Periodically prune expired revoked token IDs and rate limit records
setInterval(() => {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (now > exp) revokedTokenIds.delete(jti);
  }
  for (const [key, entry] of loginRateLimits.entries()) {
    if (now > entry.resetAt) loginRateLimits.delete(key);
  }
}, 5 * 60 * 1000).unref();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.use('/api', express.json({ limit: '16kb' }));

// Check whether admin credentials are configured and whether caller has a valid session
app.get('/api/admin/status', (req, res) => {
  const valid = getValidSession(req);
  res.json({
    configured: isAdminConfigured(),
    authenticated: valid !== null,
    adminEmail: valid ? valid.session.email : undefined,
  });
});

// One-time first-run admin credential setup (locked permanently once claimed or when env secrets are set)
app.post('/api/admin/setup', (req, res) => {
  if (isAdminConfigured()) {
    res.status(409).json({ error: 'Admin account is already configured.' });
    return;
  }

  const rawEmail = req.body?.email;
  const rawPassword = req.body?.password;
  const rawConfirm = req.body?.confirmPassword;

  if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
    res.status(400).json({ error: 'Please provide a valid admin email and password.' });
    return;
  }

  const email = rawEmail.trim();
  if (email.length < 3 || email.length > 160) {
    res.status(400).json({ error: 'Admin email must be between 3 and 160 characters.' });
    return;
  }

  if (rawPassword.length < 8 || rawPassword.length > 200) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  if (typeof rawConfirm !== 'string' || rawPassword !== rawConfirm) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const { salt, hash } = hashPassword(rawPassword);
  claimedAdmin = {
    email,
    salt,
    passwordHash: hash,
  };

  const token = createSession(email);
  res.status(201).json({
    token,
    adminEmail: email,
  });
});

// Authenticate admin credentials on the server
app.post('/api/admin/login', (req, res) => {
  const clientKey = getClientKey(req);
  if (isRateLimited(clientKey)) {
    res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    return;
  }

  if (!isAdminConfigured()) {
    res.status(403).json({ error: 'Admin account is not configured yet.' });
    return;
  }

  const rawEmail = req.body?.email;
  const rawPassword = req.body?.password;

  if (
    typeof rawEmail !== 'string' ||
    typeof rawPassword !== 'string' ||
    rawEmail.length > 160 ||
    rawPassword.length > 200
  ) {
    recordFailedAttempt(clientKey);
    res.status(401).json({ error: 'Invalid Admin Credentials' });
    return;
  }

  const submittedEmail = rawEmail.trim().toLowerCase();
  const envCreds = getEnvAdminCredentials();

  let matchedEmail: string | null = null;
  let valid = false;

  if (envCreds) {
    const emailMatches = safeEqualString(submittedEmail, envCreds.email.toLowerCase());
    const passwordMatches = safeEqualString(rawPassword, envCreds.password);
    if (emailMatches && passwordMatches) {
      valid = true;
      matchedEmail = envCreds.email;
    }
  } else if (claimedAdmin) {
    const emailMatches = safeEqualString(submittedEmail, claimedAdmin.email.toLowerCase());
    const passwordMatches = verifyPasswordHash(
      rawPassword,
      claimedAdmin.salt,
      claimedAdmin.passwordHash,
    );
    if (emailMatches && passwordMatches) {
      valid = true;
      matchedEmail = claimedAdmin.email;
    }
  }

  if (!valid || !matchedEmail) {
    recordFailedAttempt(clientKey);
    res.status(401).json({ error: 'Invalid Admin Credentials' });
    return;
  }

  clearRateLimit(clientKey);
  const token = createSession(matchedEmail);
  res.json({
    token,
    adminEmail: matchedEmail,
  });
});

// Verify active admin session before rendering dashboard or performing protected actions
app.get('/api/admin/verify', requireAdminAuth, (_req, res) => {
  res.json({
    authenticated: true,
    adminEmail: res.locals.adminEmail,
  });
});

// Verify admin authorization for protected admin mutations
app.post('/api/admin/authorize-action', requireAdminAuth, (req, res) => {
  const action = req.body?.action;
  const allowedActions = new Set(['delete_record', 'reset_sample_data']);
  if (typeof action !== 'string' || !allowedActions.has(action)) {
    res.status(400).json({ error: 'Invalid action.' });
    return;
  }
  res.json({ authorized: true, action });
});

// Invalidate admin session token on logout
app.post('/api/admin/logout', (req, res) => {
  const valid = getValidSession(req);
  if (valid) {
    revokedTokenIds.set(valid.session.jti, valid.session.exp);
  }
  res.json({ ok: true });
});

// Health check endpoint (returns no secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'greenharvest-backend',
    database: 'cloud-firestore',
    timestamp: new Date().toISOString(),
  });
});

// JSON 404 for unknown API endpoints
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

export default app;
