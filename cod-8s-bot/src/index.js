require('dotenv').config();
const { SapphireClient, LogLevel } = require('@sapphire/framework');
require('@sapphire/plugin-logger/register');
const { GatewayIntentBits, Partials } = require('discord.js');
const path = require('path');

const client = new SapphireClient({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
  baseUserDirectory: path.join(__dirname),
  logger: { level: LogLevel.Info },
  defaultCooldown: { delay: 3000 },
});

// Global error handling
client.on('error', (err) => console.error('Client error:', err));
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));

client.login(process.env.DISCORD_TOKEN).catch(console.error);
