const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const db = new Database(path.join(dbDir, 'bot.db'));

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    discord_id   TEXT    PRIMARY KEY,
    username     TEXT    NOT NULL,
    mmr          INTEGER DEFAULT 1000,
    rp           INTEGER DEFAULT 0,
    wins         INTEGER DEFAULT 0,
    losses       INTEGER DEFAULT 0,
    win_streak   INTEGER DEFAULT 0,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS matches (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    team1_ids      TEXT    NOT NULL,
    team2_ids      TEXT    NOT NULL,
    avg_mmr_team1  INTEGER NOT NULL,
    avg_mmr_team2  INTEGER NOT NULL,
    winner_team    INTEGER,
    text_channel   TEXT,
    voice1_channel TEXT,
    voice2_channel TEXT,
    category_id    TEXT,
    status         TEXT    DEFAULT 'active',
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at   DATETIME
  );
`);

const playerOps = {
  get: db.prepare('SELECT * FROM players WHERE discord_id = ?'),
  getMany: (ids) => {
    const placeholders = ids.map(() => '?').join(',');
    return db.prepare(`SELECT * FROM players WHERE discord_id IN (${placeholders})`).all(...ids);
  },
  insert: db.prepare('INSERT INTO players (discord_id, username) VALUES (?, ?)'),
  updateAfterMatch: db.prepare(`
    UPDATE players
    SET mmr = ?, rp = MAX(0, ?), wins = wins + ?, losses = losses + ?,
        win_streak = ?, username = ?
    WHERE discord_id = ?
  `),
  leaderboard: db.prepare(`
    SELECT * FROM players ORDER BY rp DESC, mmr DESC LIMIT 10
  `),
};

const matchOps = {
  insert: db.prepare(`
    INSERT INTO matches (team1_ids, team2_ids, avg_mmr_team1, avg_mmr_team2,
                         text_channel, voice1_channel, voice2_channel, category_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),
  get: db.prepare('SELECT * FROM matches WHERE id = ?'),
  complete: db.prepare(`
    UPDATE matches SET winner_team = ?, status = 'completed', completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  cancel: db.prepare(`
    UPDATE matches SET status = 'cancelled', completed_at = CURRENT_TIMESTAMP WHERE id = ?
  `),
};

module.exports = { db, playerOps, matchOps };
