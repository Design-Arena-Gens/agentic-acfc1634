## Agentic Faceless YouTube Studio

### Setup

1. Install dependencies
   ```bash
   npm install
   ```
2. Create `.env.local` from `.env.example` and provide:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `YOUTUBE_REFRESH_TOKEN`
3. Run locally
   ```bash
   npm run dev
   ```

### Deploy

```bash
vercel deploy --prebuilt --prod --yes --token $VERCEL_TOKEN --name agentic-acfc1634
```
