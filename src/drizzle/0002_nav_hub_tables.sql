DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  room_name TEXT NOT NULL DEFAULT '我的小房间',
  city TEXT NOT NULL DEFAULT '',
  weather_text TEXT NOT NULL DEFAULT '晴',
  temp TEXT NOT NULL DEFAULT '',
  motto TEXT NOT NULL DEFAULT '',
  onboarded INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE nav_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  component TEXT NOT NULL DEFAULT 'desk',
  category TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#c75b39',
  pinned INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
