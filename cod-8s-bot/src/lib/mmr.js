// ─────────────────────────────────────────────
//  MMR / Rank System  (Valorant-inspired)
// ─────────────────────────────────────────────
//  Ranks:  Rookie → Bronze → Silver → Gold →
//          Platinum → Diamond → Elite →
//          Iridescent → Top 250
//  Each rank has 3 tiers (I/II/III) × 100 RP
//  Total RP scale: 0 – 2500+
// ─────────────────────────────────────────────

const RANKS = [
  { name: 'Rookie',     tier: 'I',   minRP: 0,    emoji: '⬛', color: 0x555555 },
  { name: 'Rookie',     tier: 'II',  minRP: 100,  emoji: '⬛', color: 0x555555 },
  { name: 'Rookie',     tier: 'III', minRP: 200,  emoji: '⬛', color: 0x555555 },
  { name: 'Bronze',     tier: 'I',   minRP: 300,  emoji: '🟫', color: 0x8B4513 },
  { name: 'Bronze',     tier: 'II',  minRP: 400,  emoji: '🟫', color: 0x8B4513 },
  { name: 'Bronze',     tier: 'III', minRP: 500,  emoji: '🟫', color: 0x8B4513 },
  { name: 'Silver',     tier: 'I',   minRP: 600,  emoji: '⬜', color: 0xAAAAAA },
  { name: 'Silver',     tier: 'II',  minRP: 700,  emoji: '⬜', color: 0xAAAAAA },
  { name: 'Silver',     tier: 'III', minRP: 800,  emoji: '⬜', color: 0xAAAAAA },
  { name: 'Gold',       tier: 'I',   minRP: 900,  emoji: '🟨', color: 0xFFD700 },
  { name: 'Gold',       tier: 'II',  minRP: 1000, emoji: '🟨', color: 0xFFD700 },
  { name: 'Gold',       tier: 'III', minRP: 1100, emoji: '🟨', color: 0xFFD700 },
  { name: 'Platinum',   tier: 'I',   minRP: 1200, emoji: '🟦', color: 0x00CED1 },
  { name: 'Platinum',   tier: 'II',  minRP: 1300, emoji: '🟦', color: 0x00CED1 },
  { name: 'Platinum',   tier: 'III', minRP: 1400, emoji: '🟦', color: 0x00CED1 },
  { name: 'Diamond',    tier: 'I',   minRP: 1500, emoji: '💠', color: 0x4169E1 },
  { name: 'Diamond',    tier: 'II',  minRP: 1600, emoji: '💠', color: 0x4169E1 },
  { name: 'Diamond',    tier: 'III', minRP: 1700, emoji: '💠', color: 0x4169E1 },
  { name: 'Elite',      tier: 'I',   minRP: 1800, emoji: '🔷', color: 0x9400D3 },
  { name: 'Elite',      tier: 'II',  minRP: 1900, emoji: '🔷', color: 0x9400D3 },
  { name: 'Elite',      tier: 'III', minRP: 2000, emoji: '🔷', color: 0x9400D3 },
  { name: 'Iridescent', tier: 'I',   minRP: 2100, emoji: '🟣', color: 0xFF1493 },
  { name: 'Iridescent', tier: 'II',  minRP: 2200, emoji: '🟣', color: 0xFF1493 },
  { name: 'Iridescent', tier: 'III', minRP: 2300, emoji: '🟣', color: 0xFF1493 },
  { name: 'Top 250',    tier: '',    minRP: 2400, emoji: '👑', color: 0xFFFF00 },
];

/** Returns the rank object for a given RP value */
function getRank(rp) {
  const clamped = Math.max(0, rp);
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (clamped >= RANKS[i].minRP) return { ...RANKS[i], index: i };
  }
  return { ...RANKS[0], index: 0 };
}

/** Returns a full display object including RR progress */
function getRankDisplay(rp) {
  const rank = getRank(rp);
  const nextRank = RANKS[rank.index + 1];
  const maxRR = nextRank ? nextRank.minRP - rank.minRP : 100;
  const currentRR = rp - rank.minRP;
  const tierDisplay = rank.tier ? ` ${rank.tier}` : '';
  return {
    fullName: `${rank.name}${tierDisplay}`,
    emoji: rank.emoji,
    color: rank.color,
    currentRR,
    maxRR,
    rp,
    isTop250: rank.name === 'Top 250',
  };
}

/**
 * Calculates RP change after a match (Valorant-style)
 * Considers MMR differential so upsets reward more / losses hurt less
 */
function calculateRPChange(won, playerMMR, enemyAvgMMR) {
  const diff = enemyAvgMMR - playerMMR;
  const factor = Math.max(-0.4, Math.min(0.4, diff / 400));

  if (won) {
    const base = 20;
    const bonus = Math.round(factor * 12);
    return Math.max(10, Math.min(30, base + bonus));
  } else {
    const base = -18;
    const adjustment = Math.round(factor * 10);
    return Math.max(-28, Math.min(-8, base + adjustment));
  }
}

/**
 * ELO-style hidden MMR update (K=32)
 * Used for accurate matchmaking behind the scenes
 */
function calculateNewMMR(currentMMR, won, enemyAvgMMR) {
  const K = 32;
  const expected = 1 / (1 + Math.pow(10, (enemyAvgMMR - currentMMR) / 400));
  const actual = won ? 1 : 0;
  return Math.round(currentMMR + K * (actual - expected));
}

/** Progress bar for rank card */
function buildProgressBar(current, max, length = 10) {
  const filled = Math.round((current / max) * length);
  return '█'.repeat(filled) + '░'.repeat(length - filled);
}

module.exports = {
  RANKS,
  getRank,
  getRankDisplay,
  calculateRPChange,
  calculateNewMMR,
  buildProgressBar,
};
