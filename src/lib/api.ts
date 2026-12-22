import type {
  ArticleComment,
  CustomFeed,
  NewsArticle,
  PulseStats,
  Reaction,
  Silo,
  SourceBreakdown,
  SourceSummary,
  Tip,
} from '../../shared/types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface ArticleQuery {
  silo?: string;
  emotion?: string;
  timeFocus?: string;
  category?: string;
  tag?: string;
  sourceDomain?: string;
  sourceType?: string;
  q?: string;
  sort?: 'latest' | 'trending';
  limit?: number;
  offset?: number;
}

export const api = {
  getHealth: () =>
    request<{
      status: string;
      version: string;
      siteName: string;
      articlesCount: number;
      lastSyncAt: string | null;
      lastSyncStatus: string | null;
      geminiConfigured: boolean;
    }>('/api/health'),

  getSilos: (includeHidden = false) =>
    request<{ silos: Silo[] }>(`/api/silos${includeHidden ? '?includeHidden=1' : ''}`),

  getArticles: (query: ArticleQuery = {}) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        params.set(k, String(v));
      }
    });
    const qs = params.toString();
    return request<{ articles: NewsArticle[]; total: number; limit: number; offset: number }>(
      `/api/articles${qs ? `?${qs}` : ''}`
    );
  },

  getArticle: (id: string) =>
    request<{ article: NewsArticle; comments: ArticleComment[] }>(`/api/articles/${encodeURIComponent(id)}`),

  reactToArticle: (id: string, emoji: string) =>
    request<{ reactions: Reaction[] }>(`/api/articles/${encodeURIComponent(id)}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),

  postComment: (id: string, authorName: string, body: string) =>
    request<{ comment: ArticleComment }>(`/api/articles/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ authorName, body }),
    }),

  getStats: () => request<PulseStats>('/api/stats'),

  getSources: () =>
    request<{
      sources: SourceSummary[];
      totals: { all: number; day: number; month: number; year: number };
    }>('/api/sources'),

  getSourceBreakdown: (domain: string) =>
    request<SourceBreakdown>(`/api/sources/${encodeURIComponent(domain)}`),

  getTips: () => request<{ tips: Tip[] }>('/api/tips'),

  submitTip: (tip: {
    title: string;
    url: string;
    silo: string;
    category: string;
    emotion: string;
    timeFocus: string;
    note: string;
    authorName: string;
  }) =>
    request<{ tip: Tip }>('/api/tips', {
      method: 'POST',
      body: JSON.stringify(tip),
    }),

  getFeeds: () => request<{ feeds: CustomFeed[] }>('/api/feeds'),

  getFeed: (id: string) => request<{ feed: CustomFeed }>(`/api/feeds/${encodeURIComponent(id)}`),

  createFeed: (feed: Partial<CustomFeed>) =>
    request<{ feed: CustomFeed }>('/api/feeds', {
      method: 'POST',
      body: JSON.stringify(feed),
    }),

  deleteFeed: (id: string) =>
    request<{ ok: boolean }>(`/api/feeds/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Admin
  adminVerify: (passcode: string) =>
    request<{ ok: boolean }>('/api/admin/verify', {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminSync: (passcode: string) =>
    request<{ ok: boolean; fetched: number; inserted: number; aiEnriched: number }>('/api/admin/sync', {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminReclassify: (passcode: string) =>
    request<{ ok: boolean; processed: number; updated: number }>('/api/admin/reclassify', {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminSyncRuns: (passcode: string) =>
    request<{
      runs: Array<{
        id: string;
        started_at: string;
        finished_at: string | null;
        fetched_count: number;
        inserted_count: number;
        ai_enriched_count: number;
        status: string;
        error: string | null;
      }>;
    }>('/api/admin/sync-runs', {
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminGetArticles: (passcode: string) =>
    request<{ articles: NewsArticle[] }>('/api/admin/articles', {
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminCreateArticle: (passcode: string, payload: Partial<NewsArticle>) =>
    request<{ ok: boolean; id: string }>('/api/admin/articles', {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
      body: JSON.stringify(payload),
    }),

  adminUpdateArticle: (passcode: string, id: string, payload: Partial<NewsArticle>) =>
    request<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'X-Admin-Passcode': passcode },
      body: JSON.stringify(payload),
    }),

  adminDeleteArticle: (passcode: string, id: string) =>
    request<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminGetTips: (passcode: string) =>
    request<{ tips: Tip[] }>('/api/admin/tips', {
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminPromoteTip: (passcode: string, id: string) =>
    request<{ ok: boolean; articleId: string }>(`/api/admin/tips/${encodeURIComponent(id)}/promote`, {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminUpdateTip: (passcode: string, id: string, status: 'pending' | 'approved' | 'rejected') =>
    request<{ ok: boolean }>(`/api/admin/tips/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'X-Admin-Passcode': passcode },
      body: JSON.stringify({ status }),
    }),

  adminDeleteTip: (passcode: string, id: string) =>
    request<{ ok: boolean }>(`/api/admin/tips/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Passcode': passcode },
    }),

  adminSaveSilo: (passcode: string, silo: Partial<Silo>) =>
    request<{ ok: boolean }>('/api/admin/silos', {
      method: 'POST',
      headers: { 'X-Admin-Passcode': passcode },
      body: JSON.stringify(silo),
    }),
};
