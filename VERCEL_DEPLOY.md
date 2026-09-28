# Vercel deployment

This project uses the root `server.js` as the Vercel Express entry point.

1. Import this project into Vercel with the project root set to this folder.
2. Framework Preset: Other (or let Vercel detect Express).
3. Build Command: leave empty.
4. Output Directory: leave empty.
5. Add these Environment Variables in Vercel:
   - `DATABASE_URL` = your hosted PostgreSQL/Neon connection string
   - `ADMIN_KEY` = your private admin key
   - `FRONTEND_ORIGIN` = your Vercel site URL (optional)
6. Deploy.

The Express app serves `/` from `public/` and the API under `/api/*`. Product photos are served from `/api/images/products/:slug` using PostgreSQL.

Do not upload a real `.env` file or database credentials to source control.
