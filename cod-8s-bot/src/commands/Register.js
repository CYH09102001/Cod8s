const { Command } = require('@sapphire/framework');
const { EmbedBuilder } = require('discord.js');
const { playerOps } = require('../lib/database');
const { getRankDisplay } = require('../lib/mmr');

class RegisterCommand extends Command {
  constructor(context, options) {
    super(context, {
      ...options,
      name: 'register',
      description: 'Register your account to the 8s queue system',
    });
  }

  registerApplicationCommands(registry) {
    registry.registerChatInputCommand((builder) =>
      builder.setName('register').setDescription('Register your account to the 8s queue system')
    );
  }

  async chatInputRun(interaction) {
    const existing = playerOps.get.get(interaction.user.id);
    if (existing) {
      return interaction.reply({
        content: '❌ You are already registered! Use `/rank` to check your stats.',
        ephemeral: true,
      });
    }

    playerOps.insert.run(interaction.user.id, interaction.user.username);

    const rankInfo = getRankDisplay(0);

    const embed = new EmbedBuilder()
      .setColor(0x00ff88)
      .setTitle('✅ Registration Complete')
      .setDescription(`Welcome to the competitive 8s queue, **${interaction.user.username}**!`)
      .addFields(
        { name: 'Starting Rank', value: `${rankInfo.emoji} **${rankInfo.fullName}**`, inline: true },
        { name: 'Hidden MMR', value: '1000', inline: true },
        { name: 'Rank Points', value: `0 / ${rankInfo.maxRR} RP`, inline: true },
        { name: 'Next Steps', value: '> Use `/queue join` to enter the matchmaking queue\n> Win matches to climb the ranks\n> Check your stats anytime with `/rank`' }
      )
      .setFooter({ text: 'Good luck, soldier.' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }
}

module.exports = { RegisterCommand };
