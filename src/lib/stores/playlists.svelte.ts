import { toasts } from './toasts.svelte';

type PlaylistWithMembers = {
	id: number;
	name: string;
	isWatchLater: boolean;
	videoIds: number[];
};

class Playlists {
	all = $state<PlaylistWithMembers[]>([]);
	private loaded = false;
	private inflight: Promise<void> | null = null;

	async load(force = false) {
		if (this.loaded && !force) return;
		this.inflight ??= this.fetchAll();
		await this.inflight;
		this.inflight = null;
	}

	private async fetchAll() {
		const res = await fetch('/api/playlists?withItems=1');
		if (!res.ok) return;
		this.all = (await res.json()) as PlaylistWithMembers[];
		this.loaded = true;
	}

	contains(playlistId: number, videoId: number) {
		return this.all.find((p) => p.id === playlistId)?.videoIds.includes(videoId) ?? false;
	}

	inAny(videoId: number) {
		return this.all.some((p) => p.videoIds.includes(videoId));
	}

	toggleLocal(playlistId: number, videoId: number, present: boolean) {
		this.all = this.all.map((playlist) =>
			playlist.id !== playlistId
				? playlist
				: {
						...playlist,
						videoIds: present
							? [...playlist.videoIds, videoId]
							: playlist.videoIds.filter((id) => id !== videoId)
					}
		);
	}

	/** "Watch later" is created lazily the first time something is saved to it. */
	async quickSave(videoId: number, kind: 'watch') {
		await this.load();
		let target = this.all.find((playlist) => playlist.isWatchLater);

		if (!target) {
			const created = await fetch('/api/playlists', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name: 'Watch later', isWatchLater: kind === 'watch' })
			});
			if (!created.ok) {
				toasts.push('Could not create Watch later.');
				return;
			}
			target = { ...((await created.json()) as PlaylistWithMembers), videoIds: [] };
			this.all = [...this.all, target];
		}

		const already = target.videoIds.includes(videoId);
		const res = await fetch(`/api/playlists/${target.id}/items`, {
			method: already ? 'DELETE' : 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId })
		});
		if (!res.ok) {
			toasts.push('Could not update Watch later.');
			return;
		}
		this.toggleLocal(target.id, videoId, !already);
		toasts.push(already ? 'Removed from Watch later' : 'Saved to Watch later');
	}

	async create(name: string) {
		const res = await fetch('/api/playlists', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name })
		});
		if (!res.ok) {
			toasts.push('Could not create that playlist.');
			return null;
		}
		const created = { ...((await res.json()) as PlaylistWithMembers), videoIds: [] };
		this.all = [...this.all, created];
		return created;
	}
}

export const playlists = new Playlists();
