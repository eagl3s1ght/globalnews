import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, ExternalLink, Send } from 'lucide-react';
import type { CategoryId, Emotion, Silo, TimeFocus, Tip } from '../../shared/types';
import { CATEGORIES, EMOTION_META } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';

export function TipStudioView({ silos }: { silos: Silo[] }) {
  const [tips, setTips] = useState<Tip[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [silo, setSilo] = useState('global');
  const [category, setCategory] = useState<CategoryId>('general');
  const [emotion, setEmotion] = useState<Emotion>('fear');
  const [timeFocus, setTimeFocus] = useState<TimeFocus>('now');
  const [note, setNote] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getTips().then((r) => setTips(r.tips)).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await api.submitTip({
        title,
        url,
        silo,
        category,
        emotion,
        timeFocus,
        note,
        authorName: authorName || 'Citizen Reporter',
      });
      setTips((prev) => [res.tip, ...prev]);
      setTitle('');
      setUrl('');
      setNote('');
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit tip');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="grid gap-6 lg:grid-cols-5">
      <div className="lg:col-span-3 space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Citizen Tip Studio</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Spot a story the major wires missed? Submit a verified source link for editorial review and promotion to the Citizen feed.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="gn-card p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Headline *</label>
            <input
              type="text"
              required
              minLength={6}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Clear, factual headline"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Primary Source URL *</label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Target Silo</label>
              <select
                value={silo}
                onChange={(e) => setSilo(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                {silos.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.flag} {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Emotional Tone</label>
              <div className="flex gap-1.5">
                {(['joy', 'fear', 'hate'] as Emotion[]).map((em) => (
                  <button
                    type="button"
                    key={em}
                    onClick={() => setEmotion(em)}
                    className="flex-1 rounded-lg border py-1.5 text-xs font-semibold cursor-pointer"
                    style={
                      emotion === em
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    {EMOTION_META[em].emoji} {EMOTION_META[em].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Time Horizon</label>
              <div className="flex gap-1.5">
                {(['now', 'future', 'past'] as TimeFocus[]).map((tf) => (
                  <button
                    type="button"
                    key={tf}
                    onClick={() => setTimeFocus(tf)}
                    className="flex-1 rounded-lg border py-1.5 text-xs font-semibold uppercase cursor-pointer"
                    style={
                      timeFocus === tf
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    {tf === 'future' ? 'Next' : tf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Summary / Context</label>
            <textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why does this story matter?"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Your Name / Handle (optional)</label>
            <input
              type="text"
              maxLength={40}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Citizen Reporter"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          {error && <p className="text-xs text-rose-500">{error}</p>}
          {success && (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
              <CheckCircle2 className="h-4 w-4" /> Tip submitted for newsroom review!
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="gn-accent-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" /> {submitting ? 'Submitting...' : 'Submit Citizen Tip'}
          </button>
        </form>
      </div>

      {/* Recent Community Tips */}
      <div className="lg:col-span-2 space-y-4">
        <h2 className="font-display text-lg font-bold">Recent Submissions</h2>
        {tips.length === 0 ? (
          <div className="gn-card p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
            No tips submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {tips.map((t) => (
              <div key={t.id} className="gn-card p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <EmotionBadge emotion={t.emotion} size="xs" />
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      t.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-600'
                        : t.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-600'
                          : 'bg-amber-500/15 text-amber-600'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <a
                  href={t.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block font-display text-sm font-bold hover:underline"
                >
                  {t.title} <ExternalLink className="inline h-3 w-3 ml-0.5" />
                </a>
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>by {t.authorName}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {formatRelativeTime(t.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
