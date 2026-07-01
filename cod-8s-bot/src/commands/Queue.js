const { Command } = require('@sapphire/framework');
const { EmbedBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const { playerOps, matchOps } = require('../lib/database');
const { getRankDisplay } = require('../lib/mmr');
const QueueManager = require('../lib/QueueManager');

class QueueCommand extends Command {
  constructor(context, options) {
    super(context, {
      ...options,
      name: 'queue',
      description: 'Manage your queue status',
    });
  }

  registerApplicationCommands(registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName('queue')
        .setDescription('Manage your queue status')
        .addSubcommand((sub) =>
          sub.setName('join').setDescription('Join the 8s matchmaking queue')
        )
        .addSubcommand((sub) =>
          sub.setName('leave').setDescription('Leave the matchmaking queue')
        )
        .addSubcommand((sub) =>
          sub.setName('status').setDescription('See who is currently in the queue')
        )
    );
  }

  async chatInputRun(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'join') return this._join(interaction);
    if (sub === 'leave') return this._leave(interaction);
    if (sub === 'status') return this._status(interaction);
  }

  // ── /queue join ────────────────────────────────────────────────────────────
  async _join(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const player = playerOps.get.get(interaction.user.id);
    if (!player) {
      return interaction.editReply('❌ You are not registered. Use `/register` first.');
    }

    const result = QueueManager.join({
      userId: player.discord_id,
      username: interaction.user.username,
      mmr: player.mmr,
      rp: player.rp,
    });

    if (!result.success) {
      const reasons = {
        already_in_queue: '❌ You are already in the queue.',
        in_match: '❌ You are currently in an active match.',
      };
      return interaction.editReply(reasons[result.reason] ?? '❌ Could not join queue.');
    }

    const { count } = QueueManager.getStatus();

    const embed = new EmbedBuilder()
      .setColor(0x00bfff)
      .setTitle('✅ Joined Queue')
      .setDescription(`You are **#${result.position}** in queue · **${count}/8** players`)
      .setFooter({ text: 'Match will auto-start when 8 players are ready' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // Try to form a match
    const match = QueueManager.tryFormMatch();
    if (match) {
      await this._launchMatch(interaction, match);
    }
  }

  // ── /queue leave ───────────────────────────────────────────────────────────
  async _leave(interaction) {
    const removed = QueueManager.leave(interaction.user.id);
    if (!removed) {
      return interaction.reply({ content: '❌ You are not in the queue.', ephemeral: true });
    }
    const { count } = QueueManager.getStatus();
    return interaction.reply({
      content: `✅ You have left the queue. (**${count}/8** remaining)`,
      ephemeral: true,
    });
  }

  // ── /queue status ──────────────────────────────────────────────────────────
  async _status(interaction) {
    const { players, count } = QueueManager.getStatus();

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🎮 Queue Status')
      .setDescription(count === 0 ? '*No players in queue*' : null);

    if (count > 0) {
      const lines = players.map((p, i) => {
        const rankInfo = getRankDisplay(p.rp);
        return `\`${String(i + 1).padStart(2, '0')}\` ${rankInfo.emoji} **${p.username}** — ${rankInfo.fullName}`;
      });
      embed.setDescription(lines.join('\n'));
    }

    embed
      .addFields({ name: 'Players', value: `${count}/8`, inline: true })
      .setFooter({ text: 'Use /queue join to enter' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: false });
  }

  // ── Match Launch ───────────────────────────────────────────────────────────
  async _launchMatch(interaction, match) {
    const guild = interaction.guild;

    try {
      // Create category
      const category = await guild.channels.create({
        name: `🎮 Match #${match.id}`,
        type: ChannelType.GuildCategory,
        permissionOverwrites: [
          { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          ...[...match.team1, ...match.team2].map((p) => ({
            id: p.userId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
          })),
        ],
      });

      // Text channel
      const textChannel = await guild.channels.create({
        name: `match-${match.id}-info`,
        type: ChannelType.GuildText,
        parent: category.id,
      });

      // Voice channels
      const voice1 = await guild.channels.create({
        name: `🔴 Team Alpha — Match ${match.id}`,
        type: ChannelType.GuildVoice,
        parent: category.id,
        userLimit: 4,
      });

      const voice2 = await guild.channels.create({
        name: `🔵 Team Bravo — Match ${match.id}`,
        type: ChannelType.GuildVoice,
        parent: category.id,
        userLimit: 4,
      });

      // Store channel IDs in memory
      match.textChannelId = textChannel.id;
      match.voice1Id = voice1.id;
      match.voice2Id = voice2.id;
      match.categoryId = category.id;

      // Save to DB
      const dbMatch = matchOps.insert.run(
        JSON.stringify(match.team1.map((p) => p.userId)),
        JSON.stringify(match.team2.map((p) => p.userId)),
        match.avgMMR1,
        match.avgMMR2,
        textChannel.id,
        voice1.id,
        voice2.id,
        category.id
      );

      // Build match embed
      const team1Lines = match.team1.map((p) => {
        const r = getRankDisplay(p.rp);
        return `${r.emoji} <@${p.userId}> — ${r.fullName}`;
      });
      const team2Lines = match.team2.map((p) => {
        const r = getRankDisplay(p.rp);
        return `${r.emoji} <@${p.userId}> — ${r.fullName}`;
      });

      const allMentions = [...match.team1, ...match.team2]
        .map((p) => `<@${p.userId}>`)
        .join(' ');

      const matchEmbed = new EmbedBuilder()
        .setColor(0xff6600)
        .setTitle(`🎮 Match #${match.id} — Ready!`)
        .setDescription(`${allMentions}\n\nYour match is ready. Join your team voice channel below.`)
        .addFields(
          {
            name: `🔴 Team Alpha (Avg MMR: ${match.avgMMR1})`,
            value: team1Lines.join('\n'),
            inline: true,
          },
          {
            name: `🔵 Team Bravo (Avg MMR: ${match.avgMMR2})`,
            value: team2Lines.join('\n'),
            inline: true,
          },
          {
            name: '📋 Report Result',
            value: `When the match ends, use:\n\`/match report ${dbMatch.lastInsertRowid} <team1|team2>\`\n\nOnly players in this match or admins can report.`,
          }
        )
        .setFooter({ text: `Match ID: ${dbMatch.lastInsertRowid}` })
        .setTimestamp();

      await textChannel.send({ embeds: [matchEmbed] });

      // Also post in the channel where the last person queued
      await interaction.followUp({
        embeds: [
          new EmbedBuilder()
            .setColor(0xff6600)
            .setTitle('🎮 Match Found!')
            .setDescription(`Match #${dbMatch.lastInsertRowid} has started! Check <#${textChannel.id}> for details.`),
        ],
        ephemeral: false,
      });
    } catch (err) {
      console.error('Failed to launch match:', err);
    }
  }
}

module.exports = { QueueCommand };
