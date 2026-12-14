import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NewsArticle, PulseStats, Silo } from '../../shared/types';
import { EMOTION_META } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { NewsCard } from './NewsCard';

const EMOTION_COLORS: Record<string, string> = {
  joy: '#10b981',
  fear: '#f59e0b',
  hate: '#f43f5e',
};

export function PulseStatsView({
  silos,
  onSelectArticle,
}: {
  silos: Silo[];
  onSelectArticle: (article: NewsArticle) => void;
}) {
  const [stats, setStats] = useState<PulseStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getStats()
      .then(setStats)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !stats) {
    return (
      <div className="gn-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Loading global pulse analytics...
      </div>
    );
  }

  const emotionData = stats.byEmotion.map((e) => ({
    name: EMOTION_META[e.emotion]?.label || e.emotion,
    key: e.emotion,
    value: e.count,
  }));

  const siloData = stats.bySilo.map((s) => ({
    name: `${s.flag} ${s.code.toUpperCase()}`,
    count: s.count,
  }));

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Global Pulse</h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Live breakdown of emotional tone, regional coverage, and trending stories across GlobalNews.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="gn-card p-5">
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Live Stories
          </div>
          <div className="font-display text-3xl font-bold mt-1">{stats.totalArticles}</div>
        </div>
        <div className="gn-card p-5">
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Total Reads
          </div>
          <div className="font-display text-3xl font-bold mt-1">{stats.totalReads}</div>
        </div>
        <div className="gn-card p-5">
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Citizen Tips
          </div>
          <div className="font-display text-3xl font-bold mt-1">{stats.totalTips}</div>
        </div>
        <div className="gn-card p-5">
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Last Wire Sync
          </div>
          <div className="font-display text-xl font-bold mt-2">
            {stats.lastSyncAt ? formatRelativeTime(stats.lastSyncAt) : 'Pending'}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="gn-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">Emotional Resonance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={emotionData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={3}
                >
                  {emotionData.map((entry) => (
                    <Cell key={entry.key} fill={EMOTION_COLORS[entry.key] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs">
            {emotionData.map((e) => (
              <span key={e.key} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: EMOTION_COLORS[e.key] }}
                />
                {e.name}: <strong>{e.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="gn-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">Stories by Silo</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={siloData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Trending */}
      {stats.trending.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold">Trending Now</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stats.trending.map((article) => (
              <NewsCard
                key={article.id}
                article={article}
                silo={silos.find((s) => s.code === article.silo)}
                onSelect={onSelectArticle}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
