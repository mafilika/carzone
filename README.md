# CarZone lead generation website

Responsive static website (HTML, CSS and vanilla JS) with Netlify Functions and Netlify Blobs lead storage.

## Deploy to Netlify
1. Push the contents of this project to the GitHub repository connected to your Netlify site.
2. In Netlify, open **Site configuration → Environment variables** (in some Netlify layouts: **Project configuration → Environment variables**).
3. Add `ADMIN_PASSWORD` with a long, unique password you choose. This is the dashboard password; there is no separate username.
4. Add `SESSION_SECRET` with a random secret of at least 48 characters. Generate one with:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
5. Make sure the variables are available to **Functions** and all deploy contexts you use (Production, and Deploy Previews if needed).
6. Trigger **Deploys → Trigger deploy → Clear cache and deploy site** after adding/changing the variables.
7. Open `https://YOUR-DOMAIN/admin.html` and sign in using the exact value set for `ADMIN_PASSWORD`.

## Netlify build settings
- Build command: leave blank.
- Publish directory: `public`.
- Functions directory: `netlify/functions` (configured in `netlify.toml`).
- Runtime dependency: `@netlify/blobs` (declared in `package.json`).

## WhatsApp form behaviour
The browser now opens a blank WhatsApp tab directly from the form's submit click before the server request, then directs that tab to the prefilled CarZone WhatsApp enquiry after the lead is saved. This avoids the common browser popup-blocker issue caused by opening a tab after an awaited request. The customer must still press **Send** in WhatsApp. The destination is `+27 63 069 7050`.

If the new tab is blocked, the form displays a direct WhatsApp link. If the API returns an error, check the Netlify function logs and confirm the latest deployment is live.

## Lead storage and dashboard
- `netlify/functions/api.mjs` saves submitted leads and anonymous form activity in Netlify Blobs.
- Open `/admin.html` and sign in to view leads, anonymous incomplete sessions and update lead statuses.
- Abandoned-form sessions are anonymous. The system cannot identify a visitor who did not submit their personal details.
- WhatsApp delivery is not confirmed by a website redirect. The customer must press Send. Delivery tracking requires the official WhatsApp Business Platform and webhooks.

## Important
- Replace illustrative vehicle images with genuine CarZone stock photos and accurate prices/availability.
- Review the privacy notice, consent wording, retention and POPIA compliance before launch.
- The salary and credit-score questions are initial screening questions only, not finance approval.
