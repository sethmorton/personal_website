<script lang="ts">
	import { page } from '$app/stores';
	import { selectedWriting } from '$lib/data/writing';
	import world from '$lib/lab/neuron-world.webp';

	const missing = $derived($page.status === 404);
	const title = $derived(missing ? 'Page not found' : 'Something went wrong');
	const tips = [
		[22.41, 13.2],
		[31.96, 12.7],
		[46.45, 15.31],
		[63.63, 20.64],
		[80.88, 27.51]
	];
</script>

<svelte:head>
	<title>{$page.status} · {title} — Seth Morton</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<div class="message">
		<h1><span>{$page.status}</span>{title}</h1>
		<a class="home" href="/" aria-label="Back to Earth — Seth Morton’s homepage">
			<svg viewBox="0 0 24 20" width="22" height="18" fill="none" aria-hidden="true">
				<path d="M22 10H2m7-7-7 7 7 7" stroke="currentColor" stroke-width="1.5" />
			</svg>
			Back to Earth
		</a>
	</div>
	<nav aria-label="Selected writing">
		<img src={world} width="1650" height="1800" alt="" fetchpriority="high" />
		{#each selectedWriting.slice(0, tips.length) as post, i}
			<a
				href={post.href}
				class="star"
				style:left="{tips[i][0]}%"
				style:top="{tips[i][1]}%"
				style:--delay="{-i * 1.4}s"
				aria-label={post.title}
			></a>
			<span aria-hidden="true">{post.title}</span>
		{/each}
	</nav>
</main>

<style>
	main {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 100vh;
		min-height: 100dvh;
		padding-bottom: 4svh;
		overflow: hidden;
		color: #fff7dc;
		background: #0a1d37 url('$lib/lab/horizon.webp') center bottom / max(100%, 125dvh) 100%
			no-repeat;
	}
	.message {
		width: min(33vw, 54svh);
		text-align: center;
		padding-bottom: 5svh;
	}
	h1 {
		font: italic 400 clamp(1.25rem, 3.5svh, 3.5rem) / 1.3 var(--font-body);
		text-wrap: balance;
	}
	h1 span {
		display: block;
		font: 400 min(16vw, 25svh) / 1.1 var(--font-display);
		letter-spacing: -0.055em;
		padding-right: 0.055em;
		margin-bottom: 0.07em;
	}
	.home {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.65em;
		margin-top: clamp(1.25rem, 4svh, 3rem);
		padding: 0.68em 1.35em;
		min-height: 44px;
		color: #102740;
		background: #fff1c9;
		border-radius: 3em;
		font: 500 clamp(1rem, 2.1svh, 1.6rem) / 1.35 var(--font-ui);
	}
	.home:hover {
		background: #ffdb83;
	}
	a:focus-visible {
		outline-color: #fff1c9;
	}
	nav {
		position: relative;
		width: min(55vw, 84svh);
	}
	img {
		width: 100%;
		pointer-events: none;
	}
	.star {
		position: absolute;
		display: grid;
		place-items: center;
		translate: -50% -50%;
		width: clamp(26px, 9.4%, 54px);
		aspect-ratio: 1;
		border-radius: 50%;
	}
	.star::before {
		content: '';
		width: clamp(8px, 1.8svh, 22px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: #ffda79;
		box-shadow: 0 0 0.6em #ffb533, 0 0 1.8em #ffbc4280;
	}
	nav span {
		position: absolute;
		bottom: 91%;
		left: 50%;
		translate: -50% 0;
		text-align: center;
		width: 86%;
		font: 400 clamp(1rem, 2.2svh, 1.6rem) / 1.35 var(--font-body);
		text-wrap: balance;
		pointer-events: none;
		opacity: 0;
	}
	.star:hover + span,
	nav:not(:has(.star:hover)) .star:focus-visible + span {
		opacity: 1;
	}
	.star:is(:hover, :focus-visible)::before {
		background: white;
		scale: 1.4;
	}
	@media (max-aspect-ratio: 1/1) {
		main {
			flex-direction: column;
			padding: 3svh 0 7svh;
		}
		.message {
			padding: 0 1rem max(2.25rem, 4svh);
			width: 100%;
		}
		h1 span {
			font-size: min(28vw, 14svh);
		}
		h1 {
			font-size: clamp(1.15rem, 2.7svh, 2.25rem);
		}
		.home {
			margin-top: 2.5svh;
		}
		nav {
			width: min(105vw, 51svh);
		}
		.star::before {
			width: min(3vw, 1.4svh);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		nav {
			animation: float 9s ease-in-out infinite alternate;
		}
		nav:is(:has(.star:hover), :focus-within) {
			animation-play-state: paused;
		}
		.star::before {
			animation: glint 4s ease-in-out var(--delay) infinite;
			transition: scale var(--motion-fast);
		}
		.home svg {
			transition: translate var(--motion-fast) var(--ease-out);
		}
		.home:is(:hover, :focus-visible) svg {
			translate: -3px;
		}
	}
	@keyframes float {
		from { transform: translateY(-1svh); }
		to { transform: translateY(1svh); }
	}
	@keyframes glint {
		50% { opacity: 0.42; }
	}
</style>
