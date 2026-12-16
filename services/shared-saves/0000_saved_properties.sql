CREATE TABLE saved_properties (
  listing_id TEXT PRIMARY KEY NOT NULL,
  property_type TEXT NOT NULL,
  listing_json TEXT NOT NULL,
  saved_at TEXT NOT NULL
);
