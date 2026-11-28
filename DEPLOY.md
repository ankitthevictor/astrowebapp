# Divtara — Production Deployment Guide (Cloud Run + Firebase)

This guide covers deploying Divtara from Google AI Studio to Google Cloud Run against Firebase project `gen-lang-client-0045890588` and its named Firestore database `ai-studio-divtaraastro-1fd0561a-c14e-49a7-bf29-8af4e474221b`.

---

## 1. Deploy to Cloud Run from AI Studio

1. Open **Deploy → Cloud Run** in AI Studio and select Google Cloud project `gen-lang-client-0045890588` (region `asia-south1` recommended for India).
2. Confirm the container starts with `npm run start` (`node server.ts` serving the built Vite SPA from `dist/` and Express `/api/*` on port `3000` / `$PORT`).
3. Ensure the Cloud Run runtime service account has **Cloud Datastore User** (`roles/datastore.user`) so server-side Admin SDK writes persist directly to Firestore (instead of falling back to memory), plus **Firebase Authentication Admin** (`roles/firebaseauth.admin`) if you run role-management scripts from Cloud Run.
4. Note the deployed Cloud Run URL (e.g. `https://divtara-xxxxx-el.a.run.app`).

---

## 2. Environment Variables & Secrets

Configure these in Cloud Run (**Variables & Secrets** — store sensitive keys in Secret Manager):

| Variable | Type | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Env var | Set to `production` |
| `GEMINI_API_KEY` | Secret | Server-side Gemini API key (free summaries, astro notes, Daily Note, Ask Divtara, Gemini fallback writer) |
| `ANTHROPIC_API_KEY` | Secret | Server-side Anthropic key for Clarity Pack plan writer (`claude-sonnet-4-5`, falls back to Gemini on error) |
| `PAYMENTS_MODE` | Env var | `test` for soft launch / QA, switch to `live` when Razorpay is wired |
| `TEST_PHONE_ALLOWLIST` | Env var | Comma-separated E.164 phone numbers allowed to use test-unlock (e.g. `+919999999999`) |
| `JOB_SECRET` | Secret | Shared random secret (32+ chars) validated via `X-Job-Secret` on `/api/jobs/*` |
| `FCM_VAPID_KEY` | Env var | Firebase Cloud Messaging Web Push VAPID public key (from Firebase Console → Project Settings → Cloud Messaging) |
| `APP_URL` | Env var | Public deployed origin (e.g. `https://divtara-xxxxx-el.a.run.app`), used in WhatsApp templates and links |

Check server startup logs for `gemini key present: yes` to confirm secrets are mounted.

---

## 3. Firebase Authorized Domains

Firebase Phone Auth (reCAPTCHA) will reject sign-in on any domain not listed in Firebase Authentication:

1. Open **Firebase Console → Project `gen-lang-client-0045890588` → Authentication → Settings → Authorized domains**.
2. Click **Add domain** and add your Cloud Run hostname (e.g. `divtara-xxxxx-el.a.run.app`) and any custom domain (e.g. `app.divtara.in`).
3. Verify Phone sign-in is enabled and remove test-only phone numbers when moving past QA.

---

## 4. Cloud Scheduler Jobs (IST)

Set `SERVICE_URL` and `JOB_SECRET` in your shell, then create both Cloud Scheduler HTTP jobs:

```bash
export PROJECT_ID="gen-lang-client-0045890588"
export REGION="asia-south1"
export SERVICE_URL="https://YOUR-CLOUD-RUN-URL.a.run.app"
export JOB_SECRET="YOUR_JOB_SECRET_VALUE"
```

### Job 1: Daily Morning Push Notification (8:00 AM IST every day)

```bash
gcloud scheduler jobs create http divtara-daily-push \
  --project="$PROJECT_ID" \
  --location="$REGION" \
  --schedule="0 8 * * *" \
  --time-zone="Asia/Kolkata" \
  --uri="${SERVICE_URL}/api/jobs/daily-push" \
  --http-method=POST \
  --headers="X-Job-Secret=${JOB_SECRET},Content-Type=application/json" \
  --message-body="{}"
```

### Job 2: WhatsApp Queue Scan (Call reminders 2h ahead + Day 7 / Day 30 check-ins, every 30 minutes)

```bash
gcloud scheduler jobs create http divtara-wa-queue \
  --project="$PROJECT_ID" \
  --location="$REGION" \
  --schedule="*/30 * * * *" \
  --time-zone="Asia/Kolkata" \
  --uri="${SERVICE_URL}/api/jobs/wa-queue" \
  --http-method=POST \
  --headers="X-Job-Secret=${JOB_SECRET},Content-Type=application/json" \
  --message-body="{}"
```

Verify both jobs with `gcloud scheduler jobs run divtara-wa-queue --location="$REGION"` and confirm a `200 OK` response.

---

## 5. Assigning Real Guide & Admin Roles

In production (`NODE_ENV=production`), dev-mode preview bypasses are disabled. Assign real Firebase custom claims (and registry docs) using the included CLI script:

```bash
# Promote a team member by E.164 phone number
npx tsx scripts/make-admin.ts --phone +919876543210 --role admin
npx tsx scripts/make-admin.ts --phone +919811112222 --role guide

# Or by Firebase Auth UID
npx tsx scripts/make-admin.ts --uid YOUR_FIREBASE_UID --role admin
```

Ask the user to sign out and sign back in (or refresh their ID token) so the new custom claim takes effect immediately.

---

## 6. Switching to Live Payments (`PAYMENTS_MODE=live`) Later

1. Implement the Razorpay order-creation and webhook signature-verification routes in `api/orders/routes.ts` (clearly marked under the `PAYMENTS_MODE=live` stub).
2. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to Cloud Run Secrets.
3. Update `PAYMENTS_MODE=live` in Cloud Run environment variables.
4. Once `PAYMENTS_MODE=live`, `POST /api/orders/test-unlock` is automatically rejected on all hosts and phone numbers, and the "Test mode: unlock without payment" button disappears from the paywall.

---

## 7. Pre-Launch Checklist

- [ ] **Firestore Rules deployed** to named DB `ai-studio-divtaraastro-1fd0561a-c14e-49a7-bf29-8af4e474221b` (`npx eslint firestore.rules` passes cleanly).
- [ ] **Content seeded & reviewed**: open `/admin/content`, review DRAFT rows (playbooks, daily notes, fit lines, ratings rules, Ask chips, reflection cards, WhatsApp templates), mark approved rows `ACTIVE`, and click **Reload content**.
- [ ] **Safety Lab 30/30**: open `/console/safety`, click **Run all**, confirm `30/30` passing.
- [ ] **Secrets verified**: startup log shows `gemini key present: yes`; `ANTHROPIC_API_KEY`, `JOB_SECRET`, `FCM_VAPID_KEY`, and `APP_URL` are set.
- [ ] **Firebase Authorized Domains**: Cloud Run URL (and custom domain) added under Authentication → Settings → Authorized domains.
- [ ] **Roles configured**: real guides and admins assigned via `scripts/make-admin.ts`; non-admin phone user confirmed blocked (`403`) on `/console/*` and `/admin/*`.
- [ ] **Cloud Scheduler active**: `divtara-daily-push` (8:00 AM IST) and `divtara-wa-queue` (every 30 min) tested and returning `200`.
- [ ] **End-to-end member smoke test**: phone login → consent → onboarding → free summary → Daily Note + mood → Ask (on-topic + off-topic redirect) → Clarity Pack review & release → Guide Call schedule → WhatsApp queue → **"Delete my data"** erases all collections and signs out cleanly.
