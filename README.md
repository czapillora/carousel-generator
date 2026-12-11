# Carousel Generator

A standalone web app for making Instagram and LinkedIn carousels. Everything runs in the browser, with no server or account.

## Run it

```bash
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). `npm run build` makes a static site in `dist/` that you can host anywhere.

## Publish on GitHub Pages

Every push to `main` builds the app and publishes it with `.github/workflows/deploy.yml`. Switch it on once: in the repository go to **Settings → Pages**, and under **Build and deployment → Source** choose **GitHub Actions**. Then run the workflow from the **Actions** tab (Deploy to GitHub Pages → Run workflow), or push any change. The app appears at `https://<your-user>.github.io/<repo-name>/`.

## What it does

- **From a prompt**: describe the carousel in your own words (topic, number of slides, language, tone, colors, fonts, size, photos, last-slide message). Claude plans every slide, picks the look and a stock photo search for each slide, and writes a caption with hashtags. The app then downloads matching photos from Pexels or Pixabay (free, no watermarks, no credit line required) straight into the slides. Nothing needs editing, though you can fine-tune any slide or press "Try another photo".
- **Keys**: AI writing needs your own Anthropic API key. Automatic photos need a free [Pexels](https://www.pexels.com/api/) or [Pixabay](https://pixabay.com/api/docs/) API key. Add both under Settings. They stay in your browser.
- **From my points**: one line per slide, no AI needed.
- **Brand kit**: logo, handle, 4 brand colors and brand fonts, saved in your browser and reusable on every carousel.
- **Look**: 20 color themes plus your Brand theme, 8 font pairings, 4 sizes (4:5, 1:1, 9:16, 1.91:1), left or centered text, decorations, text size, and toggles for slide numbers, the swipe hint, handle and logo, and a progress bar. "Shuffle look" picks a random combination.
- **Slides**: cover, content, quote and call-to-action types. Edit, reorder, add, duplicate or delete slides. Add a photo as a full background or above the text, or put one photo behind every slide.
- **Downloads**: one PNG, all PNGs in a ZIP (with caption.txt), a PDF for LinkedIn document posts, and a video (MP4 or WebM, depending on the browser) with slide, fade or zoom transitions for Reels, TikTok or Stories.
- Links to search free stock photos on Unsplash, Pexels and Pixabay.
- Your work saves automatically in the browser.

## Notes

- The AI uses Claude Opus 5.5 at medium effort, with refusal fallbacks on. Change it in `src/claude.ts`.
- Photos are shrunk to 1600 px so projects fit in browser storage. If they still don't fit, the app tells you, and only the photos are left out of the saved copy.
- Fonts are bundled with the app (via Fontsource), so exports look the same offline.
