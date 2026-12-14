import type { Emotion } from '../../shared/types';
import { EMOTION_META } from '../../shared/types';

const STYLES: Record<Emotion, string> = {
  joy: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  fear: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  hate: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export function EmotionBadge({
  emotion,
  size = 'sm',
}: {
  emotion: Emotion;
  size?: 'xs' | 'sm';
}) {
  const meta = EMOTION_META[emotion];
  return (
    <span
      className={`inline-flex items-center gap-1 border font-semibold uppercase tracking-wider rounded-full ${STYLES[emotion]} ${
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      <span>{meta.emoji}</span>
      <span>{meta.label}</span>
    </span>
  );
}
