-- Every receipt that has been used. Scores alone can't tell, because a better score replaces the old row.
CREATE TABLE used_runs (
  run TEXT PRIMARY KEY,
  claim TEXT NOT NULL,            -- hash of the receipt, player and name, to recognise the same result sent twice
  used_at INTEGER NOT NULL
) WITHOUT ROWID;
INSERT INTO used_runs (run, claim, used_at) SELECT run, '', created_at FROM scores;
