# Site design

Edit `src/lib/styles/theme.css` to change the shared palette, fonts, type scale, page widths, spacing, or motion timings. It is imported once by `src/app.css`.

- `--paper`, `--ink`, `--muted`, `--blue`, `--rule`: page and text colors. Hover and note colors derive from these.
- `--font-display`: names, page headings, and entry titles (Georgia).
- `--font-body`: biographies and article prose (Literata).
- `--font-ui`: summaries, dates, captions, and navigation (Source Sans 3).
- `--font-code`: actual code (IBM Plex Mono).
- `--page-width`, `--reading-width`: centered page and article widths.
- `--text-*`, `--space-*`, `--motion-*`: shared size, spacing, and timing controls.

Font downloads are declared once in `src/app.css`. If introducing a new web font, update that import as well as its theme token. Tailwind font utilities also resolve to the theme variables.

Use `ContentLink.svelte` for essay and project entries. Its title, description/date, focus, and hover styles live in `src/app.css`; a change there updates the homepage, writing index, drafts index, and projects together. Hover changes title color and moves the arrow; it never moves text or highlights a whole row.

Use `site-page`, `page-nav`, `page-header`, `page-title`, `page-description`, and `page-footer` for regular pages. Keep page-specific composition local. The homepage alone fits a normal desktop viewport; longer pages scroll naturally. Reduced-motion users get no entrance or hover movement.

Loading the homepage is the neuron growing: its branches set out from the cell body and each essay comes out of its dot when its branch gets there (`src/lib/lab/grow.ts`, `ink.css`). It takes about two seconds, any scroll, key or press finishes it, and it does not replay when a reader comes back from another page. Following an essay carries its branch into the margin as the contents nerve (`nerve.ts`, `BlogToc.svelte`), and going back returns it to the cell. The neuron is drawn with WebGL 2 by one renderer at every moment, growing, settled and travelling, so change how it looks in `inkGl.ts`; `surface.ts` keeps its canvases between pages, and without WebGL 2 it shows a still drawing made with the 2D strokes in `ink.ts` (which also draw the share card).

After dark by the visitor's clock (19:30 to 6:00), or once they press the sun, the whole site is night: `daylight.ts` puts `data-night` on the root before first paint and the tokens under it in `theme.css` do the rest, so use tokens rather than literal colors. On the homepage the moon turns it back; the choice is kept and beats the clock. The same plate is then stood upright as a tree (`fitTree` in `fit.ts`), drawn by the same renderer in light ink: a seed falls in the first 640ms (`Seed.svelte`), the tree grows out of it, and each essay's dot opens as a blossom (`Blossom.svelte`). Pictures made for light paper go through `--art` and `--art-blend`, which turn their ink light and let their paper disappear; give an image whose colors are data the class `heatmap` to keep them.

The cell grows over grass (`Grass.svelte`, `grass.ts`), which comes up last and can be counted blade by blade, after Rawls's grass counter on the philosophy page. A counted blade stays gold (`--gold`, otherwise only the sun and the night's blossoms and seed) and is remembered in the browser. Its words show only while someone is in the grass; on phones they end the page.

Article typography and note styles consume the same tokens in `BlogPost.svelte`. Existing illustration pixels and standalone animation HTML/canvas documents retain their own palettes; by day CSS tokens do not recolor those assets.

Blog figures use MP4 videos with static posters, pause outside the viewport, and start paused for reduced-motion users. Render directly from the original canvases with `CDP_URL=<Chromium debugging URL> node scripts/render-figures.mjs` (requires ffmpeg and a local server on port 5179). Output is 1280×800 at 24fps (the layered HAWF field uses 960×600); physics advances at 60Hz so lowering the delivery frame rate never slows the story. Pass `group/name` arguments to render only changed figures. The HAWF scene uses `static/anim/inference/helpers.html?capture` and requires WebGL. Videos and posters are imported from `src/lib/blog/anim/media/`, so Vite assigns content hashes and Vercel serves them under its immutable CDN asset path. The optional film uses the same delivery path. No Blob store or extra credential is required. The article shows one selected figure per section in both development and production, with no variant selector. Captions are short and contain no semicolons or simulation disclaimers. Posters and videos load on first entering the viewport. Figure controls have 44px touch targets. The optional article film is loaded only when its disclosure is opened.

Run `npm run check`, `npm run build`, and `CDP_URL=<Chromium debugging URL> BASE_URL=<local site URL> node scripts/check-publication.mjs` before publication. The browser check covers mobile overflow, publication redirects, server-rendered text, figure playback, and reduced motion. Keep scratch frames in `.render-cache/`, outside `static/`.

`.vercelignore` excludes `static/anim/` and `static/teaser/` from deployment uploads: these are local render sources, originals, and studies. The imported delivery files under `src/lib/blog/` remain in production. Keep originals in Git; do not make the public article depend on the excluded paths.

Article markers can select a particular existing variant, for example `[[anim: cubic/springs]]` for the intuitive demonstration and `[[anim: cubic/ledger]]` for its cost comparison. A plain `[[anim: cubic]]` uses the group’s first variant.
