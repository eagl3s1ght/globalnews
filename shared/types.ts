export type Emotion = 'joy' | 'fear' | 'hate';
export type TimeFocus = 'now' | 'future' | 'past';
export type SourceType = 'mainstream' | 'citizen';
export type ThemeType = 'millennial' | 'zoomer' | 'boomer';
export type CategoryId = 'general' | 'tech' | 'science' | 'finance' | 'environment';

export interface Silo {
  code: string;
  name: string;
  flag: string;
  description: string;
  priority: number;
  hidden: boolean;
  articleCount?: number;
}

export interface Reaction {
  emoji: string;
  count: number;
}

export interface ArticleComment {
  id: string;
  articleId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  emotion: Emotion;
  category: CategoryId;
  source: string;
  sourceDomain: string;
  tags: string[];
  url: string;
  imageUrl?: string | null;
  publishedAt: string;
  timeFocus: TimeFocus;
  sourceType: SourceType;
  silo: string;
  pinned: boolean;
  hidden: boolean;
  reads: number;
  hotness: number;
  reactions: Reaction[];
  commentsCount: number;
  aiEnriched: boolean;
}

export interface SourcePeriodStat {
  count: number;
  totalAllSources: number;
  percentage: number;
}

export interface SourceSummary {
  domain: string;
  displayName: string;
  totalArticles: number;
  percentageOfAll: number;
  day: SourcePeriodStat;
  month: SourcePeriodStat;
  year: SourcePeriodStat;
  emotions: Record<Emotion, number>;
  emotionPercentages: Record<Emotion, number>;
  dominantEmotion: Emotion;
  editorialVerdict: string;
  latestPublishedAt: string | null;
}

export interface SourceBreakdown extends SourceSummary {
  globalEmotionBaseline: Record<Emotion, number>;
  byTimeFocus: { timeFocus: TimeFocus; count: number; percentage: number }[];
  byCategory: { category: CategoryId; count: number; percentage: number }[];
  bySilo: { code: string; name: string; flag: string; count: number; percentage: number }[];
  topTags: { tag: string; count: number; percentage: number }[];
  dailyTrend: { date: string; total: number; joy: number; fear: number; hate: number }[];
  recentArticles: NewsArticle[];
}

export interface Tip {
  id: string;
  url: string;
  title: string;
  category: CategoryId;
  emotion: Emotion;
  timeFocus: TimeFocus;
  silo: string;
  note: string;
  authorName: string;
  status: 'pending' | 'approved' | 'rejected';
  promotedArticleId?: string | null;
  createdAt: string;
}

export interface CustomFeed {
  id: string;
  name: string;
  description: string;
  emotions: Emotion[];
  silos: string[];
  categories: CategoryId[];
  timeFoci: TimeFocus[];
  sourceType: 'both' | SourceType;
  keywords: string[];
  isPublic: boolean;
  viewsCount: number;
  createdAt: string;
}

export interface PulseStats {
  totalArticles: number;
  totalReads: number;
  totalTips: number;
  lastSyncAt: string | null;
  byEmotion: { emotion: Emotion; count: number }[];
  bySilo: { code: string; name: string; flag: string; count: number }[];
  byCategory: { category: CategoryId; count: number }[];
  byTimeFocus: { timeFocus: TimeFocus; count: number }[];
  trending: NewsArticle[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  isAdmin: boolean;
}

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'general', label: 'World' },
  { id: 'tech', label: 'Tech' },
  { id: 'science', label: 'Science' },
  { id: 'finance', label: 'Economy' },
  { id: 'environment', label: 'Climate' },
];

export const EMOTION_META: Record<
  Emotion,
  { label: string; tagline: string; emoji: string }
> = {
  joy: { label: 'Joy', tagline: 'Breakthroughs, progress & relief', emoji: '✨' },
  fear: { label: 'Fear', tagline: 'Risks, alerts & uncertainty', emoji: '⚡' },
  hate: { label: 'Conflict', tagline: 'Disputes, friction & outrage', emoji: '🔥' },
};

export const REACTION_EMOJIS = ['🔥', '💡', '😮', '❤️', '🤔'] as const;
