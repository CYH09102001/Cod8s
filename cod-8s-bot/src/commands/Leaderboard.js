const { Command } = require('@sapphire/framework');
const { EmbedBuilder } = require('discord.js');
const { playerOps } = require('../lib/database');
const { getRankDisplay } = require('../lib/mmr');

const MEDALS = ['🥇', '🥈', '🥉'];

class LeaderboardCommand extends Command {
  constructor(context, options) {
    super(context, {
      ...options,
      name: 'leaderboard',
      description: 'View the top 10 players on the server',
    });
  }

  registerApplicationCommands(registry) {
    registry.registerChatInputCommand((builder) =>
      builder.setName('leaderboard').setDescription('View the top 10 players on the server')
    );
  }

  async chatInputRun(interaction) {
    const players = playerOps.leaderboard.all();

    if (players.length === 0) {
      return interaction.reply({ content: '❌ No players registered yet.', ephemeral: true });
    }

    const lines = players.map((p, i) => {
      const rankInfo = getRankDisplay(p.rp);
      const medal = MEDALS[i] ?? `\`#${i + 1}\``;
      const totalGames = p.wins + p.losses;
      const wr = totalGames > 0 ? `${((p.wins / totalGames) * 100).toFixed(0)}%` : 'N/A';
      return `${medal} **${p.username}** — ${rankInfo.emoji} ${rankInfo.fullName} · ${p.rp} RP · ${wr} WR`;
    });

    const embed = new EmbedBuilder()
      .setColor(0xffd700)
      .setTitle('🏆 Competitive Leaderboard — Top 10')
      .setDescription(lines.join('\n'))
      .setFooter({ text: 'Ranked by RP · Updated after every match' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }
}

module.exports = { LeaderboardCommand };
