import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { AiError, type AiCarousel } from './ai';
import { AUTO, FONTS, SIZES, TEMPLATES, THEMES, find } from './data';
import { makeSlide } from './generate';
import type { ContentSettings } from './types';

const ids = <T extends { id: string }>(list: T[]) => list.map((x) => x.id) as [string, ...string[]];

const CarouselSchema = z.object({
  topic: z.string(),
  look: z.object({
    themeId: z.enum(ids(THEMES)),
    fontId: z.enum(ids(FONTS)),
    sizeId: z.enum(ids(SIZES)),
    align: z.enum(['left', 'center']),
    decoration: z.enum(['none', 'dots', 'frame', 'corner']),
  }),
  slides: z.array(
    z.object({
      kind: z.enum(['cover', 'content', 'quote', 'cta']),
      kicker: z.string(),
      title: z.string(),
      body: z.string(),
      photo: z.object({
        use: z.boolean(),
        query: z.string(),
        placement: z.enum(['background', 'top']),
      }),
    }),
  ),
  caption: z.string(),
  hashtags: z.array(z.string()),
});

function lightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

const LOOK_GUIDE = [
  'Color themes (id: name, background, accent):',
  ...THEMES.map((t) => `- ${t.id}: ${t.name}, ${lightness(t.bg) < 0.5 ? 'dark' : 'light'} background ${t.bg}, accent ${t.accent}`),
  'Font pairings (id: description):',
  ...FONTS.map((f) => `- ${f.id}: ${f.label}`),
  'Sizes (id: use): portrait: 4:5 for Instagram and LinkedIn feed posts (the default); square: 1:1 feed posts; story: 9:16 for Stories, Reels and TikTok; landscape: 1.91:1 for X, Facebook or blog banners.',
  'Decorations: none, dots (dot grid in a corner), frame (thin border), corner (soft shapes in two corners).',
].join('\n');

const SYSTEM = `You plan complete social media carousels (Instagram, LinkedIn, TikTok) from one prompt, so the creator does not have to edit anything.

Follow the prompt exactly: its topic, number of slides, language, tone, audience, structure, wording it gives, and any style, color, font, size or photo wishes. When the prompt does not say, choose what suits the topic and platform best.

Writing rules: each slide is read in about three seconds on a phone. Headlines are short and concrete (ideally under 60 characters). Supporting text is one or two plain sentences (under 160 characters), or empty when the headline says it all. No emoji, no hashtags on slides, no invented statistics, studies or quotes attributed to real people. The first slide is a hook (kind "cover"). The last slide is a call to action (kind "cta"). Middle slides deliver the value (kind "content", or "quote" for a single standout line). The kicker is a 1-3 word label above the headline, such as "Tip 2" or "Step 1". Write slides, caption and hashtags in the prompt's language unless told otherwise. If no slide count is given, use 6-8 slides.

Photos: for each slide, write photo.query as a concrete visual stock photo search in English (2-4 words, things a camera can see, such as "woman laptop coffee shop"; never text, logos, brands or real people's names). Set photo.use to true where a photo helps. Use "background" for the cover, quotes and emotional slides (text sits on the darkened photo) and "top" for slides with more text (photo above the words). Vary the queries so slides do not repeat the same picture.

Look: pick from these exact ids.
${LOOK_GUIDE}`;

export async function writeCarousel(
  apiKey: string,
  c: ContentSettings,
  handle: string,
  signal?: AbortSignal,
): Promise<AiCarousel> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const prompt = c.prompt.trim() || `A carousel about ${c.topic || 'a topic of your choice'} in the style "${find(TEMPLATES, c.template).label}".`;
  const lines = [
    `Prompt from the creator:\n"""\n${prompt}\n"""`,
    c.slideCount > 0 ? `Number of slides: exactly ${c.slideCount}, including the cover and the call to action.` : '',
    c.tone !== AUTO ? `Tone: ${c.tone}` : '',
    c.language !== AUTO ? `Language: ${c.language}` : '',
    c.cta.trim() ? `Preferred call to action for the last slide (use it unless the prompt gives a different one): ${c.cta.trim()}` : '',
    handle ? `Creator handle, may be used in the call to action: ${handle}` : '',
    c.autoPhotos
      ? 'Stock photos: yes. Add photos where they help, or on every slide if the prompt asks for that. If the prompt asks for no photos, set photo.use to false everywhere.'
      : 'Stock photos: no. Set photo.use to false on every slide, but still write a photo.query for each.',
    'Also write a post caption (2-5 short paragraphs, line breaks allowed) and 5-8 relevant hashtags without the # sign.',
  ].filter(Boolean);

  let res;
  try {
    res = await client.beta.messages.parse(
      {
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: betaZodOutputFormat(CarouselSchema) },
        system: SYSTEM,
        messages: [{ role: 'user', content: lines.join('\n\n') }],
      },
      { signal },
    );
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError('That Anthropic API key was not accepted. Check it in Settings.');
    if (e instanceof Anthropic.RateLimitError) throw new AiError('Too many requests right now. Wait a moment and try again.');
    if (e instanceof Anthropic.APIUserAbortError) throw new AiError('Generation cancelled.');
    if (e instanceof Anthropic.APIConnectionError) throw new AiError('Could not reach the Claude API. Check your connection.');
    if (e instanceof Anthropic.APIError) throw new AiError(`The Claude API returned an error: ${e.message}`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new AiError('Claude declined to write this carousel. Try rewording the prompt.');
  const out = res.parsed_output;
  if (!out || !out.slides.length) throw new AiError('The reply could not be read. Please try again.');

  const slides = out.slides.map((s) => ({
    ...makeSlide(s.kind, s.kicker, s.title, s.body),
    imgMode: s.photo.placement,
    photoQuery: s.photo.query,
  }));
  const wantsPhoto = out.slides.map((s) => s.photo.use && c.autoPhotos);
  const tags = out.hashtags.map((h) => '#' + h.replace(/^#/, '').replace(/\s+/g, '')).join(' ');
  return {
    topic: out.topic,
    slides,
    wantsPhoto,
    look: out.look,
    caption: out.caption.trim() + (tags ? '\n\n' + tags : ''),
  };
}
