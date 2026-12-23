CREATE TABLE sync_control (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  lease_until INTEGER NOT NULL,
  run_id INTEGER
);
