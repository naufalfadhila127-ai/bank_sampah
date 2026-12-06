CREATE TABLE IF NOT EXISTS article_engagements (
  article_id INT UNSIGNED NOT NULL,
  visitor_hash BINARY(32) NOT NULL,
  action ENUM('like','save') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (article_id, visitor_hash, action),
  KEY idx_article_engagement_action (article_id, action),
  CONSTRAINT fk_article_engagement_article FOREIGN KEY (article_id)
    REFERENCES education_articles (article_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
