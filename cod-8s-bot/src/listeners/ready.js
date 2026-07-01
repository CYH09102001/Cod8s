const { Listener } = require('@sapphire/framework');

class ReadyListener extends Listener {
  constructor(context, options) {
    super(context, { ...options, once: true, event: 'ready' });
  }

  run(client) {
    console.log(`✅ Logged in as ${client.user.tag}`);
    client.user.setPresence({
      activities: [{ name: '8s Queue | /queue join', type: 0 }],
      status: 'online',
    });
  }
}

module.exports = { ReadyListener };
