import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type {
  ArticleComment,
  AuthUser,
  CategoryId,
  CustomFeed,
  Emotion,
  NewsArticle,
  PulseStats,
  Reaction,
  Silo,
  SourceBreakdown,
  SourceSummary,
  SourceType,
  TimeFocus,
  Tip,
} from '../shared/types';
import { REACTION_EMOJIS } from '../shared/types';
import type { Env } from './env';
import { classifyArticle, normalizeSourceDomain, reclassifyAllArticles, syncNewsFeeds } from './rss';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors());

interface ArticleRow {
  id: string;
  title: string;
  summary: string;
  emotion: Emotion;
  category: CategoryId;
  source: string;
  source_domain?: string;
  tags_json?: string;
  url: string;
  image_url: string | null;
  published_at: string;
  time_focus: TimeFocus;
  source_type: SourceType;
  silo: string;
  pinned: number;
  hidden: number;
  reads: number;
  hotness: number;
  ai_enriched: number;
  comments_count?: number;
}

async function hydrateArticles(db: D1Database, rows: ArticleRow[]): Promise<NewsArticle[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const [reactionRes, commentRes] = await Promise.all([
    db
      .prepare(`SELECT article_id, emoji, count FROM reactions WHERE article_id IN (${placeholders})`)
      .bind(...ids)
      .all<{ article_id: string; emoji: string; count: number }>(),
    db
      .prepare(`SELECT article_id, COUNT(*) as cnt FROM comments WHERE article_id IN (${placeholders}) GROUP BY article_id`)
      .bind(...ids)
      .all<{ article_id: string; cnt: number }>(),
  ]);

  const reactionsByArticle = new Map<string, Reaction[]>();
  for (const r of reactionRes.results || []) {
    const list = reactionsByArticle.get(r.article_id) || [];
    list.push({ emoji: r.emoji, count: r.count });
    reactionsByArticle.set(r.article_id, list);
  }

  const commentsByArticle = new Map<string, number>();
  for (const c of commentRes.results || []) {
    commentsByArticle.set(c.article_id, c.cnt);
  }

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    summary: row.summary,
    emotion: row.emotion,
    category: row.category,
    source: row.source,
    sourceDomain: row.source_domain || normalizeSourceDomain(row.url, row.source),
    tags: (() => {
      try {
        const parsed = JSON.parse(row.tags_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    url: row.url,
    imageUrl: row.image_url,
    publishedAt: row.published_at,
    timeFocus: row.time_focus,
    sourceType: row.source_type,
    silo: row.silo,
    pinned: Boolean(row.pinned),
    hidden: Boolean(row.hidden),
    reads: row.reads,
    hotness: row.hotness,
    reactions: reactionsByArticle.get(row.id) || [],
    commentsCount: commentsByArticle.get(row.id) || 0,
    aiEnriched: Boolean(row.ai_enriched),
  }));
}

const SESSION_COOKIE = 'gn_session';
const SESSION_TTL_DAYS = 30;

function getEnvAdminEmails(env: Env): Set<string> {
  const raw = env.ADMIN_EMAILS || 'eagleenterprises08@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

async function isEmailAdmin(env: Env, email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if (getEnvAdminEmails(env).has(normalized)) return true;
  const row = await env.DB.prepare(`SELECT email FROM admin_emails WHERE lower(email) = ?`)
    .bind(normalized)
    .first<{ email: string }>()
    .catch(() => null);
  return Boolean(row);
}

async function getSessionUser(c: { env: Env; req: { raw: Request } }): Promise<AuthUser | null> {
  const token = getCookie(c as never, SESSION_COOKIE);
  if (!token) return null;

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.picture, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`
  )
    .bind(token)
    .first<{ id: string; email: string; name: string; picture: string | null; expires_at: string }>()
    .catch(() => null);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run().catch(() => {});
    return null;
  }

  const isAdmin = await isEmailAdmin(c.env, row.email);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
    isAdmin,
  };
}

async function requireAdmin(c: {
  env: Env;
  req: { header: (name: string) => string | undefined; raw: Request };
}) {
  // 1. Check Google-authenticated session cookie
  const user = await getSessionUser(c);
  if (user) {
    if (user.isAdmin) {
      return { ok: true as const, user };
    }
    return {
      ok: false as const,
      status: 403 as const,
      error: `Signed in as ${user.email}, which does not have Newsroom access.`,
    };
  }

  // 2. Fallback: optional X-Admin-Passcode header for CLI/automation
  const configured = c.env.ADMIN_PASSCODE;
  const provided = c.req.header('X-Admin-Passcode') || '';
  if (configured && provided && provided === configured) {
    return { ok: true as const, user: null };
  }

  return {
    ok: false as const,
    status: 401 as const,
    error: 'Please sign in with an authorized Google account.',
  };
}

// 0. Auth (Google Sign-In for anyone; Newsroom gated to selected admins)
app.get('/api/auth/me', async (c) => {
  const user = await getSessionUser(c);
  return c.json({
    user,
    googleClientId: c.env.GOOGLE_CLIENT_ID || '',
  });
});

app.post('/api/auth/google', async (c) => {
  const body = await c.req
    .json<{ credential?: string }>()
    .catch(() => ({} as { credential?: string }));
  const idToken = (body.credential || '').trim();
  if (!idToken) {
    return c.json({ error: 'Missing Google credential token.' }, 400);
  }

  const verifyRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  if (!verifyRes.ok) {
    return c.json({ error: 'Google token verification failed.' }, 401);
  }

  const info = (await verifyRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
    picture?: string;
    aud?: string;
  };

  if (c.env.GOOGLE_CLIENT_ID && info.aud !== c.env.GOOGLE_CLIENT_ID) {
    return c.json({ error: 'Google token audience mismatch.' }, 401);
  }
  if (!info.sub || !info.email || (info.email_verified !== 'true' && info.email_verified !== true)) {
    return c.json({ error: 'Google account email is not verified.' }, 401);
  }

  const email = info.email.trim().toLowerCase();
  const name = (info.name || email.split('@')[0]).trim();
  const picture = info.picture || null;
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO users (id, email, name, picture, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, picture = excluded.picture, last_login_at = excluded.last_login_at`
  )
    .bind(info.sub, email, name, picture, nowIso, nowIso)
    .run();

  const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`
  )
    .bind(token, info.sub, expiresAt, nowIso)
    .run();

  const isHttps = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_DAYS * 86400,
  });

  const isAdmin = await isEmailAdmin(c.env, email);
  return c.json({
    user: {
      id: info.sub,
      email,
      name,
      picture,
      isAdmin,
    } satisfies AuthUser,
  });
});

app.post('/api/auth/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run().catch(() => {});
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// 1. Health
app.get('/api/health', async (c) => {
  const [countRow, syncRow] = await Promise.all([
    c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM articles WHERE hidden = 0`).first<{ cnt: number }>(),
    c.env.DB.prepare(`SELECT finished_at, status FROM sync_runs ORDER BY started_at DESC LIMIT 1`).first<{ finished_at: string | null; status: string }>(),
  ]);

  return c.json({
    status: 'ok',
    version: c.env.APP_VERSION || '3.0.0',
    siteName: c.env.SITE_NAME || 'GlobalNews',
    articlesCount: countRow?.cnt ?? 0,
    lastSyncAt: syncRow?.finished_at ?? null,
    lastSyncStatus: syncRow?.status ?? null,
    geminiConfigured: Boolean(c.env.GEMINI_API_KEY),
  });
});

// 2. Silos
app.get('/api/silos', async (c) => {
  const includeHidden = c.req.query('includeHidden') === '1';
  const rows = await c.env.DB.prepare(
    `SELECT s.code, s.name, s.flag, s.description, s.priority, s.hidden,
            COUNT(a.id) as article_count
     FROM silos s
     LEFT JOIN articles a ON a.silo = s.code AND a.hidden = 0
     ${includeHidden ? '' : 'WHERE s.hidden = 0'}
     GROUP BY s.code
     ORDER BY s.priority DESC, s.name ASC`
  ).all<{
    code: string;
    name: string;
    flag: string;
    description: string;
    priority: number;
    hidden: number;
    article_count: number;
  }>();

  const silos: Silo[] = (rows.results || []).map((r) => ({
    code: r.code,
    name: r.name,
    flag: r.flag,
    description: r.description,
    priority: r.priority,
    hidden: Boolean(r.hidden),
    articleCount: r.article_count,
  }));

  return c.json({ silos });
});

// 3. Articles list with server-side filtering & search
app.get('/api/articles', async (c) => {
  const silo = c.req.query('silo');
  const emotion = c.req.query('emotion');
  const timeFocus = c.req.query('timeFocus');
  const category = c.req.query('category');
  const tag = c.req.query('tag')?.toLowerCase().trim();
  const sourceDomain = c.req.query('sourceDomain')?.toLowerCase().trim();
  const sourceType = c.req.query('sourceType');
  const q = c.req.query('q')?.trim();
  const sort = c.req.query('sort') || 'latest';
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 36), 1), 100);
  const offset = Math.max(Number(c.req.query('offset') || 0), 0);

  const conditions: string[] = ['hidden = 0'];
  const params: (string | number)[] = [];

  if (silo && silo !== 'all') {
    const list = silo.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length === 1) {
      conditions.push('silo = ?');
      params.push(list[0]);
    } else if (list.length > 1) {
      conditions.push(`silo IN (${list.map(() => '?').join(',')})`);
      params.push(...list);
    }
  }

  if (emotion && emotion !== 'all') {
    const list = emotion.split(',').map((s) => s.trim()).filter(Boolean);
    conditions.push(`emotion IN (${list.map(() => '?').join(',')})`);
    params.push(...list);
  }

  if (timeFocus && timeFocus !== 'all') {
    const list = timeFocus.split(',').map((s) => s.trim()).filter(Boolean);
    conditions.push(`time_focus IN (${list.map(() => '?').join(',')})`);
    params.push(...list);
  }

  if (category && category !== 'all') {
    const list = category.split(',').map((s) => s.trim()).filter(Boolean);
    conditions.push(`category IN (${list.map(() => '?').join(',')})`);
    params.push(...list);
  }

  if (tag) {
    conditions.push('tags_json LIKE ?');
    params.push(`%"${tag}"%`);
  }

  if (sourceDomain) {
    conditions.push('(source_domain = ? OR lower(source) = ?)');
    params.push(sourceDomain, sourceDomain);
  }

  if (sourceType && sourceType !== 'both' && sourceType !== 'all') {
    conditions.push('source_type = ?');
    params.push(sourceType);
  }

  if (q) {
    conditions.push('(title LIKE ? OR summary LIKE ? OR source LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy =
    sort === 'trending'
      ? 'ORDER BY pinned DESC, reads DESC, hotness DESC, published_at DESC'
      : 'ORDER BY pinned DESC, published_at DESC';

  const [rowsRes, countRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM articles ${where} ${orderBy} LIMIT ? OFFSET ?`)
      .bind(...params, limit, offset)
      .all<ArticleRow>(),
    c.env.DB.prepare(`SELECT COUNT(*) as total FROM articles ${where}`)
      .bind(...params)
      .first<{ total: number }>(),
  ]);

  const articles = await hydrateArticles(c.env.DB, rowsRes.results || []);
  return c.json({
    articles,
    total: countRes?.total ?? 0,
    limit,
    offset,
  });
});

// 4. Single Article + comments + read counter
app.get('/api/articles/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare(`SELECT * FROM articles WHERE id = ? AND hidden = 0`)
    .bind(id)
    .first<ArticleRow>();
  if (!row) return c.json({ error: 'Article not found' }, 404);

  await c.env.DB.prepare(`UPDATE articles SET reads = reads + 1 WHERE id = ?`).bind(id).run();
  row.reads += 1;

  const [hydrated, commentsRes] = await Promise.all([
    hydrateArticles(c.env.DB, [row]),
    c.env.DB.prepare(
      `SELECT id, article_id, author_name, body, created_at FROM comments WHERE article_id = ? ORDER BY created_at DESC LIMIT 50`
    )
      .bind(id)
      .all<{ id: string; article_id: string; author_name: string; body: string; created_at: string }>(),
  ]);

  const comments: ArticleComment[] = (commentsRes.results || []).map((cm) => ({
    id: cm.id,
    articleId: cm.article_id,
    authorName: cm.author_name,
    body: cm.body,
    createdAt: cm.created_at,
  }));

  return c.json({ article: hydrated[0], comments });
});

// 5. React to article
app.post('/api/articles/:id/react', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ emoji?: string }>().catch(() => ({ emoji: '' }));
  const emoji = body.emoji || '';
  if (!REACTION_EMOJIS.includes(emoji as (typeof REACTION_EMOJIS)[number])) {
    return c.json({ error: 'Invalid emoji' }, 400);
  }

  await c.env.DB.prepare(
    `INSERT INTO reactions (article_id, emoji, count) VALUES (?, ?, 1)
     ON CONFLICT(article_id, emoji) DO UPDATE SET count = count + 1`
  )
    .bind(id, emoji)
    .run();

  const updated = await c.env.DB.prepare(
    `SELECT emoji, count FROM reactions WHERE article_id = ?`
  )
    .bind(id)
    .all<Reaction>();

  return c.json({ reactions: updated.results || [] });
});

// 6. Post comment
app.post('/api/articles/:id/comments', async (c) => {
  const articleId = c.req.param('id');
  const body = await c.req.json<{ authorName?: string; body?: string }>().catch(() => ({} as { authorName?: string; body?: string }));
  const text = (body.body || '').trim();
  const authorName = (body.authorName || 'Reader').trim().slice(0, 40) || 'Reader';

  if (text.length < 2 || text.length > 600) {
    return c.json({ error: 'Comment must be between 2 and 600 characters.' }, 400);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO comments (id, article_id, author_name, body, created_at) VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, articleId, authorName, text, createdAt)
    .run();

  return c.json(
    {
      comment: { id, articleId, authorName, body: text, createdAt },
    },
    201
  );
});

// 7. Stats / Pulse
app.get('/api/stats', async (c) => {
  const [totals, byEmotion, bySilo, byCategory, byTimeFocus, trendingRows, lastSync] =
    await Promise.all([
      c.env.DB.prepare(
        `SELECT COUNT(*) as totalArticles, COALESCE(SUM(reads), 0) as totalReads FROM articles WHERE hidden = 0`
      ).first<{ totalArticles: number; totalReads: number }>(),
      c.env.DB.prepare(
        `SELECT emotion, COUNT(*) as count FROM articles WHERE hidden = 0 GROUP BY emotion`
      ).all<{ emotion: Emotion; count: number }>(),
      c.env.DB.prepare(
        `SELECT s.code, s.name, s.flag, COUNT(a.id) as count
         FROM silos s LEFT JOIN articles a ON a.silo = s.code AND a.hidden = 0
         WHERE s.hidden = 0 GROUP BY s.code ORDER BY count DESC, s.priority DESC`
      ).all<{ code: string; name: string; flag: string; count: number }>(),
      c.env.DB.prepare(
        `SELECT category, COUNT(*) as count FROM articles WHERE hidden = 0 GROUP BY category ORDER BY count DESC`
      ).all<{ category: CategoryId; count: number }>(),
      c.env.DB.prepare(
        `SELECT time_focus as timeFocus, COUNT(*) as count FROM articles WHERE hidden = 0 GROUP BY time_focus`
      ).all<{ timeFocus: TimeFocus; count: number }>(),
      c.env.DB.prepare(
        `SELECT * FROM articles WHERE hidden = 0 ORDER BY reads DESC, hotness DESC, published_at DESC LIMIT 6`
      ).all<ArticleRow>(),
      c.env.DB.prepare(`SELECT finished_at FROM sync_runs WHERE status = 'ok' ORDER BY started_at DESC LIMIT 1`).first<{ finished_at: string | null }>(),
    ]);

  const tipsCount = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM tips`).first<{ cnt: number }>();
  const trending = await hydrateArticles(c.env.DB, trendingRows.results || []);

  const stats: PulseStats = {
    totalArticles: totals?.totalArticles ?? 0,
    totalReads: totals?.totalReads ?? 0,
    totalTips: tipsCount?.cnt ?? 0,
    lastSyncAt: lastSync?.finished_at ?? null,
    byEmotion: byEmotion.results || [],
    bySilo: bySilo.results || [],
    byCategory: byCategory.results || [],
    byTimeFocus: byTimeFocus.results || [],
    trending,
  };

  return c.json(stats);
});

// 7b. Source Critical Overview & Breakdown
function roundPct(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function buildEditorialVerdict(pcts: Record<Emotion, number>): string {
  if (pcts.fear >= 55) {
    return 'Fear-heavy reporting — heavily weighted toward crisis, risk, and warning coverage.';
  }
  if (pcts.hate >= 55) {
    return 'Conflict-heavy reporting — predominantly disputes, crime, scandal, and outrage.';
  }
  if (pcts.joy >= 45) {
    return 'Progress-leaning reporting — higher share of breakthroughs, culture, and positive developments.';
  }
  if (pcts.fear + pcts.hate >= 82) {
    return 'Alarm & conflict dominant — minimal positive or progress-oriented coverage.';
  }
  if (pcts.hate > pcts.fear && pcts.hate >= 40) {
    return 'Conflict-leaning — leans toward adversarial politics, disputes, and hard crime.';
  }
  if (pcts.fear > pcts.hate && pcts.fear >= 40) {
    return 'Risk-leaning — leans toward alerts, economic/climate warnings, and uncertainty.';
  }
  return 'Balanced emotional profile across progress, risk, and conflict.';
}

app.get('/api/sources', async (c) => {
  const now = new Date();
  const todayPrefix = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const monthPrefix = now.toISOString().slice(0, 7);  // YYYY-MM
  const yearPrefix = now.toISOString().slice(0, 4);   // YYYY

  const [periodTotals, sourceRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COUNT(*) as total_all,
         SUM(CASE WHEN substr(published_at, 1, 10) = ? THEN 1 ELSE 0 END) as total_day,
         SUM(CASE WHEN substr(published_at, 1, 7) = ? THEN 1 ELSE 0 END) as total_month,
         SUM(CASE WHEN substr(published_at, 1, 4) = ? THEN 1 ELSE 0 END) as total_year
       FROM articles WHERE hidden = 0`
    )
      .bind(todayPrefix, monthPrefix, yearPrefix)
      .first<{ total_all: number; total_day: number; total_month: number; total_year: number }>(),
    c.env.DB.prepare(
      `SELECT
         CASE WHEN source_domain != '' THEN source_domain ELSE lower(source) END as domain,
         MIN(source) as display_name,
         COUNT(*) as total_count,
         SUM(CASE WHEN substr(published_at, 1, 10) = ? THEN 1 ELSE 0 END) as day_count,
         SUM(CASE WHEN substr(published_at, 1, 7) = ? THEN 1 ELSE 0 END) as month_count,
         SUM(CASE WHEN substr(published_at, 1, 4) = ? THEN 1 ELSE 0 END) as year_count,
         SUM(CASE WHEN emotion = 'joy' THEN 1 ELSE 0 END) as joy_count,
         SUM(CASE WHEN emotion = 'fear' THEN 1 ELSE 0 END) as fear_count,
         SUM(CASE WHEN emotion = 'hate' THEN 1 ELSE 0 END) as hate_count,
         MAX(published_at) as latest_published_at
       FROM articles
       WHERE hidden = 0
       GROUP BY domain
       ORDER BY total_count DESC`
    )
      .bind(todayPrefix, monthPrefix, yearPrefix)
      .all<{
        domain: string;
        display_name: string;
        total_count: number;
        day_count: number;
        month_count: number;
        year_count: number;
        joy_count: number;
        fear_count: number;
        hate_count: number;
        latest_published_at: string | null;
      }>(),
  ]);

  const totalAll = periodTotals?.total_all ?? 0;
  const totalDay = periodTotals?.total_day ?? 0;
  const totalMonth = periodTotals?.total_month ?? 0;
  const totalYear = periodTotals?.total_year ?? 0;

  const sources: SourceSummary[] = (sourceRows.results || []).map((r) => {
    const emotions: Record<Emotion, number> = {
      joy: r.joy_count || 0,
      fear: r.fear_count || 0,
      hate: r.hate_count || 0,
    };
    const emotionPercentages: Record<Emotion, number> = {
      joy: roundPct(emotions.joy, r.total_count),
      fear: roundPct(emotions.fear, r.total_count),
      hate: roundPct(emotions.hate, r.total_count),
    };
    const dominantEmotion: Emotion =
      emotions.hate >= emotions.fear && emotions.hate >= emotions.joy
        ? 'hate'
        : emotions.fear >= emotions.joy
          ? 'fear'
          : 'joy';

    return {
      domain: r.domain,
      displayName: r.display_name,
      totalArticles: r.total_count,
      percentageOfAll: roundPct(r.total_count, totalAll),
      day: { count: r.day_count || 0, totalAllSources: totalDay, percentage: roundPct(r.day_count || 0, totalDay) },
      month: { count: r.month_count || 0, totalAllSources: totalMonth, percentage: roundPct(r.month_count || 0, totalMonth) },
      year: { count: r.year_count || 0, totalAllSources: totalYear, percentage: roundPct(r.year_count || 0, totalYear) },
      emotions,
      emotionPercentages,
      dominantEmotion,
      editorialVerdict: buildEditorialVerdict(emotionPercentages),
      latestPublishedAt: r.latest_published_at,
    };
  });

  return c.json({
    sources,
    totals: { all: totalAll, day: totalDay, month: totalMonth, year: totalYear },
  });
});

app.get('/api/sources/:domain', async (c) => {
  const domain = decodeURIComponent(c.req.param('domain')).toLowerCase().trim();
  const now = new Date();
  const todayPrefix = now.toISOString().slice(0, 10);
  const monthPrefix = now.toISOString().slice(0, 7);
  const yearPrefix = now.toISOString().slice(0, 4);

  const [periodTotals, globalMoodRows, sourceArticlesRes, silosRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COUNT(*) as total_all,
         SUM(CASE WHEN substr(published_at, 1, 10) = ? THEN 1 ELSE 0 END) as total_day,
         SUM(CASE WHEN substr(published_at, 1, 7) = ? THEN 1 ELSE 0 END) as total_month,
         SUM(CASE WHEN substr(published_at, 1, 4) = ? THEN 1 ELSE 0 END) as total_year
       FROM articles WHERE hidden = 0`
    )
      .bind(todayPrefix, monthPrefix, yearPrefix)
      .first<{ total_all: number; total_day: number; total_month: number; total_year: number }>(),
    c.env.DB.prepare(
      `SELECT emotion, COUNT(*) as cnt FROM articles WHERE hidden = 0 GROUP BY emotion`
    ).all<{ emotion: Emotion; cnt: number }>(),
    c.env.DB.prepare(
      `SELECT * FROM articles
       WHERE hidden = 0 AND (source_domain = ? OR lower(source) = ?)
       ORDER BY published_at DESC`
    )
      .bind(domain, domain)
      .all<ArticleRow>(),
    c.env.DB.prepare(`SELECT code, name, flag FROM silos`).all<{ code: string; name: string; flag: string }>(),
  ]);

  const rows = sourceArticlesRes.results || [];
  if (rows.length === 0) {
    return c.json({ error: 'Source not found' }, 404);
  }

  const totalAll = periodTotals?.total_all ?? 0;
  const totalDay = periodTotals?.total_day ?? 0;
  const totalMonth = periodTotals?.total_month ?? 0;
  const totalYear = periodTotals?.total_year ?? 0;

  const globalMoodCounts: Record<Emotion, number> = { joy: 0, fear: 0, hate: 0 };
  for (const g of globalMoodRows.results || []) {
    globalMoodCounts[g.emotion] = g.cnt;
  }
  const globalEmotionBaseline: Record<Emotion, number> = {
    joy: roundPct(globalMoodCounts.joy, totalAll),
    fear: roundPct(globalMoodCounts.fear, totalAll),
    hate: roundPct(globalMoodCounts.hate, totalAll),
  };

  const emotions: Record<Emotion, number> = { joy: 0, fear: 0, hate: 0 };
  const timeCounts: Record<TimeFocus, number> = { now: 0, future: 0, past: 0 };
  const catCounts = new Map<CategoryId, number>();
  const siloCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  const trendMap = new Map<string, { date: string; total: number; joy: number; fear: number; hate: number }>();

  let dayCount = 0;
  let monthCount = 0;
  let yearCount = 0;

  for (const r of rows) {
    const pub = r.published_at || '';
    const dayKey = pub.slice(0, 10);
    if (dayKey === todayPrefix) dayCount++;
    if (pub.slice(0, 7) === monthPrefix) monthCount++;
    if (pub.slice(0, 4) === yearPrefix) yearCount++;

    emotions[r.emotion] = (emotions[r.emotion] || 0) + 1;
    timeCounts[r.time_focus] = (timeCounts[r.time_focus] || 0) + 1;
    catCounts.set(r.category, (catCounts.get(r.category) || 0) + 1);
    siloCounts.set(r.silo, (siloCounts.get(r.silo) || 0) + 1);

    let parsedTags: string[] = [];
    try {
      const p = JSON.parse(r.tags_json || '[]');
      if (Array.isArray(p)) parsedTags = p;
    } catch {
      parsedTags = [];
    }
    for (const tag of parsedTags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }

    if (dayKey.length === 10) {
      const existing = trendMap.get(dayKey) || { date: dayKey, total: 0, joy: 0, fear: 0, hate: 0 };
      existing.total += 1;
      existing[r.emotion] += 1;
      trendMap.set(dayKey, existing);
    }
  }

  const totalSource = rows.length;
  const emotionPercentages: Record<Emotion, number> = {
    joy: roundPct(emotions.joy, totalSource),
    fear: roundPct(emotions.fear, totalSource),
    hate: roundPct(emotions.hate, totalSource),
  };
  const dominantEmotion: Emotion =
    emotions.hate >= emotions.fear && emotions.hate >= emotions.joy
      ? 'hate'
      : emotions.fear >= emotions.joy
        ? 'fear'
        : 'joy';

  const siloMeta = new Map((silosRes.results || []).map((s) => [s.code, s]));
  const recentArticles = await hydrateArticles(c.env.DB, rows.slice(0, 18));

  const breakdown: SourceBreakdown = {
    domain,
    displayName: rows[0].source,
    totalArticles: totalSource,
    percentageOfAll: roundPct(totalSource, totalAll),
    day: { count: dayCount, totalAllSources: totalDay, percentage: roundPct(dayCount, totalDay) },
    month: { count: monthCount, totalAllSources: totalMonth, percentage: roundPct(monthCount, totalMonth) },
    year: { count: yearCount, totalAllSources: totalYear, percentage: roundPct(yearCount, totalYear) },
    emotions,
    emotionPercentages,
    dominantEmotion,
    editorialVerdict: buildEditorialVerdict(emotionPercentages),
    latestPublishedAt: rows[0].published_at || null,
    globalEmotionBaseline,
    byTimeFocus: (['now', 'future', 'past'] as TimeFocus[]).map((tf) => ({
      timeFocus: tf,
      count: timeCounts[tf] || 0,
      percentage: roundPct(timeCounts[tf] || 0, totalSource),
    })),
    byCategory: [...catCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, count]) => ({
        category,
        count,
        percentage: roundPct(count, totalSource),
      })),
    bySilo: [...siloCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => {
        const meta = siloMeta.get(code);
        return {
          code,
          name: meta?.name || code.toUpperCase(),
          flag: meta?.flag || '🌐',
          count,
          percentage: roundPct(count, totalSource),
        };
      }),
    topTags: [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([tag, count]) => ({
        tag,
        count,
        percentage: roundPct(count, totalSource),
      })),
    dailyTrend: [...trendMap.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14),
    recentArticles,
  };

  return c.json(breakdown);
});

// 8. Citizen Tips (public)
app.get('/api/tips', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, url, title, category, emotion, time_focus, silo, author_name, status, promoted_article_id, created_at
     FROM tips ORDER BY created_at DESC LIMIT 30`
  ).all<{
    id: string;
    url: string;
    title: string;
    category: CategoryId;
    emotion: Emotion;
    time_focus: TimeFocus;
    silo: string;
    author_name: string;
    status: 'pending' | 'approved' | 'rejected';
    promoted_article_id: string | null;
    created_at: string;
  }>();

  const tips: Tip[] = (rows.results || []).map((r) => ({
    id: r.id,
    url: r.url,
    title: r.title,
    category: r.category,
    emotion: r.emotion,
    timeFocus: r.time_focus,
    silo: r.silo,
    note: '',
    authorName: r.author_name,
    status: r.status,
    promotedArticleId: r.promoted_article_id,
    createdAt: r.created_at,
  }));

  return c.json({ tips });
});

app.post('/api/tips', async (c) => {
  const body = await c.req.json<Partial<Tip>>().catch(() => ({} as Partial<Tip>));
  const title = (body.title || '').trim();
  const url = (body.url || '').trim();
  const note = (body.note || '').trim().slice(0, 500);
  const authorName = (body.authorName || 'Citizen Reporter').trim().slice(0, 40) || 'Citizen Reporter';
  const silo = (body.silo || 'global').trim();
  const category = (body.category || 'general') as CategoryId;
  const emotion = (body.emotion || 'fear') as Emotion;
  const timeFocus = (body.timeFocus || 'now') as TimeFocus;

  if (title.length < 6 || title.length > 180) {
    return c.json({ error: 'Headline must be between 6 and 180 characters.' }, 400);
  }
  if (!/^https?:\/\/.+/i.test(url)) {
    return c.json({ error: 'Please provide a valid http(s) source URL.' }, 400);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO tips (id, url, title, category, emotion, time_focus, silo, note, author_name, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(id, url, title, category, emotion, timeFocus, silo, note, authorName, createdAt)
    .run();

  return c.json(
    {
      tip: {
        id,
        url,
        title,
        category,
        emotion,
        timeFocus,
        silo,
        note,
        authorName,
        status: 'pending',
        createdAt,
      },
    },
    201
  );
});

// 9. Custom Feeds
function mapFeedRow(r: {
  id: string;
  name: string;
  description: string;
  emotions_json: string;
  silos_json: string;
  categories_json: string;
  time_foci_json: string;
  source_type: 'both' | SourceType;
  keywords_json: string;
  is_public: number;
  views_count: number;
  created_at: string;
}): CustomFeed {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    emotions: JSON.parse(r.emotions_json || '[]'),
    silos: JSON.parse(r.silos_json || '[]'),
    categories: JSON.parse(r.categories_json || '[]'),
    timeFoci: JSON.parse(r.time_foci_json || '[]'),
    sourceType: r.source_type,
    keywords: JSON.parse(r.keywords_json || '[]'),
    isPublic: Boolean(r.is_public),
    viewsCount: r.views_count,
    createdAt: r.created_at,
  };
}

app.get('/api/feeds', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT * FROM custom_feeds WHERE is_public = 1 ORDER BY views_count DESC, created_at DESC LIMIT 40`
  ).all<Parameters<typeof mapFeedRow>[0]>();
  return c.json({ feeds: (rows.results || []).map(mapFeedRow) });
});

app.get('/api/feeds/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare(`SELECT * FROM custom_feeds WHERE id = ?`)
    .bind(id)
    .first<Parameters<typeof mapFeedRow>[0]>();
  if (!row) return c.json({ error: 'Feed not found' }, 404);
  await c.env.DB.prepare(`UPDATE custom_feeds SET views_count = views_count + 1 WHERE id = ?`).bind(id).run();
  row.views_count += 1;
  return c.json({ feed: mapFeedRow(row) });
});

app.post('/api/feeds', async (c) => {
  const body = await c.req.json<Partial<CustomFeed>>().catch(() => ({} as Partial<CustomFeed>));
  const name = (body.name || '').trim();
  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Feed name must be 2-60 characters.' }, 400);
  }
  const id = crypto.randomUUID().slice(0, 10);
  const createdAt = new Date().toISOString();
  const description = (body.description || '').trim().slice(0, 200);
  const emotions = Array.isArray(body.emotions) ? body.emotions : [];
  const silos = Array.isArray(body.silos) ? body.silos : [];
  const categories = Array.isArray(body.categories) ? body.categories : [];
  const timeFoci = Array.isArray(body.timeFoci) ? body.timeFoci : [];
  const sourceType = body.sourceType || 'both';
  const keywords = Array.isArray(body.keywords) ? body.keywords.slice(0, 10) : [];

  await c.env.DB.prepare(
    `INSERT INTO custom_feeds (id, name, description, emotions_json, silos_json, categories_json, time_foci_json, source_type, keywords_json, is_public, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  )
    .bind(
      id,
      name,
      description,
      JSON.stringify(emotions),
      JSON.stringify(silos),
      JSON.stringify(categories),
      JSON.stringify(timeFoci),
      sourceType,
      JSON.stringify(keywords),
      createdAt
    )
    .run();

  return c.json(
    {
      feed: {
        id,
        name,
        description,
        emotions,
        silos,
        categories,
        timeFoci,
        sourceType,
        keywords,
        isPublic: true,
        viewsCount: 0,
        createdAt,
      },
    },
    201
  );
});

app.delete('/api/feeds/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare(`DELETE FROM custom_feeds WHERE id = ?`).bind(id).run();
  return c.json({ ok: true });
});

// ==================== ADMIN ROUTES ====================

app.post('/api/admin/verify', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  return c.json({ ok: true, user: auth.user });
});

app.get('/api/admin/admins', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const envAdmins = [...getEnvAdminEmails(c.env)];
  const dbRows = await c.env.DB.prepare(
    `SELECT email, added_by, created_at FROM admin_emails ORDER BY created_at ASC`
  ).all<{ email: string; added_by: string; created_at: string }>();
  const map = new Map<string, { email: string; addedBy: string; locked: boolean }>();
  for (const e of envAdmins) {
    map.set(e, { email: e, addedBy: 'env', locked: true });
  }
  for (const r of dbRows.results || []) {
    const lower = r.email.toLowerCase();
    if (!map.has(lower)) {
      map.set(lower, { email: lower, addedBy: r.added_by, locked: false });
    }
  }
  return c.json({ admins: [...map.values()] });
});

app.post('/api/admin/admins', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const body = await c.req.json<{ email?: string }>().catch(() => ({} as { email?: string }));
  const email = (body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: 'Valid email address required.' }, 400);
  }
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO admin_emails (email, added_by) VALUES (?, ?)`
  )
    .bind(email, auth.user?.email || 'admin')
    .run();
  return c.json({ ok: true, email }, 201);
});

app.delete('/api/admin/admins/:email', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const email = decodeURIComponent(c.req.param('email')).trim().toLowerCase();
  if (getEnvAdminEmails(c.env).has(email)) {
    return c.json({ error: 'Primary admin email cannot be removed.' }, 400);
  }
  await c.env.DB.prepare(`DELETE FROM admin_emails WHERE lower(email) = ?`).bind(email).run();
  return c.json({ ok: true });
});

app.post('/api/admin/sync', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const result = await syncNewsFeeds(c.env);
  return c.json({ ok: true, ...result });
});

app.post('/api/admin/reclassify', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const result = await reclassifyAllArticles(c.env);
  return c.json({ ok: true, ...result });
});

app.get('/api/admin/sync-runs', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const rows = await c.env.DB.prepare(
    `SELECT * FROM sync_runs ORDER BY started_at DESC LIMIT 15`
  ).all();
  return c.json({ runs: rows.results || [] });
});

app.get('/api/admin/articles', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const rows = await c.env.DB.prepare(
    `SELECT * FROM articles ORDER BY pinned DESC, published_at DESC LIMIT 120`
  ).all<ArticleRow>();
  const articles = await hydrateArticles(c.env.DB, rows.results || []);
  return c.json({ articles });
});

app.post('/api/admin/articles', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const body = await c.req.json<Partial<NewsArticle>>().catch(() => ({} as Partial<NewsArticle>));
  if (!body.title || !body.summary || !body.url) {
    return c.json({ error: 'title, summary, and url are required.' }, 400);
  }
  const id = crypto.randomUUID();
  const publishedAt = body.publishedAt || new Date().toISOString();
  const sourceName = (body.source || 'GlobalNews Desk').trim();
  const classified = classifyArticle({
    title: body.title.trim(),
    summary: body.summary.trim(),
    url: body.url.trim(),
    source: sourceName,
    feedSilo: body.silo || 'global',
    defaultCategory: body.category || 'general',
  });
  await c.env.DB.prepare(
    `INSERT INTO articles (id, title, summary, emotion, category, source, source_domain, tags_json, url, image_url, published_at, time_focus, source_type, silo, pinned, hidden, hotness)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 80)`
  )
    .bind(
      id,
      body.title.trim(),
      body.summary.trim(),
      body.emotion || classified.emotion,
      body.category || classified.category,
      sourceName,
      classified.sourceDomain,
      JSON.stringify(classified.tags),
      body.url.trim(),
      body.imageUrl || null,
      publishedAt,
      body.timeFocus || classified.timeFocus,
      body.sourceType || 'mainstream',
      body.silo || classified.silo,
      body.pinned ? 1 : 0,
      body.hidden ? 1 : 0
    )
    .run();

  return c.json({ ok: true, id }, 201);
});

app.patch('/api/admin/articles/:id', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const id = c.req.param('id');
  const body = await c.req.json<Partial<NewsArticle>>().catch(() => ({} as Partial<NewsArticle>));

  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  if (body.title !== undefined) { sets.push('title = ?'); vals.push(body.title); }
  if (body.summary !== undefined) { sets.push('summary = ?'); vals.push(body.summary); }
  if (body.emotion !== undefined) { sets.push('emotion = ?'); vals.push(body.emotion); }
  if (body.category !== undefined) { sets.push('category = ?'); vals.push(body.category); }
  if (body.timeFocus !== undefined) { sets.push('time_focus = ?'); vals.push(body.timeFocus); }
  if (body.silo !== undefined) { sets.push('silo = ?'); vals.push(body.silo); }
  if (body.pinned !== undefined) { sets.push('pinned = ?'); vals.push(body.pinned ? 1 : 0); }
  if (body.hidden !== undefined) { sets.push('hidden = ?'); vals.push(body.hidden ? 1 : 0); }

  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400);
  vals.push(id);
  await c.env.DB.prepare(`UPDATE articles SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
  return c.json({ ok: true });
});

app.delete('/api/admin/articles/:id', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const id = c.req.param('id');
  await c.env.DB.prepare(`DELETE FROM articles WHERE id = ?`).bind(id).run();
  return c.json({ ok: true });
});

app.get('/api/admin/tips', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const rows = await c.env.DB.prepare(`SELECT * FROM tips ORDER BY created_at DESC LIMIT 100`).all<{
    id: string;
    url: string;
    title: string;
    category: CategoryId;
    emotion: Emotion;
    time_focus: TimeFocus;
    silo: string;
    note: string;
    author_name: string;
    status: 'pending' | 'approved' | 'rejected';
    promoted_article_id: string | null;
    created_at: string;
  }>();

  return c.json({
    tips: (rows.results || []).map((r) => ({
      id: r.id,
      url: r.url,
      title: r.title,
      category: r.category,
      emotion: r.emotion,
      timeFocus: r.time_focus,
      silo: r.silo,
      note: r.note,
      authorName: r.author_name,
      status: r.status,
      promotedArticleId: r.promoted_article_id,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/admin/tips/:id/promote', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const tipId = c.req.param('id');
  const tip = await c.env.DB.prepare(`SELECT * FROM tips WHERE id = ?`).bind(tipId).first<{
    id: string;
    url: string;
    title: string;
    category: CategoryId;
    emotion: Emotion;
    time_focus: TimeFocus;
    silo: string;
    note: string;
    author_name: string;
  }>();
  if (!tip) return c.json({ error: 'Tip not found' }, 404);

  const articleId = crypto.randomUUID();
  const summary = tip.note || `Citizen dispatch submitted by ${tip.author_name}.`;
  const classified = classifyArticle({
    title: tip.title,
    summary,
    url: tip.url,
    source: `Citizen: ${tip.author_name}`,
    feedSilo: tip.silo,
    defaultCategory: tip.category,
  });
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO articles (id, title, summary, emotion, category, source, source_domain, tags_json, url, published_at, time_focus, source_type, silo, hotness)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'citizen', ?, 75)`
  )
    .bind(
      articleId,
      tip.title,
      summary,
      tip.emotion || classified.emotion,
      tip.category || classified.category,
      `Citizen: ${tip.author_name}`,
      classified.sourceDomain,
      JSON.stringify(classified.tags),
      tip.url,
      new Date().toISOString(),
      tip.time_focus || classified.timeFocus,
      tip.silo || classified.silo
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE tips SET status = 'approved', promoted_article_id = ? WHERE id = ?`
  )
    .bind(articleId, tipId)
    .run();

  return c.json({ ok: true, articleId });
});

app.patch('/api/admin/tips/:id', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const tipId = c.req.param('id');
  const body = await c.req.json<{ status?: 'pending' | 'approved' | 'rejected' }>().catch(() => ({} as { status?: 'pending' | 'approved' | 'rejected' }));
  if (!body.status) return c.json({ error: 'status required' }, 400);
  await c.env.DB.prepare(`UPDATE tips SET status = ? WHERE id = ?`).bind(body.status, tipId).run();
  return c.json({ ok: true });
});

app.delete('/api/admin/tips/:id', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  await c.env.DB.prepare(`DELETE FROM tips WHERE id = ?`).bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

app.post('/api/admin/silos', async (c) => {
  const auth = await requireAdmin(c);
  if (!auth.ok) return c.json({ error: auth.error }, auth.status);
  const body = await c.req.json<Partial<Silo>>().catch(() => ({} as Partial<Silo>));
  const code = (body.code || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!code || !body.name) return c.json({ error: 'code and name required' }, 400);
  await c.env.DB.prepare(
    `INSERT INTO silos (code, name, flag, description, priority, hidden)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET name = excluded.name, flag = excluded.flag, description = excluded.description, priority = excluded.priority, hidden = excluded.hidden`
  )
    .bind(
      code,
      body.name.trim(),
      body.flag || '🌍',
      (body.description || '').trim(),
      Number(body.priority ?? 50),
      body.hidden ? 1 : 0
    )
    .run();
  return c.json({ ok: true });
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(syncNewsFeeds(env));
  },
};
