-- One row per player, name and cup: their best result.
CREATE TABLE scores (
  cup TEXT NOT NULL,
  version TEXT NOT NULL,          -- fingerprint of the cup's tracks
  player TEXT NOT NULL,           -- hash of a random id held in the player's browser
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,         -- lower-case name, so Dot and DOT share a row
  driver TEXT NOT NULL,
  score INTEGER NOT NULL,
  points INTEGER NOT NULL,
  time_cs INTEGER NOT NULL,       -- total race time in hundredths of a second
  medal INTEGER NOT NULL,         -- 0 none, 1 bronze, 2 silver, 3 gold
  run TEXT NOT NULL UNIQUE,       -- each finished Grand Prix counts once
  created_at INTEGER NOT NULL,
  PRIMARY KEY (cup, version, player, name_key)
) WITHOUT ROWID;
CREATE INDEX scores_ranked ON scores (cup, version, score DESC, time_cs, created_at);
CREATE INDEX scores_player ON scores (player);
