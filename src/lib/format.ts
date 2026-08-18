export function formatDuration(totalSeconds: number | null | undefined) {
	if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds))
		return '';
	const seconds = Math.max(0, Math.round(totalSeconds));
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatCompact(value: number | null | undefined) {
	if (value === null || value === undefined) return '';
	if (value < 1000) return String(value);
	const units = [
		{ limit: 1e12, suffix: 'B' },
		{ limit: 1e9, suffix: 'M' },
		{ limit: 1e6, suffix: 'K' }
	];
	for (const { limit, suffix } of units) {
		if (value >= limit / 1000) {
			const scaled = value / (limit / 1000);
			return `${scaled >= 100 ? Math.round(scaled) : scaled.toFixed(1).replace(/\.0$/, '')}${suffix}`;
		}
	}
	return String(value);
}

export function formatViews(value: number | null | undefined) {
	if (value === null || value === undefined) return '';
	return `${formatCompact(value)} view${value === 1 ? '' : 's'}`;
}

const UNITS: [number, Intl.RelativeTimeFormatUnit][] = [
	[60, 'second'],
	[3600, 'minute'],
	[86400, 'hour'],
	[86400 * 7, 'day'],
	[86400 * 30, 'week'],
	[86400 * 365, 'month'],
	[Number.POSITIVE_INFINITY, 'year']
];

const DIVISORS: Record<string, number> = {
	second: 1,
	minute: 60,
	hour: 3600,
	day: 86400,
	week: 86400 * 7,
	month: 86400 * 30,
	year: 86400 * 365
};

export function timeAgo(input: string | number | null | undefined, nowMs = Date.now()) {
	if (input === null || input === undefined) return '';
	const ms = typeof input === 'number' ? input * 1000 : Date.parse(`${input}T00:00:00Z`);
	if (!Number.isFinite(ms)) return '';

	const deltaS = Math.max(1, Math.floor((nowMs - ms) / 1000));
	const unit = UNITS.find(([limit]) => deltaS < limit)?.[1] ?? 'year';
	const amount = Math.max(1, Math.floor(deltaS / DIVISORS[unit]));
	return `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;
}

export function formatBytes(bytes: number | null | undefined) {
	if (!bytes) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
	const value = bytes / 1024 ** exponent;
	return `${value >= 100 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatDateLong(input: string | null | undefined) {
	if (!input) return '';
	const ms = Date.parse(`${input}T00:00:00Z`);
	if (!Number.isFinite(ms)) return '';
	return new Date(ms).toLocaleDateString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export function initials(name: string) {
	return name.trim().slice(0, 1).toUpperCase() || '?';
}

export function timecodeToSeconds(timecode: string) {
	const parts = timecode.split(':').map(Number);
	if (parts.some((part) => !Number.isFinite(part))) return null;
	return parts.reduce((total, part) => total * 60 + part, 0);
}
