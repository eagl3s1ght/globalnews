import type { CategoryId, Emotion, TimeFocus } from '../shared/types';
import type { Env } from './env';

interface FeedSource {
  name: string;
  url: string;
  silo: string;
  defaultCategory: CategoryId;
}

export const RSS_FEEDS: FeedSource[] = [
  // Global
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', silo: 'global', defaultCategory: 'general' },
  { name: 'The Guardian World', url: 'https://www.theguardian.com/world/rss', silo: 'global', defaultCategory: 'general' },
  { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', silo: 'global', defaultCategory: 'general' },
  { name: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', silo: 'global', defaultCategory: 'tech' },
  { name: 'BBC Science & Environment', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', silo: 'global', defaultCategory: 'science' },
  { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', silo: 'global', defaultCategory: 'finance' },
  { name: 'The Guardian Environment', url: 'https://www.theguardian.com/environment/rss', silo: 'global', defaultCategory: 'environment' },
  // Regional silos
  { name: 'NPR US News', url: 'https://feeds.npr.org/1003/rss.xml', silo: 'us', defaultCategory: 'general' },
  { name: 'SVT Nyheter', url: 'https://www.svt.se/nyheter/rss.xml', silo: 'se', defaultCategory: 'general' },
  { name: 'BBC UK', url: 'https://feeds.bbci.co.uk/news/uk/rss.xml', silo: 'uk', defaultCategory: 'general' },
  { name: 'DW Top Stories', url: 'https://rss.dw.com/rdf/rss-en-top', silo: 'de', defaultCategory: 'general' },
  { name: 'France 24', url: 'https://www.france24.com/en/rss', silo: 'fr', defaultCategory: 'general' },
  { name: 'NHK World', url: 'https://www3.nhk.or.jp/rss/news/cat0.xml', silo: 'jp', defaultCategory: 'general' },
  { name: 'BBC Latin America', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml', silo: 'br', defaultCategory: 'general' },
  { name: 'BBC Asia / India', url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml', silo: 'in', defaultCategory: 'general' },
];

interface ParsedRssItem {
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  source: string;
  silo: string;
  category: CategoryId;
  emotion: Emotion;
  timeFocus: TimeFocus;
  aiEnriched: boolean;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractImageUrl(block: string): string | null {
  const mediaMatch =
    block.match(/<media:(?:thumbnail|content)[^>]+url=["']([^"']+)["']/i) ||
    block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i) ||
    block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (!mediaMatch) return null;
  const url = mediaMatch[1].replace(/&amp;/g, '&');
  return url.startsWith('http') ? url : null;
}

function classifyHeuristic(
  title: string,
  summary: string,
  defaultCategory: CategoryId
): { emotion: Emotion; timeFocus: TimeFocus; category: CategoryId } {
  const text = `${title} ${summary}`.toLowerCase();

  // Category detection
  let category: CategoryId = defaultCategory;
  if (/\b(ai|artificial intelligence|chip|software|cyber|robot|apple|google|openai|meta|startup|quantum|tech)\b/.test(text)) {
    category = 'tech';
  } else if (/\b(climate|emissions|wildfire|carbon|solar|wind energy|glacier|biodiversity|ocean|renewable)\b/.test(text)) {
    category = 'environment';
  } else if (/\b(nasa|space|scientist|study finds|researchers|vaccine|genome|medical|physics|mars|telescope)\b/.test(text)) {
    category = 'science';
  } else if (/\b(inflation|central bank|fed|stock|market|gdp|economy|tariff|trade|recession|billion|interest rate)\b/.test(text)) {
    category = 'finance';
  }

  // Time focus detection (Now vs Future vs Past)
  let timeFocus: TimeFocus = 'now';
  if (/\b(will |forecast|2027|2028|2030|plan to|plans to|roadmap|upcoming|next year|future|predicts|projected|set to launch|expected to)\b/.test(text)) {
    timeFocus = 'future';
  } else if (/\b(anniversary|decades ago|history of|archive|looking back|retrospective|remembering)\b/.test(text)) {
    timeFocus = 'past';
  }

  // Emotion detection (Joy / Fear / Hate-Conflict)
  const joyScore = (text.match(/\b(breakthrough|record high|peace|cure|agreement|celebrat|rescued|success|milestone|boost|wins|victory|historic deal|rebound|hope|clean energy|progress|approved|launch)\b/g) || []).length;
  const fearScore = (text.match(/\b(warning|crisis|threat|risk|crash|outbreak|emergency|alert|fear|storm|earthquake|recession|shortage|collapse|danger|cyberattack|flood|evacuat|uncertainty|strain)\b/g) || []).length;
  const hateScore = (text.match(/\b(war|attack|strike|clash|sanction|protest|conflict|accuses|condemns|backlash|feud|outrage|riot|killed|bombing|dispute|crackdown|hostile|tension|veto)\b/g) || []).length;

  let emotion: Emotion = 'fear';
  if (joyScore >= fearScore && joyScore >= hateScore && joyScore > 0) {
    emotion = 'joy';
  } else if (hateScore > fearScore && hateScore > 0) {
    emotion = 'hate';
  } else if (fearScore > 0) {
    emotion = 'fear';
  } else {
    // Deterministic gentle distribution for neutral headlines
    const hash = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    emotion = hash % 3 === 0 ? 'joy' : hash % 3 === 1 ? 'fear' : 'hate';
  }

  return { emotion, timeFocus, category };
}

function parseFeedXml(xml: string, feed: FeedSource, maxItems = 8): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemMatches = xml.match(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi) || [];

  for (const block of itemMatches.slice(0, maxItems)) {
    const rawTitle = extractTag(block, 'title');
    const title = decodeHtmlEntities(rawTitle);
    if (!title || title.length < 8) continue;

    let link = extractTag(block, 'link');
    if (!link) {
      const atomLink = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      link = atomLink ? atomLink[1] : '';
    }
    link = decodeHtmlEntities(link).trim();
    if (!link.startsWith('http')) continue;

    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      '';
    let summary = decodeHtmlEntities(rawDesc);
    if (summary.length > 320) {
      summary = summary.slice(0, 317).replace(/\s+\S*$/, '') + '…';
    }
    if (!summary) {
      summary = `Reported by ${feed.name}. Open the original dispatch for full coverage.`;
    }

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const imageUrl = extractImageUrl(block);
    const { emotion, timeFocus, category } = classifyHeuristic(title, summary, feed.defaultCategory);

    items.push({
      title,
      summary,
      url: link,
      imageUrl,
      publishedAt,
      source: feed.name,
      silo: feed.silo,
      category,
      emotion,
      timeFocus,
      aiEnriched: false,
    });
  }

  return items;
}

async function enrichWithGemini(
  items: ParsedRssItem[],
  apiKey: string
): Promise<ParsedRssItem[]> {
  if (!apiKey || items.length === 0) return items;

  const batch = items.slice(0, 20);
  const prompt = `You are an editorial classifier for GlobalNews. For each news item below, return a JSON array of objects with exact fields:
- index (number, matching input)
- summary (concise, neutral 1-2 sentence English summary, translating if the source is non-English)
- emotion ("joy" for breakthroughs/positive news, "fear" for risks/warnings/uncertainty, "hate" for conflict/disputes/outrage)
- timeFocus ("now" for unfolding current events, "future" for forecasts/plans/upcoming shifts, "past" for retrospectives/historical)
- category ("general" | "tech" | "science" | "finance" | "environment")

Items:
${JSON.stringify(
  batch.map((item, idx) => ({
    index: idx,
    title: item.title,
    summary: item.summary,
    source: item.source,
    silo: item.silo,
  }))
)}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      }
    );
    if (!res.ok) return items;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return items;
    const parsed = JSON.parse(rawText) as Array<{
      index: number;
      summary?: string;
      emotion?: Emotion;
      timeFocus?: TimeFocus;
      category?: CategoryId;
    }>;
    if (!Array.isArray(parsed)) return items;

    const validEmotions = new Set<Emotion>(['joy', 'fear', 'hate']);
    const validFocus = new Set<TimeFocus>(['now', 'future', 'past']);
    const validCats = new Set<CategoryId>(['general', 'tech', 'science', 'finance', 'environment']);

    for (const entry of parsed) {
      const target = batch[entry.index];
      if (!target) continue;
      if (entry.summary && typeof entry.summary === 'string' && entry.summary.trim().length > 15) {
        target.summary = entry.summary.trim();
      }
      if (entry.emotion && validEmotions.has(entry.emotion)) target.emotion = entry.emotion;
      if (entry.timeFocus && validFocus.has(entry.timeFocus)) target.timeFocus = entry.timeFocus;
      if (entry.category && validCats.has(entry.category)) target.category = entry.category;
      target.aiEnriched = true;
    }
  } catch (err) {
    console.warn('Gemini enrichment skipped due to error:', err);
  }

  return items;
}

export async function syncNewsFeeds(env: Env): Promise<{
  fetched: number;
  inserted: number;
  aiEnriched: number;
}> {
  const runId = crypto.randomUUID();
  const startedAt = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO sync_runs (id, started_at, status) VALUES (?, ?, 'running')`
  )
    .bind(runId, startedAt)
    .run();

  try {
    const results = await Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(feed.url, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'GlobalNews/3.0 (+https://globalnews.antonolsson.se)',
              Accept: 'application/rss+xml, application/xml, application/atom+xml, text/xml',
            },
          });
          if (!res.ok) return [];
          const xml = await res.text();
          return parseFeedXml(xml, feed, 6);
        } finally {
          clearTimeout(timeout);
        }
      })
    );

    const allItems: ParsedRssItem[] = [];
    const seenUrls = new Set<string>();
    for (const r of results) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) {
          if (!seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            allItems.push(item);
          }
        }
      }
    }

    // Filter out URLs already in DB before calling Gemini so we never waste tokens
    const existingRows = await env.DB.prepare(
      `SELECT url FROM articles ORDER BY created_at DESC LIMIT 600`
    ).all<{ url: string }>();
    const existingUrls = new Set((existingRows.results || []).map((r) => r.url));
    let newItems = allItems.filter((item) => !existingUrls.has(item.url));

    if (env.GEMINI_API_KEY && newItems.length > 0) {
      newItems = await enrichWithGemini(newItems, env.GEMINI_API_KEY);
    }

    let inserted = 0;
    let aiEnriched = 0;

    for (const item of newItems) {
      const id = crypto.randomUUID();
      const hotness = Math.round(55 + Math.random() * 40);
      const res = await env.DB.prepare(
        `INSERT OR IGNORE INTO articles
         (id, title, summary, emotion, category, source, url, image_url, published_at, time_focus, source_type, silo, hotness, ai_enriched)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'mainstream', ?, ?, ?)`
      )
        .bind(
          id,
          item.title,
          item.summary,
          item.emotion,
          item.category,
          item.source,
          item.url,
          item.imageUrl,
          item.publishedAt,
          item.timeFocus,
          item.silo,
          hotness,
          item.aiEnriched ? 1 : 0
        )
        .run();

      if ((res.meta?.changes ?? 0) > 0) {
        inserted++;
        if (item.aiEnriched) aiEnriched++;
      }
    }

    await env.DB.prepare(
      `UPDATE sync_runs SET finished_at = ?, fetched_count = ?, inserted_count = ?, ai_enriched_count = ?, status = 'ok' WHERE id = ?`
    )
      .bind(new Date().toISOString(), allItems.length, inserted, aiEnriched, runId)
      .run();

    return { fetched: allItems.length, inserted, aiEnriched };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await env.DB.prepare(
      `UPDATE sync_runs SET finished_at = ?, status = 'error', error = ? WHERE id = ?`
    )
      .bind(new Date().toISOString(), message, runId)
      .run();
    throw err;
  }
}
