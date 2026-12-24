<script lang="ts">
	import '../app.css';
	import { browser } from '$app/environment';
	import { beforeNavigate, afterNavigate, onNavigate } from '$app/navigation';
	import { PUBLIC_POSTHOG_KEY } from '$env/static/public';
	import { onMount } from 'svelte';
	import { paperScript, paperTone } from '$lib/lab/living';
	import { carry } from '$lib/lab/nerve';

	let { children } = $props();

	if (browser) {
		// PostHog (178 KB) loads after the page's load event and its next painted frame, so it never
		// competes with first paint. Events, and errors thrown before it arrives, queue in order.
		const early: unknown[] = [];
		const keep = (e: ErrorEvent | PromiseRejectionEvent) =>
			early.push('reason' in e ? e.reason : e.error);
		addEventListener('error', keep);
		addEventListener('unhandledrejection', keep);
		const loaded = new Promise<void>((r) => {
			const go = () => requestAnimationFrame(() => setTimeout(r));
			if (document.readyState === 'complete') go();
			else addEventListener('load', go, { once: true });
		})
			.then(() => import('posthog-js'))
			.then(({ default: posthog }) => {
				// Via our first-party proxy set up in hooks.server.ts.
				posthog.init(PUBLIC_POSTHOG_KEY, {
					api_host: '/relay-VzfJ', // proxied ingestion endpoint
					ui_host: 'https://us.posthog.com', // change to EU UI if needed
					capture_pageview: false,
					capture_pageleave: false,
					capture_exceptions: true,
					persistence: 'localStorage',
					person_profiles: 'always'
				});
				removeEventListener('error', keep);
				removeEventListener('unhandledrejection', keep);
				for (const err of early) posthog.captureException(err);
				return posthog;
			});
		// The URL is read now, not when PostHog arrives, so a queued event keeps its own page.
		const capture = (event: string) => {
			const url = location.href;
			loaded.then((posthog) => posthog.capture(event, { $current_url: url }));
		};
		beforeNavigate(() => capture('$pageleave'));
		afterNavigate(() => capture('$pageview'));
	}

	// The paper warms and cools with the time of day, on every page (theme.css holds the default).
	onMount(() => {
		const root = document.documentElement;
		const tone = () => root.style.setProperty('--paper', paperTone(new Date()));
		tone();
		const timer = setInterval(tone, 15 * 60e3);
		return () => {
			clearInterval(timer);
			root.style.removeProperty('--paper');
		};
	});

	// Crossfade between pages via the View Transitions API (no-op where unsupported). Between the
	// homepage and one of its essays, the essay's branch of the cell comes along above the fade.
	onNavigate((navigation) => {
		const fibre = carry(navigation.from?.url.pathname, navigation.to?.url.pathname);
		const complete = navigation.complete.then(fibre?.arrive, (e) => {
			fibre?.drop();
			throw e;
		});
		if (!document.startViewTransition) return void complete.catch(() => {});
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await complete;
			});
		});
	});
</script>

<svelte:head>
	{@html `<script>${paperScript()}</script>`}
</svelte:head>

<div class="min-h-screen">
	{@render children()}
</div>

<style>
	/* The fibre between two pages (nerve.ts) moves live over their crossfade. */
	:global(canvas.nerve) {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 10;
		pointer-events: none;
		view-transition-name: nerve;
	}
	:global(::view-transition-old(nerve)) {
		display: none;
	}
	:global(::view-transition-group(nerve)),
	:global(::view-transition-new(nerve)) {
		animation: none;
	}
</style>
