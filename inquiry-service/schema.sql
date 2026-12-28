CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  first_name TEXT NOT NULL, last_name TEXT NOT NULL, email TEXT NOT NULL,
  country TEXT NOT NULL, phone TEXT NOT NULL, company TEXT NOT NULL,
  message TEXT NOT NULL, page TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','closed','spam')),
  notification TEXT NOT NULL DEFAULT 'pending'
    CHECK(notification IN ('pending','sending','accepted','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL DEFAULT (unixepoch()),
  last_error TEXT,
  accepted_at TEXT
);
CREATE INDEX IF NOT EXISTS pending_mail ON inquiries(notification,due);
CREATE VIEW IF NOT EXISTS inbox AS
 SELECT reference, received_at, status, notification, attempts, last_error,
        first_name, last_name, email, country, phone, company, message, page, accepted_at
 FROM inquiries ORDER BY id DESC;
