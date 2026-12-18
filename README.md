# DocSafe

DocSafe is a secure document-exchange portal for advisors and their clients.
An organization opens an *application* (a case file) for a client, lists the
documents it needs, and the client uploads them through a private space.

- Files are encrypted in the browser (AES-256-GCM) before they are uploaded.
- Organizations, roles (admin, advisor, customer) and per-application access
  are enforced in the database with row-level security.
- Required-document checklists, folders, messaging, notifications and an
  activity log per application.
- Password, magic-link and OAuth sign-in, with optional TOTP two-factor
  authentication.
- English and French user interface.

The app is a [Next.js](https://nextjs.org) front end (`nextjs/`) on top of
[Supabase](https://supabase.com) (Postgres, Auth and Storage), which you run
yourself: locally with the Supabase CLI, or self-hosted in production.

## Run it locally

You need [Docker](https://docs.docker.com/get-docker/), the
[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started),
Node.js 20 or later and [Yarn](https://classic.yarnpkg.com).

```bash
# 1. Start Supabase (database, auth, storage). The first run pulls the Docker
#    images, applies supabase/migrations/ and loads supabase/seed.sql.
supabase start

# 2. Install the app and generate nextjs/.env.local from the running stack.
cd nextjs
yarn install
yarn setup:env

# 3. Start the app.
yarn dev
```

Open <http://localhost:3000/auth/login/password> and sign in with the seeded
account:

| E-mail               | Password       |
| -------------------- | -------------- |
| `admin@docsafe.test` | `docsafe-demo` |

It is the admin of a "Demo Organization". Every e-mail the stack sends
(invitations, magic links, notifications) is caught by Mailpit at
<http://127.0.0.1:54324>; nothing leaves your machine. Supabase Studio is at
<http://127.0.0.1:54323>.

Useful commands, from the repository root:

| Command             | Effect                                                    |
| ------------------- | --------------------------------------------------------- |
| `supabase status`   | Show the local URLs and keys                              |
| `supabase db reset` | Recreate the database from the migrations and the seed    |
| `supabase stop`     | Stop the stack (add `--no-backup` to also delete its data) |

## Configuration

`nextjs/.env.example` documents every variable. `yarn setup:env` copies it to
`.env.local` and fills in the local Supabase keys and a fresh
`FILE_ENCRYPTION_MASTER_KEY`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Supabase API URL and public key |
| `PRIVATE_SUPABASE_SERVICE_KEY` | yes | Supabase service-role key, server side only |
| `FILE_ENCRYPTION_MASTER_KEY` | yes | Wraps the per-application encryption keys |
| `NEXT_PUBLIC_SITE_URL` | yes | Public URL of the app, used in e-mail links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` | no | Notification e-mails over any SMTP server |
| `CRON_SECRET` | no | Bearer token for `GET /api/cron/daily-report` |
| `DISABLE_SIGNUP` | no | `true` closes public sign-up (`/app/onboarding`) |
| `NEXT_PUBLIC_SSO_PROVIDERS` | no | OAuth providers shown on the login page |
| `NEXT_PUBLIC_WEBSITE_URL` | no | Adds a "Back to …" link on the sign-in pages |
| `NEXT_PUBLIC_DOCS_URL` | no | Adds a "Documentation" link in the footer |
| `NEXT_PUBLIC_CONTACT_EMAIL` | no | Adds an "Ask for an integration" button in the organization settings |

> **Keep `FILE_ENCRYPTION_MASTER_KEY` safe and backed up.** Without it, the
> files already uploaded cannot be decrypted.

### E-mail

DocSafe sends e-mail through plain SMTP, so any provider or your own mail
server works. There are two senders to configure in production:

- **Notifications** (new documents, daily report) are sent by the app, using
  the `SMTP_*` variables. Without `SMTP_HOST` and `SMTP_FROM` they are skipped.
- **Account e-mails** (invitations, magic links, password resets) are sent by
  Supabase Auth, using the SMTP settings of your Supabase instance
  (`[auth.email.smtp]` in `supabase/config.toml`, or the `SMTP_*` settings of a
  self-hosted Supabase).

## Tests

One end-to-end test covers the main path: sign in, create an application,
upload a document, download it and check it comes back byte for byte.

```bash
supabase start            # from the repository root, if not already running
cd nextjs
npx playwright install chromium   # once
yarn test:e2e
```

The test starts `yarn dev` if nothing is listening on port 3000, and uses the
seeded admin account.

## Database changes

The schema lives in `supabase/migrations/`, applied in file-name order. To
change it, add a migration and replay everything locally:

```bash
supabase migration new my_change
supabase db reset
```

## Deploying

DocSafe needs a Supabase instance and a place to run the Next.js app.

1. **Supabase.** Follow the
   [Supabase self-hosting guide](https://supabase.com/docs/guides/self-hosting/docker),
   or create a project on supabase.com. Configure its SMTP settings and set its
   site URL to the public URL of the app.
2. **Schema.** Apply the migrations (do not load `seed.sql`, it creates a
   demo account with a public password):

   ```bash
   supabase db push --db-url "postgresql://postgres:<password>@<host>:5432/postgres"
   ```

3. **App.** Run `nextjs/` with the variables above on any Node.js 20+ host
   (`yarn build && yarn start`), or with the provided Docker files:

   ```bash
   cd nextjs
   cp .env.example .env   # then fill it in
   docker compose up --build
   ```

   The `NEXT_PUBLIC_*` values are baked into the image at build time; the
   secrets are only read at runtime. Then create your first organization from
   `/app/onboarding`, and set `DISABLE_SIGNUP=true` afterwards unless anyone
   should be able to create an organization on your instance.
4. **Daily report** (optional). Call `GET /api/cron/daily-report` once a day
   with the header `Authorization: Bearer $CRON_SECRET`.
5. **Legal pages.** `nextjs/public/terms/*.md` (served under `/legal`) are
   template placeholders. Replace them with your own terms and privacy notice
   before opening an instance to users.

## License

DocSafe is released under the [Apache License 2.0](./LICENSE); see also
[NOTICE](./NOTICE).
