-- Migration 1 : schéma de la section 7 du cahier des charges (v1.3).
CREATE TABLE position (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  comment TEXT);
CREATE TABLE category (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL);
CREATE TABLE importance (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL, color TEXT NOT NULL,
  hidden_by_default INTEGER NOT NULL DEFAULT 0);
CREATE TABLE statistic (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  category_id INTEGER NOT NULL REFERENCES category(id),
  kind TEXT NOT NULL CHECK (kind IN ('volume','percent')),
  direction TEXT NOT NULL DEFAULT 'higher'
    CHECK (direction IN ('higher','lower','neutral')),
  archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE position_statistic (
  position_id INTEGER NOT NULL REFERENCES position(id) ON DELETE CASCADE,
  statistic_id INTEGER NOT NULL REFERENCES statistic(id) ON DELETE CASCADE,
  importance_id INTEGER NOT NULL REFERENCES importance(id),
  radar_default INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (position_id, statistic_id));
CREATE TABLE player (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL,
  position_id INTEGER NOT NULL REFERENCES position(id),
  club TEXT, birth_date TEXT, foot TEXT CHECK (foot IN ('right','left','both')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE observation (
  id INTEGER PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
  season TEXT NOT NULL CHECK (season GLOB '[0-9][0-9][0-9][0-9]'
    OR season GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
  competition TEXT NOT NULL DEFAULT '', competition_key TEXT NOT NULL DEFAULT '',
  minutes INTEGER CHECK (minutes >= 0), updated_at TEXT NOT NULL,
  UNIQUE (player_id, season, competition_key));
CREATE TABLE source (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  built_in INTEGER NOT NULL DEFAULT 0);
CREATE TABLE stat_value (
  observation_id INTEGER NOT NULL REFERENCES observation(id) ON DELETE CASCADE,
  statistic_id INTEGER NOT NULL REFERENCES statistic(id),
  value REAL NOT NULL CHECK (value >= 0),
  basis TEXT NOT NULL CHECK (basis IN ('per90','total','percent')),
  source_id INTEGER NOT NULL REFERENCES source(id),
  CHECK (basis <> 'percent' OR value <= 100),
  PRIMARY KEY (observation_id, statistic_id));
CREATE TABLE player_alias (
  source_id INTEGER NOT NULL REFERENCES source(id) ON DELETE CASCADE,
  name_key TEXT NOT NULL, club_key TEXT NOT NULL DEFAULT '',
  player_id INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, name_key, club_key));
CREATE TABLE import_profile (
  id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES source(id),
  name TEXT NOT NULL, UNIQUE (source_id, name));
CREATE TABLE import_profile_column (
  profile_id INTEGER NOT NULL REFERENCES import_profile(id) ON DELETE CASCADE,
  header TEXT NOT NULL,
  target TEXT NOT NULL CHECK (target IN ('player_name','club','birth_date',
    'season','competition','minutes','statistic')),
  statistic_id INTEGER REFERENCES statistic(id) ON DELETE CASCADE,
  basis TEXT CHECK (basis IN ('per90','total','percent')),
  CHECK ((target = 'statistic') = (statistic_id IS NOT NULL)),
  CHECK ((target = 'statistic') = (basis IS NOT NULL)),
  PRIMARY KEY (profile_id, header), UNIQUE (profile_id, statistic_id));
