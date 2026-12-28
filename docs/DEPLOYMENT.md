# Deploying Cadence

You will end up with a public link like `https://cadence-yourname.vercel.app`.

| Part | Where | Cost |
| --- | --- | --- |
| Database | MongoDB Atlas | Free (M0) |
| API (server folder) | Render | Free |
| Website (client folder) | Vercel | Free |

The website forwards every `/api` request to the API. That keeps sign-in cookies on the website's own domain, so login works in Safari and on iPhones, which block cookies from other sites.

## 1. Put the code on GitHub

```bash
git init
git add .
git commit -m "Cadence job tracker"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/cadence.git
git push -u origin main
```

Create the empty repository on github.com first. Check that `.env` is **not** in the upload (it is git-ignored).

## 2. Database (MongoDB Atlas)

You already have a cluster. Two things to check:
1. **Network Access**: add `0.0.0.0/0` (allow from anywhere). Render's free tier has no fixed IP address.
2. **Database Access**: the user's password should be letters and numbers only. Use a **new** password for production, not the one from local development.

Copy your connection string, ending in `/cadence?retryWrites=true&w=majority`.

## 3. Deploy the API (Render)

1. Sign in at render.com with GitHub.
2. **New → Blueprint**, choose your repository. Render reads `render.yaml` and proposes a `cadence-api` service.
3. It asks for the secret values:
   - `MONGO_URI`: your connection string.
   - `CLIENT_URL`: put `https://placeholder.vercel.app` for now. You fix it in step 6.
   - SMTP values: these send email reminders **and password reset links**. Without them, nobody can reset a forgotten password on the live site, so fill them in before you share the link.
4. Click **Apply**. The first deploy takes a few minutes.
5. Open `https://YOUR-SERVICE.onrender.com/api/health`. You should see `"status":"ok"`.

Copy that base address. You need it next.

## 4. Point the website at the API

Open `client/vercel.json` and replace `YOUR-API-NAME.onrender.com` with your real Render address (no `https://` in front, it is already there):

```json
{ "source": "/api/:path*", "destination": "https://cadence-api-abcd.onrender.com/api/:path*" }
```

Commit and push:
```bash
git add client/vercel.json
git commit -m "Point Vercel at the API"
git push
```

## 5. Deploy the website (Vercel)

1. Sign in at vercel.com with GitHub.
2. **Add New → Project**, import your repository.
3. Set **Root Directory** to `client`. Vercel detects Vite by itself.
4. Do **not** add `VITE_API_URL`. Leave environment variables empty.
5. Click **Deploy**. You get an address like `https://cadence-yourname.vercel.app`.

## 6. Tell the API where the website lives

In Render: your service, **Environment**, set `CLIENT_URL` to the Vercel address exactly as it appears (no trailing slash). Save. Render redeploys. Emails use this address for their links.

## 7. Check it works

1. Open your Vercel address and register a new account.
2. Add an application and drag it between columns on the board.
3. Refresh the page. You should stay signed in.
4. Open the site on your phone, and in Safari if you can.

## 8. Keep the free API awake (recommended)

Render's free tier sleeps after about 15 minutes without traffic, and the first request afterwards takes 30 to 60 seconds. Email reminders only go out while the server is awake.

Fix both for free: create an account at uptimerobot.com and add an **HTTP(s) monitor** for `https://YOUR-SERVICE.onrender.com/api/health` with a 5 minute interval.

## 9. Finish the README

- Replace the live demo link and CI badge placeholders in `README.md`.
- Add screenshots to `docs/screenshots/` (see the README there).
- Pin the repository on your GitHub profile.

## Troubleshooting

| Problem | Likely cause |
| --- | --- |
| Site loads, but sign-in says it cannot reach the server | The address in `client/vercel.json` is wrong, or it was not pushed. Redeploy after fixing. |
| Everything works for a minute, then you are signed out | `TRUST_PROXY` or cookies. Check that `NODE_ENV=production` is set on Render. |
| "Too many attempts" for everyone at once | `TRUST_PROXY` should be `2` on Render so each visitor is counted separately. |
| API returns errors about the database | `MONGO_URI` is wrong, or Atlas Network Access does not allow `0.0.0.0/0`. |
| Page refresh on `/board` shows a 404 | The second rewrite in `client/vercel.json` is missing. |
| First load takes a minute | Render's free API was asleep. See step 8. |
| Password reset email never arrives | SMTP is not set on Render, or the details are wrong. Use **Settings → Send a test email** while signed in. Also check spam. A link works once and expires after 30 minutes. |
| No emails | Leave SMTP empty or fill all of `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`. Use **Settings → Send a test email**. |

## Optional: other ways to run it

- **Docker:** `docker compose up --build` starts MongoDB and the API together (`docker-compose.yml`). The client still runs with `npm run dev`.
- **Cross-site setup without the rewrite:** set `VITE_API_URL=https://YOUR-SERVICE.onrender.com/api` on Vercel and `CLIENT_URL` to the Vercel address. This works in Chrome and Firefox, but Safari blocks the cookies, so the rewrite above is the better choice.
