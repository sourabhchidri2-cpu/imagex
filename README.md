# Canvas AI

A polished ChatGPT-inspired workspace with separate **Chat** and **Image** buttons. Chat and image creation use separately configured Azure OpenAI deployments.

## Requirements

- Node.js 20.6 or newer
- Azure OpenAI chat and image deployments

## Run locally

1. Use Node.js 20.6 or newer.
2. Copy `.env.example` to `.env` and configure Azure OpenAI:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Start the app:

   ```powershell
   npm start
   ```

4. Open <http://localhost:3000>.

Environment variables for both Azure deployments are documented in `.env.example`. API keys stay on the server and are never sent to the browser.

## Build and deploy

Run the validation build before deploying:

```powershell
npm run build
```

The production process is `npm start`. Configure the variables from `.env.example` in your hosting provider; never upload `.env`. Platforms can use `GET /health` as a health check.

## GitHub

Every push and pull request is validated by GitHub Actions. To publish a new repository with the GitHub CLI:

```powershell
git init
git add .
git commit -m "Prepare Canvas AI for deployment"
gh repo create canvas-ai --source=. --private --push
```

Change `--private` to `--public` if you want the repository publicly visible.
