// ─────────────────────────────────────────────
//  In-memory Queue Manager
//  Handles queue state, match formation,
//  and snake-draft team balancing
// ─────────────────────────────────────────────

class QueueManager {
  constructor() {
    /** @type {Array<{userId: string, username: string, mmr: number, rp: number}>} */
    this.queue = [];

    /** @type {Map<number, object>} matchId → match data */
    this.activeMatches = new Map();

    this._counter = 0;
  }

  // ── Queue Operations ──────────────────────────────────────────────────────

  join(player) {
    if (this.isInQueue(player.userId))
      return { success: false, reason: 'already_in_queue' };
    if (this.isInMatch(player.userId))
      return { success: false, reason: 'in_match' };

    this.queue.push({ ...player, joinedAt: Date.now() });
    return { success: true, position: this.queue.length };
  }

  leave(userId) {
    const idx = this.queue.findIndex((p) => p.userId === userId);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }

  isInQueue(userId) {
    return this.queue.some((p) => p.userId === userId);
  }

  isInMatch(userId) {
    for (const match of this.activeMatches.values()) {
      const all = [...match.team1, ...match.team2];
      if (all.some((p) => p.userId === userId)) return true;
    }
    return false;
  }

  getStatus() {
    return { players: [...this.queue], count: this.queue.length };
  }

  // ── Match Formation ───────────────────────────────────────────────────────

  /**
   * Tries to form a match if 8+ players are in queue.
   * Uses snake draft for balanced teams:
   *   Sort by MMR desc → slots 1,4,5,8 = Team Alpha
   *                     → slots 2,3,6,7 = Team Bravo
   */
  tryFormMatch() {
    if (this.queue.length < 8) return null;

    const players = this.queue.splice(0, 8);
    players.sort((a, b) => b.mmr - a.mmr);

    const team1 = [players[0], players[3], players[4], players[7]];
    const team2 = [players[1], players[2], players[5], players[6]];

    const avgMMR = (team) =>
      Math.round(team.reduce((s, p) => s + p.mmr, 0) / team.length);

    this._counter++;
    const matchId = this._counter;

    const match = {
      id: matchId,
      team1,
      team2,
      avgMMR1: avgMMR(team1),
      avgMMR2: avgMMR(team2),
      textChannelId: null,
      voice1Id: null,
      voice2Id: null,
      categoryId: null,
      createdAt: Date.now(),
    };

    this.activeMatches.set(matchId, match);
    return match;
  }

  // ── Match Lookups ─────────────────────────────────────────────────────────

  getMatchByPlayer(userId) {
    for (const [matchId, match] of this.activeMatches.entries()) {
      const all = [...match.team1, ...match.team2];
      if (all.some((p) => p.userId === userId)) return { matchId, match };
    }
    return null;
  }

  getMatch(matchId) {
    return this.activeMatches.get(Number(matchId));
  }

  completeMatch(matchId) {
    this.activeMatches.delete(Number(matchId));
  }

  getTeamNumber(matchId, userId) {
    const match = this.getMatch(matchId);
    if (!match) return null;
    if (match.team1.some((p) => p.userId === userId)) return 1;
    if (match.team2.some((p) => p.userId === userId)) return 2;
    return null;
  }
}

// Singleton — shared across all commands
module.exports = new QueueManager();
