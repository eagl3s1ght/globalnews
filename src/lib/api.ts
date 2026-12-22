import type {
  ArticleComment,
  AuthUser,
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
    credentials: 'include',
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
  // Auth
  getAuthMe: () => request<{ user: AuthUser | null; googleClientId: string }>('/api/auth/me'),

  loginWithGoogle: (credential: string) =>
    request<{ user: AuthUser }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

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

  // Admin (cookie-authenticated for Google admins; optional passcode fallback)
  adminSync: () =>
    request<{ ok: boolean; fetched: number; inserted: number; aiEnriched: number }>('/api/admin/sync', {
      method: 'POST',
    }),

  adminReclassify: () =>
    request<{ ok: boolean; processed: number; updated: number }>('/api/admin/reclassify', {
      method: 'POST',
    }),

  adminSyncRuns: () =>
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
    }>('/api/admin/sync-runs'),

  adminGetArticles: () => request<{ articles: NewsArticle[] }>('/api/admin/articles'),

  adminCreateArticle: (payload: Partial<NewsArticle>) =>
    request<{ ok: boolean; id: string }>('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateArticle: (id: string, payload: Partial<NewsArticle>) =>
    request<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeleteArticle: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminGetTips: () => request<{ tips: Tip[] }>('/api/admin/tips'),

  adminPromoteTip: (id: string) =>
    request<{ ok: boolean; articleId: string }>(`/api/admin/tips/${encodeURIComponent(id)}/promote`, {
      method: 'POST',
    }),

  adminUpdateTip: (id: string, status: 'pending' | 'approved' | 'rejected') =>
    request<{ ok: boolean }>(`/api/admin/tips/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  adminDeleteTip: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/tips/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminSaveSilo: (silo: Partial<Silo>) =>
    request<{ ok: boolean }>('/api/admin/silos', {
      method: 'POST',
      body: JSON.stringify(silo),
    }),

  adminGetAdmins: () =>
    request<{ admins: Array<{ email: string; addedBy: string; locked: boolean }> }>('/api/admin/admins'),

  adminAddAdmin: (email: string) =>
    request<{ ok: boolean; email: string }>('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  adminRemoveAdmin: (email: string) =>
    request<{ ok: boolean }>(`/api/admin/admins/${encodeURIComponent(email)}`, {
      method: 'DELETE',
    }),
};
