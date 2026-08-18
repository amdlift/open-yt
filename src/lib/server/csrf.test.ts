import { describe, expect, it } from 'vitest';
import { isCrossSiteRequest, isForwardedHttps, requestHost, UNSAFE_METHODS } from './csrf';

describe('isCrossSiteRequest', () => {
	it('accepts a matching origin over http', () => {
		expect(isCrossSiteRequest('http://localhost:3000', 'localhost:3000')).toBe(false);
	});

	it('accepts a matching origin over https', () => {
		expect(isCrossSiteRequest('https://yt.example.com', 'yt.example.com')).toBe(false);
	});

	/** The whole point: the scheme must not decide the verdict. */
	it('ignores the scheme when the host matches', () => {
		expect(isCrossSiteRequest('http://yt.example.com', 'yt.example.com')).toBe(false);
		expect(isCrossSiteRequest('https://localhost:3000', 'localhost:3000')).toBe(false);
	});

	it('rejects a different host', () => {
		expect(isCrossSiteRequest('https://evil.example', 'yt.example.com')).toBe(true);
	});

	it('rejects a different port on the same hostname', () => {
		expect(isCrossSiteRequest('http://localhost:9999', 'localhost:3000')).toBe(true);
	});

	it('rejects a subdomain that is not the host', () => {
		expect(isCrossSiteRequest('https://evil.yt.example.com', 'yt.example.com')).toBe(true);
	});

	it('rejects an opaque origin', () => {
		expect(isCrossSiteRequest('null', 'localhost:3000')).toBe(true);
	});

	it('rejects an unparseable origin', () => {
		expect(isCrossSiteRequest('not a url', 'localhost:3000')).toBe(true);
	});

	it('rejects when there is no host to compare against', () => {
		expect(isCrossSiteRequest('http://localhost:3000', null)).toBe(true);
	});

	it('allows a client that sends no origin at all', () => {
		expect(isCrossSiteRequest(null, 'localhost:3000')).toBe(false);
	});
});

describe('requestHost', () => {
	it('prefers the forwarded host', () => {
		const headers = new Headers({ host: 'localhost:3000', 'x-forwarded-host': 'yt.example.com' });
		expect(requestHost(headers)).toBe('yt.example.com');
	});

	it('takes the first entry of a forwarded chain', () => {
		const headers = new Headers({ 'x-forwarded-host': 'yt.example.com, inner:3000' });
		expect(requestHost(headers)).toBe('yt.example.com');
	});

	it('falls back to the host header', () => {
		expect(requestHost(new Headers({ host: 'localhost:3000' }))).toBe('localhost:3000');
	});

	it('returns null when neither header is present', () => {
		expect(requestHost(new Headers())).toBeNull();
	});
});

describe('isForwardedHttps', () => {
	it('detects https', () => {
		expect(isForwardedHttps(new Headers({ 'x-forwarded-proto': 'https' }))).toBe(true);
		expect(isForwardedHttps(new Headers({ 'x-forwarded-proto': 'HTTPS' }))).toBe(true);
		expect(isForwardedHttps(new Headers({ 'x-forwarded-proto': 'https, http' }))).toBe(true);
	});

	it('treats plain http and a missing header as not secure', () => {
		expect(isForwardedHttps(new Headers({ 'x-forwarded-proto': 'http' }))).toBe(false);
		expect(isForwardedHttps(new Headers())).toBe(false);
	});
});

describe('UNSAFE_METHODS', () => {
	it('covers the mutating verbs and nothing else', () => {
		for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
			expect(UNSAFE_METHODS.has(method)).toBe(true);
		}
		for (const method of ['GET', 'HEAD', 'OPTIONS']) {
			expect(UNSAFE_METHODS.has(method)).toBe(false);
		}
	});
});
