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
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthUser, CategoryId, Emotion, NewsArticle, Silo, TimeFocus, Tip } from '../../shared/types';
import { CATEGORIES } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AdminNewsroom({
  silos,
  user,
  googleClientId,
  onGoogleCredential,
  onLogout,
  onDataChanged,
}: {
  silos: Silo[];
  user: AuthUser | null;
  googleClientId: string;
  onGoogleCredential: (credential: string) => void;
  onLogout: () => void;
  onDataChanged: () => void;
}) {
  const [tab, setTab] = useState<'articles' | 'tips' | 'sync' | 'access'>('articles');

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
  const [admins, setAdmins] = useState<Array<{ email: string; addedBy: string; locked: boolean }>>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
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

  const loadAll = async () => {
    const [aRes, tRes, rRes, admRes] = await Promise.all([
      api.adminGetArticles(),
      api.adminGetTips(),
      api.adminSyncRuns(),
      api.adminGetAdmins(),
    ]);
    setArticles(aRes.articles);
    setTips(tRes.tips);
    setRuns(rRes.runs);
    setAdmins(admRes.admins);
  };

  useEffect(() => {
    if (user?.isAdmin) {
      loadAll().catch((err) => setSyncResult(err.message));
    }
  }, [user?.id, user?.isAdmin]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await api.adminSync();
      setSyncResult(
        `Synced! Fetched ${res.fetched} RSS items, inserted ${res.inserted} new (${res.aiEnriched} AI-enriched).`
      );
      await loadAll();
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
      const res = await api.adminReclassify();
      setSyncResult(`Reclassified ${res.processed} articles (${res.updated} updated).`);
      await loadAll();
      onDataChanged();
    } catch (err) {
      setSyncResult(err instanceof Error ? err.message : 'Reclassify failed');
    } finally {
      setReclassifying(false);
    }
  };

  const handleManualPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminCreateArticle({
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
    await loadAll();
    onDataChanged();
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) return;
    setSyncResult(null);
    try {
      await api.adminAddAdmin(newAdminEmail.trim());
      setNewAdminEmail('');
      await loadAll();
    } catch (err) {
      setSyncResult(err instanceof Error ? err.message : 'Failed to add editor');
    }
  };

  // Gate 1: Not signed in
  if (!user) {
    return (
      <div className="mx-auto max-w-md gn-card p-6 space-y-4 text-center">
        <div className="flex items-center justify-center gap-2">
          <Lock className="h-5 w-5" />
          <h1 className="font-display text-xl font-bold">Newsroom Access</h1>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Sign in with an authorized Google account to manage stories, review citizen tips, and trigger wire syncs.
        </p>
        <div className="flex justify-center pt-1">
          <GoogleSignInButton
            clientId={googleClientId}
            onCredential={onGoogleCredential}
            size="large"
            text="signin_with"
          />
        </div>
      </div>
    );
  }

  // Gate 2: Signed in, but NOT in Newsroom allowlist
  if (!user.isAdmin) {
    return (
      <div className="mx-auto max-w-md gn-card p-6 space-y-4 text-center">
        <div className="flex items-center justify-center gap-2 text-amber-500">
          <ShieldAlert className="h-5 w-5" />
          <h1 className="font-display text-xl font-bold" style={{ color: 'var(--text)' }}>
            Newsroom Restricted
          </h1>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          You are signed in as <strong>{user.email}</strong>. Anyone can sign in to GlobalNews, but the Newsroom is restricted to selected editors.
        </p>
        <button
          onClick={onLogout}
          className="gn-card inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out &amp; switch account
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Newsroom Admin</h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Signed in as <strong>{user.email}</strong> · Manage wire syncs, articles, tips, and editor access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={onLogout}
            className="gn-card inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>

      {syncResult && (
        <div className="gn-card p-3 text-xs font-medium border-emerald-500/40 bg-emerald-500/10">
          {syncResult}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2" style={{ borderColor: 'var(--border)' }}>
        {(
          [
            ['articles', `Articles (${articles.length})`],
            ['tips', `Citizen Tips (${tips.filter((t) => t.status === 'pending').length} pending)`],
            ['sync', `Sync History (${runs.length})`],
            ['access', `Newsroom Access (${admins.length})`],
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
                      await api.adminUpdateArticle(a.id, { pinned: !a.pinned });
                      await loadAll();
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
                      await api.adminUpdateArticle(a.id, { hidden: !a.hidden });
                      await loadAll();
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
                      await api.adminDeleteArticle(a.id);
                      await loadAll();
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
                        await api.adminPromoteTip(t.id);
                        await loadAll();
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
                        await api.adminUpdateTip(t.id, 'rejected');
                        await loadAll();
                      }}
                      className="gn-card inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await api.adminDeleteTip(t.id);
                      await loadAll();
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

      {tab === 'access' && (
        <div className="space-y-4 max-w-xl">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Anyone can sign in to GlobalNews with Google, but only the email addresses listed below can open the Newsroom admin panel.
          </p>

          <form onSubmit={handleAddAdmin} className="flex gap-2">
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="editor@example.com"
              className="flex-1 rounded-lg border px-3 py-2 text-xs bg-transparent outline-none"
              style={{ borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              className="gn-accent-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" /> Grant Access
            </button>
          </form>

          <div className="space-y-2">
            {admins.map((adm) => (
              <div key={adm.email} className="gn-card p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{adm.email}</span>
                  <span className="ml-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {adm.locked ? 'Primary Admin' : `Added by ${adm.addedBy}`}
                  </span>
                </div>
                {!adm.locked && (
                  <button
                    onClick={async () => {
                      await api.adminRemoveAdmin(adm.email);
                      await loadAll();
                    }}
                    className="p-1.5 text-rose-500 hover:opacity-75 cursor-pointer"
                    title="Revoke Newsroom access"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
