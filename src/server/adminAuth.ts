import crypto from 'node:crypto';
import type express from 'express';
import type { AdminAuthStatus } from '../types/firsty.ts';

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SIGNING_KEY = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ClaimedCredential {
  saltHex: string;
  hashHex: string;
}

let claimedCredential: ClaimedCredential | null = null;
const revokedTokens = new Set<string>();

function getEnvPasscode(): string | null {
  const sitePass = process.env.SITE_PASSWORD?.trim();
  if (sitePass && sitePass.length > 0) return sitePass;
  const adminPass = process.env.ADMIN_PASSCODE?.trim();
  return adminPass && adminPass.length > 0 ? adminPass : null;
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 32);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getAdminConfigMode(): 'env' | 'claimed' | 'unclaimed' {
  if (getEnvPasscode()) return 'env';
  if (claimedCredential) return 'claimed';
  return 'unclaimed';
}

export function claimAdminPasscode(passcode: string): { ok: true } | { ok: false; error: string } {
  if (getEnvPasscode()) {
    return {
      ok: false,
      error: 'A SITE_PASSWORD secret is already configured on the server.',
    };
  }
  if (claimedCredential) {
    return {
      ok: false,
      error: 'The site password has already been claimed for this session. Sign in to continue.',
    };
  }
  if (passcode.length < 8 || passcode.length > 128) {
    return {
      ok: false,
      error: 'Password must be between 8 and 128 characters.',
    };
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasscode(passcode, saltHex).toString('hex');
  claimedCredential = { saltHex, hashHex };
  return { ok: true };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    return constantTimeStringEqual(passcode, envPass);
  }
  if (!claimedCredential) {
    return false;
  }
  const candidate = hashPasscode(passcode, claimedCredential.saltHex);
  const stored = Buffer.from(claimedCredential.hashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export function issueAdminToken(): { token: string; expiresAt: string } {
  const expiresAtMs = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      jti: crypto.randomBytes(12).toString('hex'),
      exp: expiresAtMs,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_KEY).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function verifyAdminToken(token: string | null): { valid: boolean; expiresAt: string | null } {
  if (!token || revokedTokens.has(token)) {
    return { valid: false, expiresAt: null };
  }
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false, expiresAt: null };
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto.createHmac('sha256', SIGNING_KEY).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, expiresAt: null };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return { valid: false, expiresAt: null };
    }
    return { valid: true, expiresAt: new Date(parsed.exp).toISOString() };
  } catch {
    return { valid: false, expiresAt: null };
  }
}

export function revokeAdminToken(token: string | null): void {
  if (token) {
    revokedTokens.add(token);
  }
}

export function getAdminAuthStatus(req: express.Request): AdminAuthStatus {
  const mode = getAdminConfigMode();
  const check = verifyAdminToken(extractBearerToken(req));
  return {
    mode,
    authenticated: check.valid,
    expiresAt: check.expiresAt,
  };
}

export function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const check = verifyAdminToken(extractBearerToken(req));
  if (!check.valid) {
    res.status(401).json({
      error: {
        status: 401,
        title: 'Authentication required',
        detail: 'Enter the site password to access highfish AI.',
      },
    });
    return;
  }
  next();
}
