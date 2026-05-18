# APLPSO

Open-source league platform for the Azerbaijan Pro Soccer Online community.

This repository contains:

- `APLWEB.Server` - ASP.NET Core backend and API
- `aplweb.client` - React/Vite frontend
- `APLWEB.DiscordBot` - Discord bot integration

## Security and configuration

No production secrets are stored in this repository.

Each app ships with its own `.env.example`:

- `APLWEB.Server/.env.example`
- `aplweb.client/.env.example`
- `APLWEB.DiscordBot/.env.example`

Copy each example to `.env` in the same folder and fill in your own values before running locally or deploying.

## Quick start

### Backend

```powershell
cd APLWEB.Server
copy .env.example .env
dotnet restore
dotnet run
```

### Frontend

```powershell
cd aplweb.client
copy .env.example .env
npm install
npm run dev
```

### Discord bot

```powershell
cd APLWEB.DiscordBot
copy .env.example .env
npm install
npm start
```

## Notes

- The Discord bot expects the backend `/api/bot/*` endpoints to be available.
- The bot API key must match between `APLWEB.Server/.env` and `APLWEB.DiscordBot/.env`.
- Frontend social links and analytics are optional and controlled through Vite env values.
