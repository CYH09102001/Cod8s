const { Command } = require('@sapphire/framework');
const { EmbedBuilder } = require('discord.js');
const { playerOps } = require('../lib/database');
const { getRankDisplay, buildProgressBar } = require('../lib/mmr');

class RankCommand extends Command {
  constructor(context, options) {
    super(context, {
      ...options,
      name: 'rank',
      description: 'View your rank card or another player\'s',
    });
  }

  registerApplicationCommands(registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName('rank')
        .setDescription("View your rank card or another player's")
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Player to look up (leave blank for yourself)').setRequired(false)
        )
    );
  }

  async chatInputRun(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const player = playerOps.get.get(target.id);

    if (!player) {
      return interaction.reply({
        content:
          target.id === interaction.user.id
            ? '❌ You are not registered. Use `/register` to get started.'
            : '❌ That player is not registered.',
        ephemeral: true,
      });
    }

    const rankInfo = getRankDisplay(player.rp);
    const totalGames = player.wins + player.losses;
    const winRate = totalGames > 0 ? ((player.wins / totalGames) * 100).toFixed(1) : '0.0';
    const bar = buildProgressBar(rankInfo.currentRR, rankInfo.maxRR, 12);

    const embed = new EmbedBuilder()
      .setColor(rankInfo.color)
      .setAuthor({ name: target.username, iconURL: target.displayAvatarURL() })
      .setTitle(`${rankInfo.emoji}  ${rankInfo.fullName}`)
      .setDescription(
        rankInfo.isTop250
          ? `**Top 250 — ${player.rp} RP**`
          : `\`${bar}\`  **${rankInfo.currentRR} / ${rankInfo.maxRR} RP**`
      )
      .addFields(
        { name: '🧠 Hidden MMR', value: `${player.mmr}`, inline: true },
        { name: '🏆 Wins', value: `${player.wins}`, inline: true },
        { name: '💀 Losses', value: `${player.losses}`, inline: true },
        { name: '🎮 Matches', value: `${totalGames}`, inline: true },
        { name: '📊 Win Rate', value: `${winRate}%`, inline: true },
        { name: '🔥 Win Streak', value: `${player.win_streak}`, inline: true },
      )
      .setFooter({ text: 'MMR updates after every match' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }
}

module.exports = { RankCommand };
