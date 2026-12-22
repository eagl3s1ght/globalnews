import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pin,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { CategoryId, Emotion, NewsArticle, Silo, TimeFocus, Tip } from '../../shared/types';
import { CATEGORIES } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';

export function AdminNewsroom({
  silos,
  onDataChanged,
}: {
  silos: Silo[];
  onDataChanged: () => void;
}) {
  const [passcode, setPasscode] = useState(() => sessionStorage.getItem('gn_admin_code') || '');
  const [unlocked, setUnlocked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<'articles' | 'tips' | 'sync'>('articles');

  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [tips, setTips] = useState<Tip[]>([]);
  const [runs, setRuns] = useState<
    Array<{
      id: string;
      started_at: string;
      finished_at: string | null;
      fetched_count: number;
      inserted_count: number;
      ai_enriched_count: number;
      status: string;
      error: string | null;
    }>
  >([]);
  const [syncing, setSyncing] = useState(false);
  const [reclassifying, setReclassifying] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  // Manual article form
  const [showPublish, setShowPublish] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newSource, setNewSource] = useState('GlobalNews Desk');
  const [newSilo, setNewSilo] = useState('global');
  const [newCategory, setNewCategory] = useState<CategoryId>('general');
  const [newEmotion, setNewEmotion] = useState<Emotion>('joy');
  const [newFocus, setNewFocus] = useState<TimeFocus>('now');

  const loadAll = async (code: string) => {
    const [aRes, tRes, rRes] = await Promise.all([
      api.adminGetArticles(code),
      api.adminGetTips(code),
      api.adminSyncRuns(code),
    ]);
    setArticles(aRes.articles);
    setTips(tRes.tips);
    setRuns(rRes.runs);
  };

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setAuthError(null);
    try {
      await api.adminVerify(passcode);
      sessionStorage.setItem('gn_admin_code', passcode);
      setUnlocked(true);
      await loadAll(passcode);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid passcode');
      setUnlocked(false);
    }
  };

  useEffect(() => {
    if (passcode) {
      handleLogin();
    }
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await api.adminSync(passcode);
      setSyncResult(
        `Synced! Fetched ${res.fetched} RSS items, inserted ${res.inserted} new (${res.aiEnriched} AI-enriched).`
      );
      await loadAll(passcode);
      onDataChanged();
    } catch (err) {
      setSyncResult(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleReclassify = async () => {
    setReclassifying(true);
    setSyncResult(null);
    try {
      const res = await api.adminReclassify(passcode);
      setSyncResult(`Reclassified ${res.processed} articles (${res.updated} updated with improved silo/emotion/tags).`);
      await loadAll(passcode);
      onDataChanged();
    } catch (err) {
      setSyncResult(err instanceof Error ? err.message : 'Reclassify failed');
    } finally {
      setReclassifying(false);
    }
  };

  const handleManualPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminCreateArticle(passcode, {
      title: newTitle,
      summary: newSummary,
      url: newUrl,
      source: newSource,
      silo: newSilo,
      category: newCategory,
      emotion: newEmotion,
      timeFocus: newFocus,
    });
    setNewTitle('');
    setNewSummary('');
    setNewUrl('');
    setShowPublish(false);
    await loadAll(passcode);
    onDataChanged();
  };

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-md gn-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5" />
          <h1 className="font-display text-xl font-bold">Newsroom Admin</h1>
        </div>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Enter your deployment <code>ADMIN_PASSCODE</code> to manage stories, review citizen tips, and trigger wire syncs.
        </p>
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Admin passcode"
            required
            className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
            style={{ borderColor: 'var(--border)' }}
          />
          {authError && <p className="text-xs text-rose-500">{authError}</p>}
          <button
            type="submit"
            className="gn-accent-btn w-full py-2 text-sm font-semibold cursor-pointer"
          >
            Unlock Newsroom
          </button>
        </form>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Newsroom Admin</h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Manage live wire syncs, articles, and citizen tip promotions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="gn-accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing Wires...' : 'Sync RSS Now'}
          </button>
          <button
            onClick={handleReclassify}
            disabled={reclassifying}
            className="gn-card inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {reclassifying ? 'Reclassifying...' : 'Reclassify All'}
          </button>
          <button
            onClick={() => {
              sessionStorage.removeItem('gn_admin_code');
              setPasscode('');
              setUnlocked(false);
            }}
            className="gn-card inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Lock
          </button>
        </div>
      </div>

      {syncResult && (
        <div className="gn-card p-3 text-xs font-medium border-emerald-500/40 bg-emerald-500/10">
          {syncResult}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b pb-2" style={{ borderColor: 'var(--border)' }}>
        {(
          [
            ['articles', `Articles (${articles.length})`],
            ['tips', `Citizen Tips (${tips.filter((t) => t.status === 'pending').length} pending)`],
            ['sync', `Sync History (${runs.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={
              tab === id
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                : { color: 'var(--text-muted)' }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'articles' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowPublish((v) => !v)}
              className="gn-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> {showPublish ? 'Cancel' : 'Publish Manual Story'}
            </button>
          </div>

          {showPublish && (
            <form onSubmit={handleManualPublish} className="gn-card p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Headline *"
                  className="rounded-lg border px-3 py-2 text-xs bg-transparent"
                  style={{ borderColor: 'var(--border)' }}
                />
                <input
                  required
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="Source URL *"
                  className="rounded-lg border px-3 py-2 text-xs bg-transparent"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
              <textarea
                required
                rows={2}
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Summary *"
                className="w-full rounded-lg border px-3 py-2 text-xs bg-transparent"
                style={{ borderColor: 'var(--border)' }}
              />
              <div className="grid gap-2 sm:grid-cols-5">
                <input
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                  placeholder="Source"
                  className="rounded-lg border px-2.5 py-1.5 text-xs bg-transparent"
                  style={{ borderColor: 'var(--border)' }}
                />
                <select
                  value={newSilo}
                  onChange={(e) => setNewSilo(e.target.value)}
                  className="rounded-lg border px-2 py-1.5 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  {silos.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.flag} {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as CategoryId)}
                  className="rounded-lg border px-2 py-1.5 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newEmotion}
                  onChange={(e) => setNewEmotion(e.target.value as Emotion)}
                  className="rounded-lg border px-2 py-1.5 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <option value="joy">Joy</option>
                  <option value="fear">Fear</option>
                  <option value="hate">Conflict</option>
                </select>
                <select
                  value={newFocus}
                  onChange={(e) => setNewFocus(e.target.value as TimeFocus)}
                  className="rounded-lg border px-2 py-1.5 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <option value="now">Now</option>
                  <option value="future">Next</option>
                  <option value="past">Archive</option>
                </select>
              </div>
              <button type="submit" className="gn-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer">
                Publish Story
              </button>
            </form>
          )}

          <div className="space-y-2">
            {articles.map((a) => (
              <div
                key={a.id}
                className={`gn-card p-3.5 flex flex-wrap items-center justify-between gap-3 ${a.hidden ? 'opacity-50' : ''}`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <EmotionBadge emotion={a.emotion} size="xs" />
                    <span className="text-[10px] font-mono uppercase gn-muted px-1.5 py-0.5 rounded">
                      {a.silo}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {a.source} · {formatRelativeTime(a.publishedAt)}
                    </span>
                  </div>
                  <div className="font-display text-sm font-bold truncate">{a.title}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={async () => {
                      await api.adminUpdateArticle(passcode, a.id, { pinned: !a.pinned });
                      await loadAll(passcode);
                      onDataChanged();
                    }}
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{
                      borderColor: 'var(--border)',
                      color: a.pinned ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                    title={a.pinned ? 'Unpin' : 'Pin to top'}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={async () => {
                      await api.adminUpdateArticle(passcode, a.id, { hidden: !a.hidden });
                      await loadAll(passcode);
                      onDataChanged();
                    }}
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                    title={a.hidden ? 'Show' : 'Hide'}
                  >
                    {a.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={async () => {
                      await api.adminDeleteArticle(passcode, a.id);
                      await loadAll(passcode);
                      onDataChanged();
                    }}
                    className="p-1.5 rounded-lg border text-rose-500 cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tips' && (
        <div className="space-y-3">
          {tips.length === 0 ? (
            <div className="gn-card p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
              No citizen tips yet.
            </div>
          ) : (
            tips.map((t) => (
              <div key={t.id} className="gn-card p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <EmotionBadge emotion={t.emotion} size="xs" />
                    <span className="text-[11px] uppercase font-bold">{t.status}</span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {t.silo} · by {t.authorName}
                    </span>
                  </div>
                  <a href={t.url} target="_blank" rel="noopener noreferrer" className="font-display text-sm font-bold hover:underline block">
                    {t.title}
                  </a>
                  {t.note && <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t.note}</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  {t.status !== 'approved' && (
                    <button
                      onClick={async () => {
                        await api.adminPromoteTip(passcode, t.id);
                        await loadAll(passcode);
                        onDataChanged();
                      }}
                      className="gn-accent-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> Promote
                    </button>
                  )}
                  {t.status === 'pending' && (
                    <button
                      onClick={async () => {
                        await api.adminUpdateTip(passcode, t.id, 'rejected');
                        await loadAll(passcode);
                      }}
                      className="gn-card inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await api.adminDeleteTip(passcode, t.id);
                      await loadAll(passcode);
                    }}
                    className="gn-card p-1.5 text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'sync' && (
        <div className="space-y-2">
          {runs.map((r) => (
            <div key={r.id} className="gn-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className={`font-bold uppercase mr-2 ${r.status === 'ok' ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {r.status}
                </span>
                <span>{formatRelativeTime(r.started_at)}</span>
                {r.error && <span className="text-rose-500 ml-2">{r.error}</span>}
              </div>
              <div style={{ color: 'var(--text-muted)' }}>
                Fetched <strong>{r.fetched_count}</strong> · Inserted <strong>{r.inserted_count}</strong> · AI <strong>{r.ai_enriched_count}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
