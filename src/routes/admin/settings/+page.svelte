<script lang="ts">
	import { enhance } from '$app/forms';
	import { SPONSOR_LABELS } from '$lib/sponsor-labels';
	import type { ActionData, PageData } from './$types';

	type Props = { data: PageData; form: ActionData };
	const { data, form }: Props = $props();

	const s = $derived(data.settings);
</script>

{#if form && 'error' in form && form.error}
	<div class="notice error">{form.error}</div>
{:else if form && 'saved' in form && form.saved}
	<div class="notice">Settings saved.</div>
{/if}

<form method="POST" use:enhance>
	<section class="panel">
		<h2>Instance</h2>
		<div class="form-grid">
			<label class="field">
				Name
				<input name="instanceName" value={s.instanceName} maxlength="40" required />
			</label>
			<label class="field">
				Data directory
				<input value={data.dataDir} readonly />
			</label>
		</div>
		<label class="check">
			<input type="checkbox" name="registrationOpen" checked={s.registrationOpen} />
			Let anyone create an account from the sign-in page
		</label>
	</section>

	<section class="panel">
		<h2>Defaults for new sources</h2>
		<div class="form-grid">
			<label class="field">
				Quality
				<select name="defaultQuality" value={s.defaultQuality}>
					{#each data.qualities as quality (quality)}
						<option value={quality}>{quality === 'audio' ? 'Audio only' : quality}</option>
					{/each}
				</select>
			</label>

			<label class="field">
				Keep videos for
				<select
					name="defaultRetentionDays"
					value={s.defaultRetentionDays === null ? 'forever' : String(s.defaultRetentionDays)}
				>
					<option value="7">1 week</option>
					<option value="14">2 weeks</option>
					<option value="30">1 month</option>
					<option value="90">3 months</option>
					<option value="180">6 months</option>
					<option value="365">1 year</option>
					<option value="forever">Keep forever</option>
				</select>
			</label>

			<label class="field">
				Backfill window (days)
				<input
					name="defaultBackfillDays"
					type="number"
					min="1"
					max="3650"
					value={s.defaultBackfillDays}
				/>
			</label>
		</div>
	</section>

	<section class="panel">
		<h2>Downloading</h2>
		<div class="form-grid">
			<label class="field">
				Check sources every (minutes)
				<input
					name="syncIntervalMinutes"
					type="number"
					min="15"
					max="10080"
					value={s.syncIntervalMinutes}
				/>
			</label>

			<label class="field">
				Concurrent downloads
				<input
					name="maxConcurrentDownloads"
					type="number"
					min="1"
					max="8"
					value={s.maxConcurrentDownloads}
				/>
			</label>

			<label class="field">
				Speed limit (KB/s, 0 = unlimited)
				<input name="rateLimitKbps" type="number" min="0" value={s.rateLimitKbps} />
			</label>

			<label class="field">
				Subtitle languages
				<input name="subtitleLangs" value={s.subtitleLangs} placeholder="en.*" />
			</label>

			<label class="field">
				yt-dlp player clients
				<input name="playerClients" value={s.playerClients} placeholder="android,web_safari" />
			</label>
		</div>

		<p class="hint">
			YouTube periodically blocks whichever client yt-dlp tries first, which shows up as
			<code>HTTP Error 403</code> on every download. Reordering this list — or updating yt-dlp — is normally
			the fix. Leave it empty to use yt-dlp's own defaults.
		</p>

		<label class="check">
			<input type="checkbox" name="downloadSubtitles" checked={s.downloadSubtitles} />
			Download subtitles (including auto-generated)
		</label>

		<label class="check">
			<input type="checkbox" name="useCookies" checked={s.useCookies} />
			Use <code>{data.cookiesPath}</code>
			{#if data.cookiesPresent}
				<span class="ok">file found</span>
			{:else}
				<span class="warn">no file yet</span>
			{/if}
		</label>
		<p class="hint">
			A cookies.txt export lets yt-dlp fetch age-restricted videos and get past bot checks. Place
			the file at the path above and enable the box.
		</p>
	</section>

	<section class="panel">
		<h2>SponsorBlock</h2>
		<p class="hint">
			Segment data is fetched from sponsor.ajay.app after each download and drawn on the player
			timeline. Uncheck everything to disable the lookup entirely.
		</p>

		<div class="categories">
			{#each data.sponsorCategories as category (category)}
				<label class="check">
					<input
						type="checkbox"
						name="sponsor_{category}"
						checked={s.sponsorblockCategories.includes(category)}
					/>
					{SPONSOR_LABELS[category] ?? category}
				</label>
			{/each}
		</div>

		<label class="check">
			<input type="checkbox" name="autoSkipSponsors" checked={s.autoSkipSponsors} />
			Skip these segments automatically during playback
		</label>
	</section>

	<div class="save">
		<button class="pill pill--primary" type="submit">Save settings</button>
	</div>
</form>

<style>
	.notice {
		padding: 10px 12px;
		margin-bottom: 16px;
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-size: 13px;
	}

	.notice.error {
		background: rgba(255, 0, 51, 0.12);
		color: #ff6b81;
	}

	:global(.panel) .check {
		margin-top: 12px;
	}

	.hint {
		margin: 8px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 18px;
		max-width: 640px;
	}

	code {
		padding: 1px 5px;
		border-radius: 4px;
		background: var(--chip-bg);
		font-size: 12px;
	}

	.ok {
		color: #00d400;
		font-size: 12px;
	}

	.warn {
		color: var(--text-faint);
		font-size: 12px;
	}

	.categories {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 4px 16px;
		margin-top: 12px;
	}

	.save {
		display: flex;
		justify-content: flex-end;
		padding-bottom: 40px;
	}
</style>
