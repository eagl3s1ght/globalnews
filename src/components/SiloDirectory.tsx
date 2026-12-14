import { ArrowRight, Star } from 'lucide-react';
import type { Silo } from '../../shared/types';

export function SiloDirectory({
  silos,
  favoriteSilos,
  onToggleFavorite,
  onSelectSilo,
}: {
  silos: Silo[];
  favoriteSilos: string[];
  onToggleFavorite: (code: string) => void;
  onSelectSilo: (code: string) => void;
}) {
  const sorted = [...silos].sort((a, b) => {
    const af = favoriteSilos.includes(a.code) ? 1 : 0;
    const bf = favoriteSilos.includes(b.code) ? 1 : 0;
    if (af !== bf) return bf - af;
    return b.priority - a.priority;
  });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Regional Silos</h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Focus on a single country or region, or star your favorite silos to keep them pinned at the top of your feed.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((silo) => {
          const isFav = favoriteSilos.includes(silo.code);
          return (
            <div
              key={silo.code}
              className="gn-card p-5 flex flex-col justify-between gap-4 transition-all hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-3xl leading-none">{silo.flag}</span>
                  <div>
                    <h2 className="font-display text-lg font-bold leading-tight">{silo.name}</h2>
                    <span className="text-xs font-mono uppercase" style={{ color: 'var(--text-muted)' }}>
                      {silo.code} · {silo.articleCount ?? 0} stories
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => onToggleFavorite(silo.code)}
                  className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                  title={isFav ? 'Remove from favorites' : 'Pin silo'}
                >
                  <Star
                    className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`}
                    style={!isFav ? { color: 'var(--text-muted)' } : undefined}
                  />
                </button>
              </div>

              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {silo.description || `Latest coverage from ${silo.name}.`}
              </p>

              <button
                onClick={() => onSelectSilo(silo.code)}
                className="gn-accent-btn inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
              >
                Open {silo.name} Silo <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
