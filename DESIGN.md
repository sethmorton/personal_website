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

On the first visit the neuron grows from the cell body to the dots beside the essays. Links are readable and tappable from the start. The entrance doesn't replay when a reader returns. On desktop a branch travels into the margin as the contents nerve, and back when the reader returns. Phones keep the branches on the homepage and leave the reading margin clear.

By day a signal moves the ink as well as darkening it. Pointing at an essay plucks its branch, the twitch runs down to the cell body, which pumps, and the limbs draw in and let go. Running down the list strums the branches one after another. It fires once per visit, then stays wet and quiet while the pointer is there. The sizes are `KICK` and `FLINCH` in `inkNeurons.ts`. The essay dots and titles never move.

Night follows the visitor's clock (19:30 to 6:00) unless they choose the sun or moon. The choice is remembered. At night a drifting seed plants itself, roots spread and the tree grows towards the writing. At daybreak a seed carries the eye across to the neuron, which grows out to those same essays. Reduced motion shows the finished drawing immediately. Pictures made for light paper go through `--art` and `--art-blend`, which turn their ink light and let their paper disappear; give an image whose colors are data the class `heatmap` to keep them.

The cell grows over grass (`Grass.svelte`, `grass.ts`), which comes up last and can be counted blade by blade, after Rawls's grass counter on the philosophy page. A counted blade stays lit (`--charge`: dark wet ink by day, gold at night, as for the seed) and is remembered in the browser. Its words show only while someone is in the grass; on phones they end the page.

Article typography and note styles consume the same tokens in `BlogPost.svelte`. Existing illustration pixels and standalone animation HTML/canvas documents retain their own palettes; by day CSS tokens do not recolor those assets.

Keep the original hero for desktop and sharing. Rebuild the phone illustrations, including every frame of the horn, with `for f in static/blog/*.webp; do case "$f" in *.thumb.webp) continue;; esac; magick "$f" -coalesce -resize '640x400>' -quality 82 -define webp:method=6 "src/lib/blog/heroes/${f##*/}"; done`.

Blog figures use MP4 videos with static posters, pause outside the viewport, and start paused for reduced-motion users. Render directly from the original canvases with `CDP_URL=<Chromium debugging URL> node scripts/render-figures.mjs` (requires ffmpeg and a local server on port 5179). Output is 1280×800 at 24fps (the layered HAWF field uses 960×600); physics advances at 60Hz so lowering the delivery frame rate never slows the story. Pass `group/name` arguments to render only changed figures. The HAWF scene uses `static/anim/inference/helpers.html?capture` and requires WebGL. Videos and posters are imported from `src/lib/blog/anim/media/`, so Vite assigns content hashes and Vercel serves them under its immutable CDN asset path. The optional film uses the same delivery path. No Blob store or extra credential is required. The article shows one selected figure per section in both development and production, with no variant selector. Captions are short and contain no semicolons or simulation disclaimers. Posters and videos load on first entering the viewport. Figure controls have 44px touch targets. The optional article film is loaded only when its disclosure is opened.

Run `npm run check`, `npm run build`, and `CDP_URL=<Chromium debugging URL> BASE_URL=<local site URL> node scripts/check-publication.mjs` before publication. The browser check covers mobile overflow, publication redirects, server-rendered text, figure playback, and reduced motion. Keep scratch frames in `.render-cache/`, outside `static/`.

`.vercelignore` excludes `static/anim/` and `static/teaser/` from deployment uploads: these are local render sources, originals, and studies. The imported delivery files under `src/lib/blog/` remain in production. Keep originals in Git; do not make the public article depend on the excluded paths.

Every post can be saved as a PDF from the link opposite Back. Printing always uses the day palette on white, shows each figure's poster instead of its video, and sets sidenotes in brackets where they fall. Posters are chosen in `scripts/render-figures.mjs`.

For long historical essays, `[[pendulum: You | 1912 | -20 | 28]]` hangs a pendulum that swings from the last year's angle to this one's as the reader arrives (syntax in `render.ts`), `.plate.wide` opens a picture out past the text while the contents nerve steps aside, `.plate.beside` stands a caption next to a portrait plate, `.stat` holds one number against the whole, and `.turn` sets a question the essay turns on. Photographs and paintings take the class `photo`, so night dims them and never inverts them. A pendulum waits for `BlogPost.svelte` to see it and swings once. Plates and `.stat` settle in on CSS view timelines. All of it is simply still in print and with reduced motion.

Article markers can select a particular existing variant, for example `[[anim: cubic/springs]]` for the intuitive demonstration and `[[anim: cubic/ledger]]` for its cost comparison. A plain `[[anim: cubic]]` uses the group’s first variant.
