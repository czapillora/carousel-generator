import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { AiError } from './ai';
import { TEMPLATES, find } from './data';
import { makeSlide } from './generate';
import type { ContentSettings, Slide } from './types';

const CarouselSchema = z.object({
  slides: z.array(
    z.object({
      kind: z.enum(['cover', 'content', 'quote', 'cta']),
      kicker: z.string(),
      title: z.string(),
      body: z.string(),
    }),
  ),
  caption: z.string(),
  hashtags: z.array(z.string()),
});

/** Writes the carousel with Claude, straight from the browser with the user's own API key. */
export async function writeCarousel(
  apiKey: string,
  c: ContentSettings,
  handle: string,
  signal?: AbortSignal,
): Promise<{ slides: Slide[]; caption: string }> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const tpl = find(TEMPLATES, c.template);
  const count = Math.max(3, Math.min(15, c.slideCount));
  const system =
    'You write social media carousels (Instagram and LinkedIn). Each slide is read in about three seconds on a phone, ' +
    'so headlines are short and concrete (ideally under 60 characters) and supporting text is one or two plain sentences ' +
    '(under 160 characters). No emoji, no hashtags on slides, no invented statistics or quotes attributed to real people. ' +
    'The first slide is a hook (kind "cover"), the last slide is a call to action (kind "cta"), the middle slides deliver ' +
    'the value (kind "content", or "quote" for a single standout line). The kicker is a 1-3 word label shown above the headline, ' +
    'such as "Tip 2" or "Step 1". Write the slides, caption and hashtags in the requested language.';
  const lines = [
    `Topic: ${c.topic || 'general'}`,
    `Format: ${tpl.label}`,
    `Number of slides: exactly ${count}, including the cover and the call-to-action slide`,
    `Tone: ${c.tone}`,
    `Language: ${c.language}`,
    c.audience ? `Audience: ${c.audience}` : '',
    c.cta ? `Call to action for the last slide: ${c.cta}` : '',
    handle ? `Creator handle (may be used in the CTA): ${handle}` : '',
    c.points.trim() ? `Points the creator wants covered (use and improve them):\n${c.points.trim()}` : '',
    c.notes.trim() ? `Extra notes: ${c.notes.trim()}` : '',
    'Also write a post caption (2-5 short paragraphs, may use line breaks) and 5-8 relevant hashtags without the # sign.',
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
        system,
        messages: [{ role: 'user', content: lines.join('\n') }],
      },
      { signal },
    );
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError('That API key was not accepted. Check it in Settings.');
    if (e instanceof Anthropic.RateLimitError) throw new AiError('Too many requests right now. Wait a moment and try again.');
    if (e instanceof Anthropic.APIConnectionError) throw new AiError('Could not reach the Claude API. Check your connection.');
    if (e instanceof Anthropic.APIUserAbortError) throw new AiError('Generation cancelled.');
    if (e instanceof Anthropic.APIError) throw new AiError(`The Claude API returned an error: ${e.message}`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new AiError('Claude declined to write this carousel. Try rewording the topic.');
  const out = res.parsed_output;
  if (!out || !out.slides.length) throw new AiError('The reply could not be read. Please try again.');

  const slides = out.slides.map((s) => makeSlide(s.kind, s.kicker, s.title, s.body));
  const tags = out.hashtags.map((h) => '#' + h.replace(/^#/, '').replace(/\s+/g, '')).join(' ');
  return { slides, caption: out.caption.trim() + (tags ? '\n\n' + tags : '') };
}
