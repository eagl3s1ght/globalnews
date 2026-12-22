-- Migration 0002: Add source_domain and tags_json to articles for Source Breakdown & improved classification

ALTER TABLE articles ADD COLUMN source_domain TEXT NOT NULL DEFAULT '';
ALTER TABLE articles ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_articles_source_domain ON articles(source_domain);
CREATE INDEX IF NOT EXISTS idx_articles_source_domain_published ON articles(source_domain, published_at DESC);
