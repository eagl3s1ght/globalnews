import type { CategoryId, Emotion, TimeFocus } from '../shared/types';
import type { Env } from './env';

export interface FeedSource {
  name: string;
  url: string;
  silo: string;
  defaultCategory: CategoryId;
  /** True for international wire feeds that report globally rather than domestically */
  isInternationalWire: boolean;
}

export const RSS_FEEDS: FeedSource[] = [
  // Global international wires
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/rss.xml', silo: 'global', defaultCategory: 'general', isInternationalWire: true },
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', silo: 'global', defaultCategory: 'general', isInternationalWire: true },
  { name: 'The Guardian World', url: 'https://www.theguardian.com/world/rss', silo: 'global', defaultCategory: 'general', isInternationalWire: true },
  { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', silo: 'global', defaultCategory: 'general', isInternationalWire: true },
  { name: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', silo: 'global', defaultCategory: 'tech', isInternationalWire: true },
  { name: 'BBC Science & Environment', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', silo: 'global', defaultCategory: 'science', isInternationalWire: true },
  { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', silo: 'global', defaultCategory: 'finance', isInternationalWire: true },
  { name: 'The Guardian Environment', url: 'https://www.theguardian.com/environment/rss', silo: 'global', defaultCategory: 'environment', isInternationalWire: true },
  // Regional & national outlets
  { name: 'NPR US News', url: 'https://feeds.npr.org/1003/rss.xml', silo: 'us', defaultCategory: 'general', isInternationalWire: false },
  { name: 'SVT Nyheter', url: 'https://www.svt.se/nyheter/rss.xml', silo: 'se', defaultCategory: 'general', isInternationalWire: false },
  { name: 'SVT Inrikes', url: 'https://www.svt.se/nyheter/inrikes/rss.xml', silo: 'se', defaultCategory: 'general', isInternationalWire: false },
  { name: 'SVT Utrikes', url: 'https://www.svt.se/nyheter/utrikes/rss.xml', silo: 'global', defaultCategory: 'general', isInternationalWire: true },
  { name: 'Sveriges Radio Ekot', url: 'https://api.sr.se/api/rss/program/83', silo: 'se', defaultCategory: 'general', isInternationalWire: false },
  { name: 'BBC UK', url: 'https://feeds.bbci.co.uk/news/uk/rss.xml', silo: 'uk', defaultCategory: 'general', isInternationalWire: false },
  { name: 'DW Top Stories', url: 'https://rss.dw.com/rdf/rss-en-top', silo: 'de', defaultCategory: 'general', isInternationalWire: true },
  { name: 'France 24', url: 'https://www.france24.com/en/rss', silo: 'fr', defaultCategory: 'general', isInternationalWire: true },
  { name: 'NHK World', url: 'https://www3.nhk.or.jp/rss/news/cat0.xml', silo: 'jp', defaultCategory: 'general', isInternationalWire: false },
  { name: 'BBC Latin America', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml', silo: 'br', defaultCategory: 'general', isInternationalWire: true },
  { name: 'BBC Asia / India', url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml', silo: 'in', defaultCategory: 'general', isInternationalWire: true },
];

export interface ParsedRssItem {
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  source: string;
  sourceDomain: string;
  silo: string;
  category: CategoryId;
  emotion: Emotion;
  timeFocus: TimeFocus;
  tags: string[];
  aiEnriched: boolean;
}

export function normalizeSourceDomain(url: string, fallbackSource = ''): string {
  try {
    let host = new URL(url).hostname.toLowerCase();
    host = host.replace(/^(www|www3|feeds|rss|m|amp|api)\./, '');
    if (host === 'sverigesradio.se') return 'sr.se';
    return host;
  } catch {
    return fallbackSource.toLowerCase().replace(/[^a-z0-9.-]/g, '') || 'unknown';
  }
}

export function sanitizePlainText(input: string): string {
  // 1. Unwrap CDATA first
  let s = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // 2. Decode HTML entities BEFORE stripping tags (fixes feeds like SR Ekot that emit &lt;ul&gt;&lt;li&gt;&lt;p&gt;)
  for (let pass = 0; pass < 2; pass++) {
    s = s
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  // 3. Strip all HTML tags (and any unclosed trailing tag fragment)
  s = s
    .replace(/<\/?(?:p|li|br|div|h[1-6])[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/<[^>]*$/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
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

// ==================== GEO / SILO CLASSIFIER ====================

const SILO_PATTERNS: Record<string, RegExp> = {
  se: /\b(sweden|swedish|stockholm|gothenburg|göteborg|malmö|uppsala|linköping|norrsundet|sverige|svensk\w*|riksdag\w*|regeringen|länsstyrelsen|folkhälsomyndigheten|polisen|skatteverket|trafikverket|kristersson|arla|svt|sveriges radio|ekot|kronan|kronor)\b/gi,
  us: /\b(u\.s\.|u\.s\.a\.|united states|american|america|washington|white house|pentagon|u\.s\. congress|us congress|senate|capitol|trump|biden|california|texas|florida|new york|pacific northwest|d\.c\.|wall street|federal reserve|fbi|cia|nasa|silicon valley|usa)\b/gi,
  uk: /\b(u\.k\.|united kingdom|britain|british|england|scotland|wales|northern ireland|london|westminster|downing street|parliament|starmer|nhs|ofcom|bbc|ex-mp|uk armed forces|britons|falklands|pound sterling|£\d)\b/gi,
  de: /\b(germany|german|berlin|munich|münchen|frankfurt|hamburg|cologne|bundestag|bundeswehr|merz|scholz|deutschland|deutsche bahn|lufthansa|bavaria|tyskland|tysk\w*)\b/gi,
  fr: /\b(france|french|paris|macron|elysee|élysée|marseille|lyon|assemblée|frankrike|fransk\w*)\b/gi,
  jp: /\b(japan|japanese|tokyo|osaka|kyoto|okinawa|yen|bank of japan|ishiba|takaichi|nhk|fukushima|japan\w*)\b/gi,
  br: /\b(brazil|brazilian|brasília|brasilia|são paulo|sao paulo|rio de janeiro|lula|amazon rainforest|brasilien)\b/gi,
  in: /\b(india|indian|new delhi|delhi|mumbai|bengaluru|bangalore|kolkata|west bengal|modi|rupee|indien)\b/gi,
};

/** Non-silo foreign countries/regions that should route to 'global' rather than falsely adopting a wire's home silo */
const FOREIGN_GLOBAL_PATTERN =
  /\b(ukraine|ukrainian|ukraina|russia|russian|ryssland|putin|kremlin|gaza|israel|israeli|knesset|lebanon|lebanese|iran|iranian|syria|syrian|sudan|ethiopia|horn of africa|china|chinese|kina|beijing|taiwan|north korea|pyongyang|kim jong|argentina|maradona|peru|colombia|colombian|venezuela|mexico|canada|australia|spain|spanish|italy|italian|serbia|serbian|nigeria|nigerian|south africa|kenya|egypt|turkey|turkish|poland|polish|hungary|norway|norge|denmark|danmark|finland|uae|dubai|saudi|qatar|un security council|united nations|nato|european union)\b/gi;

const INTERNATIONAL_WIRE_SOURCES = new Set([
  'BBC News',
  'BBC World',
  'The Guardian World',
  'NPR World',
  'BBC Technology',
  'BBC Science & Environment',
  'BBC Business',
  'The Guardian Environment',
  'SVT Utrikes',
  'DW Top Stories',
  'France 24',
  'BBC Latin America',
  'BBC Asia / India',
]);

function countMatches(text: string, regex: RegExp): number {
  const m = text.match(regex);
  return m ? m.length : 0;
}

export function resolveSilo(
  title: string,
  summary: string,
  feedSilo: string,
  sourceName: string
): string {
  const t = title.toLowerCase();
  const s = summary.toLowerCase();
  const isWire = INTERNATIONAL_WIRE_SOURCES.has(sourceName) || feedSilo === 'global';

  const scores: Record<string, number> = {};
  let bestSilo = '';
  let bestScore = 0;

  for (const [code, regex] of Object.entries(SILO_PATTERNS)) {
    const score = countMatches(t, regex) * 3 + countMatches(s, regex);
    scores[code] = score;
    if (score > bestScore) {
      bestScore = score;
      bestSilo = code;
    }
  }

  const foreignTitleHits = countMatches(t, FOREIGN_GLOBAL_PATTERN);
  const foreignSummaryHits = countMatches(s, FOREIGN_GLOBAL_PATTERN);
  const foreignScore = foreignTitleHits * 3 + foreignSummaryHits;

  // 1. If a specific silo country is clearly named in the headline (or strongly in summary)
  //    and dominates foreign-country mentions (or is the primary actor in headline), use it.
  if (bestScore >= 3 && bestScore >= foreignScore) {
    return bestSilo;
  }

  // 2. If headline is clearly about a non-silo foreign country (e.g. Sudan, Ukraine, Maradona/Argentina,
  //    Colombia, Gaza, Iran, Peru) and doesn't mention the feed's home country in the headline,
  //    route to 'global' instead of falsely tagging it with the outlet's home country!
  if (foreignTitleHits > 0 && (scores[feedSilo] || 0) < 3) {
    return 'global';
  }

  // 3. International wires default to 'global' unless their home country was explicitly matched above
  if (isWire) {
    if (bestScore >= 2 && bestScore > foreignScore) return bestSilo;
    return 'global';
  }

  // 4. Domestic national feeds (SVT, SR Ekot, BBC UK, NPR US, NHK) keep their home silo
  //    when no foreign country dominates
  return feedSilo || 'global';
}

// ==================== EMOTION, CATEGORY, TIME FOCUS & TAGS ====================

const NEGATED_JOY_PATTERNS = [
  /\b(losing|lost|no|without|little|fading|shattered)\s+hope\b/gi,
  /\b(peace|ceasefire|truce|deal|talks?)\s+(stalls?|stalled|collapses?|collapsed|fails?|failed|breaks?\s+down|deadlock|fragile|threatened|under\s+threat)\b/gi,
  /\b(no|without|fails?\s+to\s+reach)\s+(peace|agreement|deal|ceasefire)\b/gi,
  /\b(ingen|inga)\s+(fred|hopp|framsteg)\b/gi,
];

const HATE_CONFLICT_PATTERN =
  /\b(war|warfare|attack\w*|strike\w*|bomb\w*|missile\w*|clash\w*|sanction\w*|protest\w*|conflict\w*|accuse\w*|condemn\w*|backlash|feud|outrage|fury|riot\w*|terrorist|crackdown|hostile|veto\w*|slam\w*|scandal|manipulator|paedophile|abuse|grooming|guilty|convicted|sentenced|jailed|prison|murder\w*|homicide|stealing|theft|robbery|hackers?|countermeasures|dispute\w*|boycott\w*|espionage|sabotage|retaliat\w*|döms|dömd|fängelse|djurplågeri|misstänkt\w*|åtal\w*|krig\w*|konflikt\w*|skandal\w*|kritik\w*|rasar|hotar|dataintrång|våld\w*|brott\w*|bedrägeri|mord\w*|skjutning\w*|sprängning\w*)\b/gi;

const FEAR_RISK_PATTERN =
  /\b(warn\w*|crisis|crises|threat\w*|risk\w*|crash\w*|outbreak\w*|emergency|alert\w*|fear\w*|storm\w*|snowstorm|mudslide|landslide|earthquake|wildfire\w*|flood\w*|hurricane|cyclone|destructive|king\s+tides?|famine|recession|shortage\w*|collapse\w*|danger\w*|cyberattack\w*|evacuat\w*|uncertaint\w*|strain\w*|explosion\w*|deadly|killed|death\w*|trapped|nuclear|looms?|looming|brace\w*|stuck|stalls?|stalled|deadlock|slutsåld\w*|sjuk\w*|brand\w*|varnar|varning\w*|kris\w*|fara|hot\w*|död\w*|olyck\w*|oväder|brist\w*|oro\w*|osäkerhet|smitta\w*|covid|kärnvapen|inflation|konkurs\w*|varsel|arbetslös\w*|klimathot)\b/gi;

const JOY_PROGRESS_PATTERN =
  /\b(breakthrough\w*|record\s+high|cure\w*|rescued|recaptured\s+alive|celebrat\w*|milestone\w*|wins?|won|victory|victories|historic\s+deal|rebound\w*|clean\s+energy|renewable\w*|approved|green\s+light|discover\w*|meteor\s+shower|unveils?|festival|award\w*|medal\w*|champion\w*|restored|boost\w*|surges?\s+to\s+record|inga\s+hinder|framsteg|genombrott|rekord\w*|vinst\w*|seger|räddad\w*|hyllas|öppnar|satsar|investerar|prisbelönt|lyckad\w*|positiv\w*|glädje|firar|allt\s+fler\s+väljer|intresset\s+väntas\s+öka|fortsätta\s+öka)\b/gi;

const CRIME_TRIAL_GUARD =
  /\b(trial|convicted|sentenced|jailed|prison|guilty|murder|death|döms|fängelse|åtal|brott|död)\b/i;

const TAG_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: 'politics', pattern: /\b(president|prime minister|parliament|congress|senate|election|government|minister|mp|party|vote|policy|riksdag|regering|valet|politik|macron|trump|starmer|knesset)\b/i },
  { tag: 'conflict', pattern: /\b(war|warfare|attack|strike|bomb|missile|ceasefire|military|troops|armed forces|conflict|krig|militär|vapenvila)\b/i },
  { tag: 'justice', pattern: /\b(court|supreme court|trial|convicted|sentenced|jailed|prison|inquiry|police|lawsuit|probe|döms|fängelse|polisen|åtal|domstol)\b/i },
  { tag: 'economy', pattern: /\b(economy|economic|market|inflation|trade|tariff|bank|billion|gdp|recession|supermarket|price|export|ekonomi|handel|börs|pris|skatt|företag)\b/i },
  { tag: 'tech', pattern: /\b(ai|artificial intelligence|chip|nvidia|software|cyber|hacker|crypto|cryptocurrency|robot|startup|quantum|apple|google|openai|meta|dataintrång|teknik)\b/i },
  { tag: 'climate', pattern: /\b(climate|emissions|carbon|wildfire|flood|king tides|storm|snowstorm|mudslide|drought|biodiversity|ocean|weather|klimat|oväder|utsläpp)\b/i },
  { tag: 'energy', pattern: /\b(nuclear|solar|wind|oil|gas|coal|electricity|grid|renewable|kärnkraft|energi|elpris|vindkraft)\b/i },
  { tag: 'science', pattern: /\b(nasa|space|telescope|meteor|planet|scientist|researchers|study finds|physics|genome|forskning|rymden|vetenskap)\b/i },
  { tag: 'health', pattern: /\b(health|covid|vaccine|hospital|doctor|disease|famine|outbreak|nhs|vård|sjukhus|sjuka|hälsa|medicin)\b/i },
  { tag: 'diplomacy', pattern: /\b(un |united nations|security council|nato|eu |european union|summit|treaty|sanction|veto|diploma|ambassador|fn|utrikes)\b/i },
  { tag: 'security', pattern: /\b(nuclear|cyberattack|intelligence|espionage|sabotage|terrorist|border|asylum|säkerhet|försvar|terror)\b/i },
  { tag: 'society', pattern: /\b(family|families|holiday|christmas|school|housing|migration|asylum|farmer|animal|jul|skola|bostad|samhälle)\b/i },
  { tag: 'sports', pattern: /\b(world cup|football|footballer|maradona|olympic|championship|match|coach|fotboll|sport|vm|os)\b/i },
];

export function classifyArticle(input: {
  title: string;
  summary: string;
  url: string;
  source: string;
  feedSilo?: string;
  defaultCategory?: CategoryId;
}): {
  emotion: Emotion;
  timeFocus: TimeFocus;
  category: CategoryId;
  silo: string;
  tags: string[];
  sourceDomain: string;
} {
  const title = input.title || '';
  const summary = input.summary || '';
  const combined = `${title} ${summary}`;
  const lower = combined.toLowerCase();

  // 1. Source domain
  const sourceDomain = normalizeSourceDomain(input.url, input.source);

  // 2. Country / Silo
  const silo = resolveSilo(title, summary, input.feedSilo || 'global', input.source);

  // 3. Category (guard against criminal trials matching "medical" -> science)
  let category: CategoryId = input.defaultCategory || 'general';
  const isCrimeOrTrial = CRIME_TRIAL_GUARD.test(title);
  if (/\b(ai|artificial intelligence|nvidia|chip export|software|cyberattack|cryptocurrency|hackers?|robot|apple|google|openai|meta|startup|quantum|dataintrång|teknik)\b/i.test(lower)) {
    category = 'tech';
  } else if (/\b(climate|emissions|wildfire|carbon|solar|wind energy|glacier|biodiversity|ocean|renewable|king tides|klimat|utsläpp|kärnkraft)\b/i.test(lower)) {
    category = 'environment';
  } else if (
    !isCrimeOrTrial &&
    /\b(nasa|space|scientist|study finds|researchers|vaccine|genome|physics|mars|telescope|meteor shower|forskning|vetenskap)\b/i.test(lower)
  ) {
    category = 'science';
  } else if (/\b(inflation|central bank|federal reserve|stock market|gdp|economy|economic|tariff|trade deal|recession|billion|interest rate|export controls|ekonomi|börs|konkurs)\b/i.test(lower)) {
    category = 'finance';
  } else if (isCrimeOrTrial && category === 'science') {
    category = 'general';
  }

  // 4. Time focus (Now vs Next/Future vs Past/Archive)
  let timeFocus: TimeFocus = 'now';
  if (/\b(will |forecast|2027|2028|2029|2030|plan to|plans to|roadmap|upcoming|next year|in 2027|future|predicts|projected|set to launch|expected to|ahead of|inför|nästa år|planerar|väntas\s+öka|väntas\s+fortsätta)\b/i.test(lower)) {
    timeFocus = 'future';
  } else if (/\b(anniversary|decades ago|history of|archive|looking back|retrospective|remembering|18th-century|65 years ago|årsdag|historisk tillbakablick)\b/i.test(lower)) {
    timeFocus = 'past';
  }

  // 5. Emotion classification with negation handling & ZERO random hash
  let sanitizedTitle = title;
  let sanitizedSummary = summary;
  let negationPenaltyFear = 0;

  for (const neg of NEGATED_JOY_PATTERNS) {
    const tHits = countMatches(sanitizedTitle, neg);
    const sHits = countMatches(sanitizedSummary, neg);
    if (tHits + sHits > 0) {
      negationPenaltyFear += tHits * 3 + sHits * 1.5;
      sanitizedTitle = sanitizedTitle.replace(neg, ' ');
      sanitizedSummary = sanitizedSummary.replace(neg, ' ');
    }
  }

  const hateScore =
    countMatches(title, HATE_CONFLICT_PATTERN) * 2.5 +
    countMatches(summary, HATE_CONFLICT_PATTERN);

  const fearScore =
    negationPenaltyFear +
    countMatches(title, FEAR_RISK_PATTERN) * 2.5 +
    countMatches(summary, FEAR_RISK_PATTERN);

  const joyScore =
    countMatches(sanitizedTitle, JOY_PROGRESS_PATTERN) * 2.5 +
    countMatches(sanitizedSummary, JOY_PROGRESS_PATTERN);

  // Natural disaster / weather / accident override: deaths from mudslides/storms/mines are Fear, not Hate/Conflict
  const isNaturalDisaster = /\b(mudslide|landslide|earthquake|snowstorm|hurricane|wildfire|flood|king tides|coal mine|avalanche|volcano|oväder|jordbävning)\b/i.test(lower);

  let emotion: Emotion;
  if (isNaturalDisaster && fearScore >= 1.5) {
    emotion = 'fear';
  } else if (hateScore > 0 && hateScore >= fearScore && hateScore > joyScore) {
    emotion = 'hate';
  } else if (fearScore > 0 && fearScore >= joyScore) {
    emotion = 'fear';
  } else if (joyScore > 0 && !isCrimeOrTrial) {
    emotion = 'joy';
  } else if (isCrimeOrTrial) {
    emotion = 'hate';
  } else if (category === 'science' || category === 'tech') {
    emotion = 'joy';
  } else {
    // Deterministic cautious default for neutral policy/institutional news (never random!)
    emotion = 'fear';
  }

  // 6. Deterministic topic tags
  const tags: string[] = [];
  for (const rule of TAG_RULES) {
    if (rule.pattern.test(combined)) {
      tags.push(rule.tag);
      if (tags.length >= 4) break;
    }
  }
  if (tags.length === 0) {
    tags.push(category === 'general' ? 'world' : category);
  }

  return { emotion, timeFocus, category, silo, tags, sourceDomain };
}

function parseFeedXml(xml: string, feed: FeedSource, maxItems = 100): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemMatches = xml.match(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi) || [];

  for (const block of itemMatches.slice(0, maxItems)) {
    const rawTitle = extractTag(block, 'title');
    const title = sanitizePlainText(rawTitle);
    if (!title || title.length < 8) continue;

    let link = extractTag(block, 'link');
    if (!link) {
      const atomLink = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      link = atomLink ? atomLink[1] : '';
    }
    link = sanitizePlainText(link).trim();
    if (!link.startsWith('http')) continue;

    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      '';
    let summary = sanitizePlainText(rawDesc);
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
    const classified = classifyArticle({
      title,
      summary,
      url: link,
      source: feed.name,
      feedSilo: feed.silo,
      defaultCategory: feed.defaultCategory,
    });

    items.push({
      title,
      summary,
      url: link,
      imageUrl,
      publishedAt,
      source: feed.name,
      sourceDomain: classified.sourceDomain,
      silo: classified.silo,
      category: classified.category,
      emotion: classified.emotion,
      timeFocus: classified.timeFocus,
      tags: classified.tags,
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
- summary (concise, neutral 1-2 sentence English summary, translating if non-English)
- emotion ("joy" ONLY for genuine breakthroughs/positive milestones/rescues/culture, "fear" for risks/disasters/warnings/uncertainty/economic strain, "hate" for conflict/war/crime/scandals/political outrage)
- timeFocus ("now" for unfolding current events, "future" for forecasts/plans/upcoming shifts, "past" for retrospectives/historical)
- category ("general" | "tech" | "science" | "finance" | "environment")
- silo (one of "global","us","se","uk","de","fr","jp","br","in" — use the country the story is actually ABOUT, not where the news outlet is headquartered; use "global" if it's about another country or international affairs)
- tags (array of 2-4 lowercase single-word topic tags like ["politics","economy","climate"])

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
            temperature: 0.15,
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
      silo?: string;
      tags?: string[];
    }>;
    if (!Array.isArray(parsed)) return items;

    const validEmotions = new Set<Emotion>(['joy', 'fear', 'hate']);
    const validFocus = new Set<TimeFocus>(['now', 'future', 'past']);
    const validCats = new Set<CategoryId>(['general', 'tech', 'science', 'finance', 'environment']);
    const validSilos = new Set(['global', 'us', 'se', 'uk', 'de', 'fr', 'jp', 'br', 'in']);

    for (const entry of parsed) {
      const target = batch[entry.index];
      if (!target) continue;
      if (entry.summary && typeof entry.summary === 'string' && entry.summary.trim().length > 15) {
        target.summary = entry.summary.trim();
      }
      if (entry.emotion && validEmotions.has(entry.emotion)) target.emotion = entry.emotion;
      if (entry.timeFocus && validFocus.has(entry.timeFocus)) target.timeFocus = entry.timeFocus;
      if (entry.category && validCats.has(entry.category)) target.category = entry.category;
      if (entry.silo && validSilos.has(entry.silo)) target.silo = entry.silo;
      if (Array.isArray(entry.tags) && entry.tags.length > 0) {
        target.tags = entry.tags
          .map((t) => String(t).toLowerCase().trim().replace(/[^a-z0-9-]/g, ''))
          .filter(Boolean)
          .slice(0, 4);
      }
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
          return parseFeedXml(xml, feed, 100);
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

    // Deduplicate against existing URLs in D1 in chunks (no artificial 800-row ceiling)
    const existingUrls = new Set<string>();
    const allUrls = allItems.map((i) => i.url);
    for (let i = 0; i < allUrls.length; i += 80) {
      const chunk = allUrls.slice(i, i + 80);
      const placeholders = chunk.map(() => '?').join(',');
      const res = await env.DB.prepare(`SELECT url FROM articles WHERE url IN (${placeholders})`)
        .bind(...chunk)
        .all<{ url: string }>();
      for (const r of res.results || []) existingUrls.add(r.url);
    }
    let newItems = allItems.filter((item) => !existingUrls.has(item.url));

    if (env.GEMINI_API_KEY && newItems.length > 0) {
      newItems = await enrichWithGemini(newItems, env.GEMINI_API_KEY);
    }

    let inserted = 0;
    let aiEnriched = 0;

    // Batch inserts for fast 100% feed ingestion
    const insertStmts: D1PreparedStatement[] = [];
    for (const item of newItems) {
      const id = crypto.randomUUID();
      const hotness = Math.round(55 + Math.random() * 40);
      insertStmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO articles
           (id, title, summary, emotion, category, source, source_domain, tags_json, url, image_url, published_at, time_focus, source_type, silo, hotness, ai_enriched)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'mainstream', ?, ?, ?)`
        ).bind(
          id,
          item.title,
          item.summary,
          item.emotion,
          item.category,
          item.source,
          item.sourceDomain,
          JSON.stringify(item.tags),
          item.url,
          item.imageUrl,
          item.publishedAt,
          item.timeFocus,
          item.silo,
          hotness,
          item.aiEnriched ? 1 : 0
        )
      );
      if (item.aiEnriched) aiEnriched++;
    }

    for (let i = 0; i < insertStmts.length; i += 80) {
      const batchRes = await env.DB.batch(insertStmts.slice(i, i + 80));
      for (const r of batchRes) {
        if ((r.meta?.changes ?? 0) > 0) inserted++;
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

/**
 * Re-run the long-term classifier across existing articles in D1
 * (backfills source_domain, tags_json, and fixes misclassified silo/emotion/category/time_focus).
 */
export async function reclassifyAllArticles(env: Env): Promise<{
  processed: number;
  updated: number;
}> {
  const feedBySource = new Map(RSS_FEEDS.map((f) => [f.name, f]));
  const rows = await env.DB.prepare(
    `SELECT id, title, summary, url, source, silo, emotion, category, time_focus, source_domain, tags_json
     FROM articles`
  ).all<{
    id: string;
    title: string;
    summary: string;
    url: string;
    source: string;
    silo: string;
    emotion: Emotion;
    category: CategoryId;
    time_focus: TimeFocus;
    source_domain: string;
    tags_json: string;
  }>();

  const list = rows.results || [];
  let updated = 0;
  const statements: D1PreparedStatement[] = [];

  for (const row of list) {
    const feed = feedBySource.get(row.source);
    const cleanTitle = sanitizePlainText(row.title);
    const cleanSummary = sanitizePlainText(row.summary);
    const classified = classifyArticle({
      title: cleanTitle,
      summary: cleanSummary,
      url: row.url,
      source: row.source,
      feedSilo: feed?.silo || row.silo,
      defaultCategory: feed?.defaultCategory || 'general',
    });
    const nextTagsJson = JSON.stringify(classified.tags);
    if (
      cleanTitle !== row.title ||
      cleanSummary !== row.summary ||
      classified.silo !== row.silo ||
      classified.emotion !== row.emotion ||
      classified.category !== row.category ||
      classified.timeFocus !== row.time_focus ||
      classified.sourceDomain !== row.source_domain ||
      nextTagsJson !== row.tags_json
    ) {
      statements.push(
        env.DB.prepare(
          `UPDATE articles
           SET title = ?, summary = ?, silo = ?, emotion = ?, category = ?, time_focus = ?, source_domain = ?, tags_json = ?
           WHERE id = ?`
        ).bind(
          cleanTitle,
          cleanSummary,
          classified.silo,
          classified.emotion,
          classified.category,
          classified.timeFocus,
          classified.sourceDomain,
          nextTagsJson,
          row.id
        )
      );
      updated++;
    }
  }

  // Execute in batches of 100 for D1 efficiency
  for (let i = 0; i < statements.length; i += 100) {
    await env.DB.batch(statements.slice(i, i + 100));
  }

  return { processed: list.length, updated };
}
