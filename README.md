# PPSU Game Management

Tournament scheduling, player check-in, umpire scoring and a live viewer page, hosted on **GitHub + Netlify**.
No database to set up: shared data is kept in Netlify Blobs, which is built into every Netlify site.

## What is in this folder

```
public/index.html            the app (single page: organizer, umpire and viewer)
public/favicon.svg           site icon
netlify/functions/api.mjs    /api/*  shared data, publishing, admin key check, umpire sign-in
netlify/functions/page.mjs   serves "/" with the latest published schedule injected into index.html
netlify.toml                 Netlify settings
package.json                 one dependency: @netlify/blobs
.env.example                 example of the ADMIN_KEY setting
```

## Deploy in 5 steps

1. **Create a GitHub repository** (for example `ppsu-game-management`) and upload everything in this folder to it
   (drag the files into the GitHub page, or `git init && git add . && git commit -m "first" && git push`).
2. In **Netlify** choose **Add new site -> Import an existing project -> GitHub** and pick the repository.
3. Build settings are read from `netlify.toml`, so leave them as they are (no build command; publish folder `public`).
4. **Before the first deploy finishes**, open **Site configuration -> Environment variables -> Add a variable**:
   - Key: `ADMIN_KEY`
   - Value: a long secret that only the organizers know.
   Then choose **Deploys -> Trigger deploy** if the site was already built.
5. Open your site address, choose **Administrator** and enter the `ADMIN_KEY`. The key is remembered on that device only.

Every `git push` to the main branch redeploys the site automatically.

## How it works

- **Organizer (administrator):** sets up categories, pairs, schedule, check-in and playoffs in the browser.
  Press **Publish** to make the current schedule visible to everyone. Publishing requires the `ADMIN_KEY`.
- **Viewers:** open the site address. The page always shows the latest published version and refreshes by itself
  a few seconds after a new publish.
- **Umpires:** choose Umpire and sign in. Live scores and team check-ins are shared instantly between devices.
  The built-in manager login is user **PPSU** (the default password you already use); the manager creates the other umpire accounts.
  Umpire password hashes are never sent to viewers' browsers.

## Run it on your own computer (optional)

```
npm install
cp .env.example .env      # then edit ADMIN_KEY
npx netlify dev
```

## Good to know

- Organizer work is saved in the organizer's browser until it is published, so use the same device/browser for set-up and publishing.
- The shared data (live matches, umpire accounts, check-ins) and the published schedule are stored in Netlify Blobs for this site.
  They survive redeploys. To start a brand-new event, use **End event** in the organizer screen.
- Netlify's free plan is enough for a normal event. Live scores refresh every few seconds, so a very large audience
  all watching at once uses more of the function allowance.
- The default umpire-manager login (PPSU) is a convenience for small events. If you need stricter control, keep umpire
  account changes to the organizer who has the `ADMIN_KEY`.
