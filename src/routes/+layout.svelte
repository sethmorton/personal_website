<script lang="ts">
	import '../app.css';
	import { browser } from '$app/environment';
	import { beforeNavigate, afterNavigate, onNavigate } from '$app/navigation';
	import { PUBLIC_POSTHOG_KEY } from '$env/static/public';
	import { onMount } from 'svelte';
	import { lightScript, relight } from '$lib/lab/daylight';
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

	// The light follows the clock on every page.
	onMount(() => {
		const timer = setInterval(relight, 15 * 60e3);
		return () => clearInterval(timer);
	});

	onNavigate((navigation) => {
		const fibre = carry(navigation.from?.url.pathname, navigation.to?.url.pathname);
		if (fibre) void navigation.complete.then(fibre.arrive, fibre.drop);
	});
</script>

<svelte:head>
	{@html `<script>${lightScript()}</script>`}
</svelte:head>

<div class="min-h-screen">
	{@render children()}
</div>

<style>
	:global(canvas.nerve) {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 10;
		pointer-events: none;
	}
</style>
