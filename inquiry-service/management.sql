CREATE TABLE IF NOT EXISTS owner_session (
  digest TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS owner_config (
  id INTEGER PRIMARY KEY CHECK(id=1),
  key_digest TEXT,
  pending_digest TEXT,
  mail_digest TEXT,
  last_sync INTEGER
);
INSERT OR IGNORE INTO owner_config(id) VALUES(1);
CREATE TABLE IF NOT EXISTS mail_claim (
  reference TEXT PRIMARY KEY REFERENCES inquiries(reference),
  batch TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS claim_batch ON mail_claim(batch);
