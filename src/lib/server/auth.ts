import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { error, redirect, type Cookies } from '@sveltejs/kit';
import { eq, lt } from 'drizzle-orm';
import { db } from './db';
import { sessions, users } from './db/schema';
import { isForwardedHttps } from './csrf';

const scrypt = promisify(scryptCb) as (
	password: string,
	salt: Buffer,
	keylen: number,
	options: { N: number; r: number; p: number }
) => Promise<Buffer>;

const SCRYPT = { N: 16384, r: 8, p: 1 };
const KEYLEN = 64;
const SESSION_TTL_S = 60 * 60 * 24 * 30;
export const SESSION_COOKIE = 'openyt_session';

export type SessionUser = {
	id: number;
	username: string;
	role: 'admin' | 'user';
	avatarColor: string;
};

export async function hashPassword(password: string) {
	const salt = randomBytes(16);
	const key = await scrypt(password, salt, KEYLEN, SCRYPT);
	return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
	const [scheme, N, r, p, saltB64, keyB64] = stored.split('$');
	if (scheme !== 'scrypt') return false;
	const salt = Buffer.from(saltB64, 'base64');
	const expected = Buffer.from(keyB64, 'base64');
	const actual = await scrypt(password, salt, expected.length, {
		N: Number(N),
		r: Number(r),
		p: Number(p)
	});
	return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * `secure` is derived from the request rather than hardcoded: a plain-http LAN instance must
 * still be able to set the cookie, while an instance behind an HTTPS proxy should mark it.
 */
export function createSession(userId: number, cookies: Cookies, request?: Request) {
	const token = randomBytes(32).toString('base64url');
	const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_S;
	db.insert(sessions).values({ token, userId, expiresAt }).run();
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: request ? isForwardedHttps(request.headers) : false,
		maxAge: SESSION_TTL_S
	});
	return token;
}

export function destroySession(cookies: Cookies) {
	const token = cookies.get(SESSION_COOKIE);
	if (token) db.delete(sessions).where(eq(sessions.token, token)).run();
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

export function resolveSession(token: string | undefined): SessionUser | null {
	if (!token) return null;
	const row = db
		.select({
			id: users.id,
			username: users.username,
			role: users.role,
			avatarColor: users.avatarColor,
			expiresAt: sessions.expiresAt
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.token, token))
		.get();
	if (!row) return null;
	if (row.expiresAt < Math.floor(Date.now() / 1000)) {
		db.delete(sessions).where(eq(sessions.token, token)).run();
		return null;
	}
	return {
		id: row.id,
		username: row.username,
		role: row.role,
		avatarColor: row.avatarColor
	};
}

export function purgeExpiredSessions() {
	db.delete(sessions)
		.where(lt(sessions.expiresAt, Math.floor(Date.now() / 1000)))
		.run();
}

export function hasAnyUser() {
	return db.select({ id: users.id }).from(users).limit(1).get() !== undefined;
}

export function requireUser(locals: App.Locals): SessionUser {
	if (!locals.user) throw redirect(303, '/login');
	return locals.user;
}

export function requireAdmin(locals: App.Locals): SessionUser {
	const user = requireUser(locals);
	if (user.role !== 'admin') throw error(403, 'Admins only');
	return user;
}

export function requireApiUser(locals: App.Locals): SessionUser {
	if (!locals.user) throw error(401, 'Sign in required');
	return locals.user;
}

export function requireApiAdmin(locals: App.Locals): SessionUser {
	const user = requireApiUser(locals);
	if (user.role !== 'admin') throw error(403, 'Admins only');
	return user;
}

const AVATAR_COLORS = [
	'#3ea6ff',
	'#ff7043',
	'#ab47bc',
	'#26a69a',
	'#ffa726',
	'#ec407a',
	'#7e57c2',
	'#66bb6a'
];

export function pickAvatarColor(username: string) {
	let hash = 0;
	for (const char of username) hash = (hash * 31 + char.charCodeAt(0)) % 1000003;
	return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function validateCredentials(username: unknown, password: unknown) {
	if (typeof username !== 'string' || typeof password !== 'string') return 'Invalid form data.';
	const name = username.trim();
	if (name.length < 3 || name.length > 32) return 'Username must be 3–32 characters.';
	if (!/^[a-zA-Z0-9._-]+$/.test(name))
		return 'Username may only contain letters, numbers, dots, underscores and dashes.';
	if (password.length < 8) return 'Password must be at least 8 characters.';
	return null;
}
