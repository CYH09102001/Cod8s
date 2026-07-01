# CoD 8s Queue Bot

Valorant-style competitive queue bot for Call of Duty 8s matches. Built with [Sapphire Framework](https://www.sapphirejs.dev/) + Discord.js v14.

## Features

- **Valorant-style rank system** — Rookie → Top 250 (9 tiers, 3 divisions each)
- **Hidden MMR** — ELO-based behind the scenes for accurate matchmaking
- **RP (Rank Points)** — visible rating that goes up/down based on match outcome + MMR differential
- **Snake draft team balancing** — teams auto-balanced by MMR when 8 players queue
- **Auto channel creation** — private text + 2 team voice channels per match
- **Auto cleanup** — channels deleted 30s after result is reported
- **Leaderboard, rank cards, win streaks**

---

## Ranks (bottom → top)

| Rank        | RP Range    |
|-------------|-------------|
| Rookie I–III    | 0–299   |
| Bronze I–III    | 300–599 |
| Silver I–III    | 600–899 |
| Gold I–III      | 900–1199|
| Platinum I–III  | 1200–1499|
| Diamond I–III   | 1500–1799|
| Elite I–III     | 1800–2099|
| Iridescent I–III| 2100–2399|
| Top 250         | 2400+   |

---

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Create your `.env` file
```bash
cp .env.example .env
```
Fill in:
- `DISCORD_TOKEN` — from [Discord Developer Portal](https://discord.com/developers/applications)
- `CLIENT_ID` — your bot's application ID
- `GUILD_ID` — your server ID (for instant slash command sync during dev)
- `ADMIN_ROLE_ID` — role that can cancel matches
- `QUEUE_CHANNEL_ID` — optional, channel where queue notifications appear

### 3. Run the bot
```bash
# Production
npm start

# Development (auto-restart)
npm run dev
```

---

## Commands

| Command | Description |
|---------|-------------|
| `/register` | Create your account |
| `/queue join` | Enter the 8s matchmaking queue |
| `/queue leave` | Leave the queue |
| `/queue status` | See who is in the queue |
| `/rank` | View your rank card |
| `/rank user @player` | View another player's rank |
| `/leaderboard` | Top 10 players |
| `/match report <id> <team1\|team2>` | Report match result |
| `/match status <id>` | View an active match |
| `/match cancel <id>` | (Admin) Cancel a match |

---

## How matchmaking works

1. 8 players `/queue join`
2. Bot sorts players by MMR, snake-drafts teams for balance:
   - **Team Alpha**: slots 1, 4, 5, 8 (by MMR rank)
   - **Team Bravo**: slots 2, 3, 6, 7
3. Private category + text channel + 2 team voice channels are created
4. After the game, any player reports the result with `/match report`
5. RP and hidden MMR update, channels are deleted after 30s

## RP Gain/Loss Formula

- **Win vs stronger team** → up to +30 RP
- **Win vs weaker team** → as low as +10 RP
- **Loss vs stronger team** → as low as -8 RP
- **Loss vs weaker team** → up to -28 RP

---

## Hosting (24/7)

Recommended: **Railway** — connect your GitHub repo, set your env vars, deploy. ~$5/mo.
