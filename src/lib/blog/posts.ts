import type { Article } from './render';
import balanceContent from '$lib/blog/content/balance.txt?article';
import gratitudeContent from '$lib/blog/content/gratitude.txt?article';
import serendipityContent from '$lib/blog/content/serendipity.txt?article';
import futureAiContent from '$lib/blog/content/future_ai.txt?article';
import onGrowthContent from '$lib/blog/content/on_growth_low_hanging_fruit_immortality.txt?article';
import theBlackBoxOfBiologyContent from '$lib/blog/content/the_black_box_of_biology.txt?article';
import whenForgettingIsNoLongerTheDefaultContent from '$lib/blog/content/when_forgetting_is_no_longer_the_default.txt?article';
import biotechHasADistributionProblemContent from '$lib/blog/content/biotech_has_a_distribution_problem.txt?article';
import memoryIsntLearningContent from '$lib/blog/content/memory_isnt_learning.txt?article';
import whatYouAttendToCannotBeStaticContent from '$lib/blog/content/what_you_attend_to_cannot_be_static.txt?article';
import theGeometryOfSurpriseContent from '$lib/blog/content/the_geometry_of_surprise.txt?article';
import pathsNotPointsContent from '$lib/blog/content/paths_not_points.txt?article';
import inferenceFilm from '$lib/blog/media/the-shape-of-inference.mp4?url';
import theShapeOfInferenceContent from '$lib/blog/content/the_shape_of_inference.txt?article';
import alignedAccelerationContent from '$lib/blog/content/aligned_acceleration.txt?article';
import whyILoveNewZealandContent from '$lib/blog/content/why_i_love_new_zealand.txt?article';

export type BlogTopic = 'AI' | 'Biology' | 'Society and life';

export type BlogPostEntry = {
	title: string;
	slug: string;
	/** The heading this essay sits under on the writing page. */
	topic: BlogTopic;
	date: string;
	content: Article;
	/** Hero illustration. Defaults to `/blog/<slug>.webp` when omitted. */
	image?: string;
	/** Optional short film, loaded only when opened. */
	teaser?: string;
	/** Pointer sweeps CMB static behind the hero (The Shape of Inference). */
	hiss?: boolean;
};

export const publishedBlogPosts: BlogPostEntry[] = [
	{
		title: 'Balance',
		slug: 'balance',
		topic: 'Society and life',
		date: '2024-11-19',
		content: balanceContent
	},
	{
		title: 'Gratitude & Hyperbolic Discounting',
		slug: 'gratitude_&_hyperbolic_discounting',
		topic: 'Society and life',
		date: '2024-12-18',
		content: gratitudeContent
	},
	{
		title: 'Serendipity & the Lonely Generation',
		slug: 'serendipity_&_the_lonely_generation',
		topic: 'Society and life',
		date: '2025-01-31',
		content: serendipityContent
	},
	{
		title: 'Where We Fit Into the Future of AI',
		slug: 'where_we_fit_into_the_future_of_ai',
		topic: 'AI',
		date: '2025-05-12',
		content: futureAiContent
	},
	{
		title: 'On Growth and the Low-Hanging Fruit of Immortality',
		slug: 'on_growth_and_the_low_hanging_fruit_of_immortality',
		topic: 'Biology',
		date: '2025-09-13',
		content: onGrowthContent
	},
	{
		title: 'The Black Box of Biology',
		slug: 'the_black_box_of_biology',
		topic: 'Biology',
		date: '2025-10-18',
		content: theBlackBoxOfBiologyContent
	},
	{
		title: 'When Forgetting Is No Longer the Default',
		slug: 'when_forgetting_is_no_longer_the_default',
		topic: 'Biology',
		date: '2025-10-22',
		content: whenForgettingIsNoLongerTheDefaultContent
	},
	{
		title: 'Biotech Has a Distribution Problem',
		slug: 'biotech_has_a_distribution_problem',
		topic: 'Biology',
		date: '2025-12-14',
		content: biotechHasADistributionProblemContent
	},
	{
		title: "Memory Isn't Learning",
		slug: 'memory_isnt_learning',
		topic: 'AI',
		date: '2026-03-31',
		content: memoryIsntLearningContent
	},
	{
		title: 'What You Attend to Cannot Be Static',
		slug: 'what_you_attend_to_cannot_be_static',
		topic: 'AI',
		date: '2026-04-13',
		content: whatYouAttendToCannotBeStaticContent
	},
	{
		title: 'The Geometry of Surprise',
		slug: 'the_geometry_of_surprise',
		topic: 'AI',
		date: '2026-04-23',
		content: theGeometryOfSurpriseContent
	},
	{
		title: 'The Shape of Inference',
		slug: 'the_shape_of_inference',
		topic: 'AI',
		date: '2026-09-07',
		content: theShapeOfInferenceContent,
		teaser: inferenceFilm,
		hiss: true
	},
	{
		title: 'Why I Love New Zealand',
		slug: 'why_i_love_new_zealand',
		topic: 'Society and life',
		date: '2026-12-31',
		content: whyILoveNewZealandContent
	}
];

export const draftBlogPosts: BlogPostEntry[] = [
	{
		title: 'Aligned Acceleration',
		slug: 'aligned-acceleration',
		topic: 'AI',
		date: '2026-09-14',
		content: alignedAccelerationContent
	},
	{
		title: 'Paths, Not Points',
		slug: 'paths_not_points',
		topic: 'AI',
		date: '2026-06-27',
		content: pathsNotPointsContent
	}
];

export const getBlogPostBySlug = (posts: BlogPostEntry[], slug: string) =>
	posts.find((blogPost) => blogPost.slug === slug) ?? null;
