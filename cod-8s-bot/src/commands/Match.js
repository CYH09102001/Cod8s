const { Command } = require('@sapphire/framework');
const { EmbedBuilder } = require('discord.js');
const { playerOps, matchOps } = require('../lib/database');
const { getRankDisplay, calculateRPChange, calculateNewMMR } = require('../lib/mmr');
const QueueManager = require('../lib/QueueManager');

class MatchCommand extends Command {
  constructor(context, options) {
    super(context, {
      ...options,
      name: 'match',
      description: 'Match management commands',
    });
  }

  registerApplicationCommands(registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName('match')
        .setDescription('Match management commands')
        .addSubcommand((sub) =>
          sub
            .setName('report')
            .setDescription('Report the result of your match')
            .addIntegerOption((opt) =>
              opt.setName('match_id').setDescription('The match ID').setRequired(true)
            )
            .addStringOption((opt) =>
              opt
                .setName('winner')
                .setDescription('Which team won?')
                .setRequired(true)
                .addChoices(
                  { name: '🔴 Team Alpha', value: 'team1' },
                  { name: '🔵 Team Bravo', value: 'team2' }
                )
            )
        )
        .addSubcommand((sub) =>
          sub
            .setName('status')
            .setDescription('View an active match')
            .addIntegerOption((opt) =>
              opt.setName('match_id').setDescription('The match ID').setRequired(true)
            )
        )
        .addSubcommand((sub) =>
          sub
            .setName('cancel')
            .setDescription('[Admin] Cancel an active match')
            .addIntegerOption((opt) =>
              opt.setName('match_id').setDescription('The match ID').setRequired(true)
            )
        )
    );
  }

  async chatInputRun(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'report') return this._report(interaction);
    if (sub === 'status') return this._status(interaction);
    if (sub === 'cancel') return this._cancel(interaction);
  }

  // ── /match report ──────────────────────────────────────────────────────────
  async _report(interaction) {
    await interaction.deferReply();

    const matchId = interaction.options.getInteger('match_id');
    const winnerSide = interaction.options.getString('winner'); // 'team1' or 'team2'

    const match = QueueManager.getMatch(matchId);
    if (!match) {
      return interaction.editReply('❌ Match not found or already completed.');
    }

    // Verify the reporter is in the match or is an admin
    const isAdmin = interaction.member.permissions.has('Administrator');
    const teamNum = QueueManager.getTeamNumber(matchId, interaction.user.id);
    if (!isAdmin && !teamNum) {
      return interaction.editReply('❌ You are not a participant in this match.');
    }

    const winnerTeam = winnerSide === 'team1' ? 1 : 2;
    const winners = winnerTeam === 1 ? match.team1 : match.team2;
    const losers = winnerTeam === 1 ? match.team2 : match.team1;
    const winnerAvgMMR = winnerTeam === 1 ? match.avgMMR1 : match.avgMMR2;
    const loserAvgMMR = winnerTeam === 1 ? match.avgMMR2 : match.avgMMR1;

    const results = [];

    // Process winners
    for (const p of winners) {
      const dbPlayer = playerOps.get.get(p.userId);
      if (!dbPlayer) continue;

      const rpGain = calculateRPChange(true, dbPlayer.mmr, loserAvgMMR);
      const newMMR = calculateNewMMR(dbPlayer.mmr, true, loserAvgMMR);
      const newRP = dbPlayer.rp + rpGain;
      const newStreak = dbPlayer.win_streak + 1;

      const beforeRank = getRankDisplay(dbPlayer.rp);
      const afterRank = getRankDisplay(newRP);
      const promoted = afterRank.fullName !== beforeRank.fullName;

      playerOps.updateAfterMatch.run(
        newMMR, newRP, 1, 0, newStreak, interaction.client.users.cache.get(p.userId)?.username ?? dbPlayer.username, p.userId
      );

      results.push({ userId: p.userId, won: true, rpChange: rpGain, newRP, beforeRank, afterRank, promoted });
    }

    // Process losers
    for (const p of losers) {
      const dbPlayer = playerOps.get.get(p.userId);
      if (!dbPlayer) continue;

      const rpLoss = calculateRPChange(false, dbPlayer.mmr, winnerAvgMMR);
      const newMMR = calculateNewMMR(dbPlayer.mmr, false, winnerAvgMMR);
      const newRP = Math.max(0, dbPlayer.rp + rpLoss);
      const newStreak = 0;

      const beforeRank = getRankDisplay(dbPlayer.rp);
      const afterRank = getRankDisplay(newRP);
      const demoted = afterRank.fullName !== beforeRank.fullName;

      playerOps.updateAfterMatch.run(
        newMMR, newRP, 0, 1, newStreak, interaction.client.users.cache.get(p.userId)?.username ?? dbPlayer.username, p.userId
      );

      results.push({ userId: p.userId, won: false, rpChange: rpLoss, newRP, beforeRank, afterRank, demoted });
    }

    // Save to DB and clean up
    matchOps.complete.run(winnerTeam, matchId);
    QueueManager.completeMatch(matchId);

    // Build results embed
    const winLines = results
      .filter((r) => r.won)
      .map((r) => {
        const promo = r.promoted ? ' 🆙 **RANK UP!**' : '';
        return `<@${r.userId}> +${r.rpChange} RP → **${r.afterRank.fullName}**${promo}`;
      });

    const lossLines = results
      .filter((r) => !r.won)
      .map((r) => {
        const demo = r.demoted ? ' ⬇️ **RANK DOWN**' : '';
        return `<@${r.userId}> ${r.rpChange} RP → **${r.afterRank.fullName}**${demo}`;
      });

    const embed = new EmbedBuilder()
      .setColor(winnerTeam === 1 ? 0xff4444 : 0x4444ff)
      .setTitle(`🏆 Match #${matchId} — Results`)
      .setDescription(
        `**${winnerTeam === 1 ? '🔴 Team Alpha' : '🔵 Team Bravo'} wins!**\n\nReported by <@${interaction.user.id}>`
      )
      .addFields(
        { name: '🏆 Winners', value: winLines.join('\n') || 'N/A', inline: false },
        { name: '💀 Losers', value: lossLines.join('\n') || 'N/A', inline: false }
      )
      .setFooter({ text: 'Use /rank to see your updated stats' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // Clean up Discord channels after 30s
    setTimeout(async () => {
      try {
        const guild = interaction.guild;
        const channelIds = [match.textChannelId, match.voice1Id, match.voice2Id];
        for (const id of channelIds) {
          if (!id) continue;
          const ch = guild.channels.cache.get(id);
          if (ch) await ch.delete().catch(() => {});
        }
        if (match.categoryId) {
          const cat = guild.channels.cache.get(match.categoryId);
          if (cat) await cat.delete().catch(() => {});
        }
      } catch (err) {
        console.error('Channel cleanup error:', err);
      }
    }, 30_000);
  }

  // ── /match status ──────────────────────────────────────────────────────────
  async _status(interaction) {
    const matchId = interaction.options.getInteger('match_id');
    const match = QueueManager.getMatch(matchId);

    if (!match) {
      // Try DB for completed matches
      const dbMatch = matchOps.get.get(matchId);
      if (!dbMatch) return interaction.reply({ content: '❌ Match not found.', ephemeral: true });
      return interaction.reply({
        content: `Match #${matchId} is already **${dbMatch.status}**.`,
        ephemeral: true,
      });
    }

    const team1Lines = match.team1.map((p) => {
      const r = getRankDisplay(p.rp);
      return `${r.emoji} <@${p.userId}> — ${r.fullName}`;
    });
    const team2Lines = match.team2.map((p) => {
      const r = getRankDisplay(p.rp);
      return `${r.emoji} <@${p.userId}> — ${r.fullName}`;
    });

    const elapsed = Math.round((Date.now() - match.createdAt) / 60000);

    const embed = new EmbedBuilder()
      .setColor(0xff6600)
      .setTitle(`🎮 Match #${matchId} — Active`)
      .addFields(
        { name: `🔴 Team Alpha (Avg MMR: ${match.avgMMR1})`, value: team1Lines.join('\n'), inline: true },
        { name: `🔵 Team Bravo (Avg MMR: ${match.avgMMR2})`, value: team2Lines.join('\n'), inline: true }
      )
      .setFooter({ text: `Started ${elapsed}m ago · /match report ${matchId} <team1|team2>` })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }

  // ── /match cancel ──────────────────────────────────────────────────────────
  async _cancel(interaction) {
    if (!interaction.member.permissions.has('Administrator')) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const matchId = interaction.options.getInteger('match_id');
    const match = QueueManager.getMatch(matchId);
    if (!match) {
      return interaction.reply({ content: '❌ No active match with that ID.', ephemeral: true });
    }

    matchOps.cancel.run(matchId);
    QueueManager.completeMatch(matchId);

    // Clean up channels
    try {
      const guild = interaction.guild;
      for (const id of [match.textChannelId, match.voice1Id, match.voice2Id]) {
        if (!id) continue;
        const ch = guild.channels.cache.get(id);
        if (ch) await ch.delete().catch(() => {});
      }
      if (match.categoryId) {
        const cat = guild.channels.cache.get(match.categoryId);
        if (cat) await cat.delete().catch(() => {});
      }
    } catch (err) {
      console.error('Cancel cleanup error:', err);
    }

    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xff0000)
          .setTitle(`❌ Match #${matchId} Cancelled`)
          .setDescription(`Cancelled by <@${interaction.user.id}>. No MMR changes applied.`)
          .setTimestamp(),
      ],
    });
  }
}

module.exports = { MatchCommand };
