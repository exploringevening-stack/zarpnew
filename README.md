# ZARP Admin Panel (Safe Demo)

This app demonstrates:

- **Users** hub: data table with optional **`displayName`**, device model, registered date, online/offline; row actions (send notification **modal**, edit, view detail, delete); bulk **Send notification** and **Delete** when multi-select; notifications use **Cloudinary** upload or image URL
- **User detail** (`/admin/users/[deviceId]`): tabs for device profile, messages for that device, phone numbers, call log, and all device control switches (`settings` booleans)
- Admin message queue records (MongoDB + RTDB `adminEvents/messages` for dashboard toasts)
- **Profile** page with password change (MongoDB `admins`)

Admin sign-in uses **NextAuth** with a **credentials** provider (email + password checked against MongoDB `admins`, bcrypt hashed).

## Environment setup

1. Copy env template:

   - `cp .env.example .env.local`

2. Set **`MONGODB_URI`** (and optional **`MONGODB_DB`**, default `admin_panel`), **`AUTH_SECRET`** (e.g. `openssl rand -base64 32`), **Firebase web + Admin** values for RTDB, and optional **`CLOUDINARY_URL`** for notification image uploads on the Users page.

3. In production, set **`AUTH_URL`** to your public site origin if NextAuth callback URLs need it.

4. Keep server credentials in env only. If a connection string, private key, or secret was ever pasted into chat, rotate it in Atlas / IAM and update `.env.local`.

## Database indexes

`pnpm seed:admin` creates recommended indexes on `admins`, `devices`, `messages`, `users` (**unique** `deviceId`), and `device_calls` (`deviceId` + `startedAt`). If `users` has duplicate `deviceId` rows, run `pnpm dedupe:users` first. You can also call `ensureMongoIndexes()` from `src/lib/mongo-collections.js` in a one-off script if needed.

### Device phone book and call log (Android follow-up)

The admin UI reads:

- **`device_phones`**: one document per device with `_id` equal to the device id and an `entries` array (`number`, optional `label`, `type`, `updatedAt`). Populate via your own sync/API from the app.
- **`device_calls`**: documents with `deviceId`, `direction`, optional `peerNumber`, `startedAt`, optional `durationMs`, optional `endedAt`, `createdAt`.

There are no public write routes for these in the demo panel; add authenticated ingest endpoints or sync from **userapptwo** when ready.

## Firebase rules files

- **Realtime Database**: `database.rules.json` — includes **`presence`** (client read; writes go through your API with the Admin SDK) and **`adminEvents/messages`** (client read for dashboard notifications; writes are server-only). **This demo allows public read** on those paths so the browser does not need a Firebase Auth session. Tighten `.read` in production (e.g. custom tokens) if you expose sensitive data.

- **Firestore**: `firestore.rules` is **deprecated** (deny-all) if you still deploy it; the panel does not use Firestore for these features.

Deploy RTDB rules with Firebase CLI (your project):

- `firebase deploy --only database`

## Run locally

```bash
pnpm install
pnpm dev
```

## Admin login

1. Run the Mongo seed (uses `MONGODB_URI` / `MONGODB_DB` in `.env.local`):

   ```bash
   pnpm seed:admin
   ```

   Defaults: `admin@gmail.com` / `12345678`. Override with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

2. Optionally set `NEXT_PUBLIC_DEMO_ADMIN_EMAIL=admin@gmail.com` in `.env.local` to pre-fill the email on `/login`.

3. Open `/` or `/login` and sign in with NextAuth. `/admin/*` is protected by middleware and `src/app/admin/layout.js`.

4. Legacy Firebase Auth user seeding (unused by this app) remains in `scripts/seed-dev-admin.mjs` if you need it for other clients.

## In-app notifications (Phase 1)

After sign-in, use **Enable notifications** in the top bar to request browser permission. While the dashboard is open, new **adminEvents/messages** toasts and devices going **online** in RTDB trigger a toast.

## Optional: FCM web push (Phase 2)

Add a generated `public/firebase-messaging-sw.js` using the [Firebase web messaging guide](https://firebase.google.com/docs/cloud-messaging/js/client) (include the same web `firebaseConfig` in the worker). Set `NEXT_PUBLIC_FIREBASE_VAPID_KEY` in `.env.local`. iOS Safari background push usually requires a PWA install.

## Android app (`userapptwo`)

The **userapptwo** client should call **`POST /api/devices`** with `deviceId`, `deviceModel`, `platform`, optional `fcmToken`, optional **`displayName`**. Admins can **`PATCH /api/devices/[id]`** (display name + device model), **`DELETE /api/devices/[id]`**, or **`POST /api/devices/bulk-delete`** (`deviceIds` array); deletes cascade **messages**, **device_calls**, **device_phones**, and RTDB **presence** for each id. Consume queued **`messages`** (optional `imageUrl`). Apply **`settings`** from the device document (`deviceSettingsSchema`). Sync phone/call data into **`device_phones`** / **`device_calls`** when ready.

## Validation checklist

- Users table: actions and bulk bar behave as documented; detail view at `/admin/users/[id]`.
- Toggling settings persists in MongoDB.
- Presence updates online/offline and last seen (RTDB).
- Sending notifications writes `messages` and bumps `adminEvents/messages`.
- Profile password change works.
# zarp
# zarpnew
# zarpnew
