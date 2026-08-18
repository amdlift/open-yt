import type { SessionUser } from '$lib/server/auth';

declare global {
	namespace App {
		interface Locals {
			user: SessionUser | null;
			theme: 'dark' | 'light';
		}
		interface PageData {
			user?: SessionUser | null;
		}
	}
}

export {};
