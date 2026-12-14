-- GlobalNews v3.0 D1 Schema

CREATE TABLE IF NOT EXISTS silos (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  flag TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 10,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  emotion TEXT NOT NULL CHECK (emotion IN ('joy', 'fear', 'hate')),
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'tech', 'science', 'finance', 'environment')),
  source TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  image_url TEXT,
  published_at TEXT NOT NULL,
  time_focus TEXT NOT NULL DEFAULT 'now' CHECK (time_focus IN ('now', 'future', 'past')),
  source_type TEXT NOT NULL DEFAULT 'mainstream' CHECK (source_type IN ('mainstream', 'citizen')),
  silo TEXT NOT NULL DEFAULT 'global',
  pinned INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  reads INTEGER NOT NULL DEFAULT 0,
  hotness REAL NOT NULL DEFAULT 50,
  ai_enriched INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (silo) REFERENCES silos(code) ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_articles_silo_published ON articles(silo, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_emotion ON articles(emotion);
CREATE INDEX IF NOT EXISTS idx_articles_time_focus ON articles(time_focus);
CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at DESC);

CREATE TABLE IF NOT EXISTS reactions (
  article_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, emoji),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'Anonymous',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comments_article ON comments(article_id, created_at DESC);

CREATE TABLE IF NOT EXISTS tips (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  emotion TEXT NOT NULL DEFAULT 'fear',
  time_focus TEXT NOT NULL DEFAULT 'now',
  silo TEXT NOT NULL DEFAULT 'global',
  note TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'Citizen Reporter',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  promoted_article_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS custom_feeds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  emotions_json TEXT NOT NULL DEFAULT '[]',
  silos_json TEXT NOT NULL DEFAULT '[]',
  categories_json TEXT NOT NULL DEFAULT '[]',
  time_foci_json TEXT NOT NULL DEFAULT '[]',
  source_type TEXT NOT NULL DEFAULT 'both',
  keywords_json TEXT NOT NULL DEFAULT '[]',
  is_public INTEGER NOT NULL DEFAULT 1,
  views_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sync_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  fetched_count INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  ai_enriched_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT
);

-- Seed default country/region silos
INSERT OR IGNORE INTO silos (code, name, flag, description, priority, hidden) VALUES
  ('global', 'Global', '🌐', 'Worldwide headlines and cross-border developments', 100, 0),
  ('us', 'United States', '🇺🇸', 'US politics, tech, markets, and society', 90, 0),
  ('se', 'Sweden', '🇸🇪', 'Swedish & Nordic news, policy, and innovation', 88, 0),
  ('uk', 'United Kingdom', '🇬🇧', 'UK politics, culture, and European affairs', 85, 0),
  ('de', 'Germany', '🇩🇪', 'Germany and Central European industry & policy', 82, 0),
  ('fr', 'France', '🇫🇷', 'France, EU diplomacy, and Francophone world', 80, 0),
  ('jp', 'Japan', '🇯🇵', 'Japan technology, economy, and Asia-Pacific', 78, 0),
  ('br', 'Brazil', '🇧🇷', 'Brazil and Latin American developments', 75, 0),
  ('in', 'India', '🇮🇳', 'India growth, science, and South Asia', 72, 0);
