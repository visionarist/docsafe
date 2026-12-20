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

The two sections below run the same app in a container instead of `yarn dev`.
All three ways use port 3000 and the same local Supabase stack: run one at a
time.

## Run it in Docker

The app runs in a container; Supabase stays the local stack started by the
Supabase CLI. You need Docker, the Supabase CLI and Node.js (only to generate
the environment file).

```bash
# 1. Start Supabase, from the repository root.
supabase start

# 2. Generate nextjs/.env.docker from the running stack.
cd nextjs
node scripts/setup-env.mjs --out .env.docker --internal-host host.docker.internal

# 3. Build the image (docsafe-web:local) and start the container.
docker compose --env-file .env.docker up --build
```

Open <http://localhost:3000/auth/login/password> and sign in with
`admin@docsafe.test` / `docsafe-demo`. E-mails still land in Mailpit at
<http://127.0.0.1:54324>.

What step 2 does, and why:

- The file is `.env.docker`, not `.env`: Next.js also reads `.env` when you
  run `yarn dev`, and the container-only addresses below would break it.
- `--internal-host host.docker.internal` sets `SUPABASE_INTERNAL_URL` and
  `SMTP_HOST`. In the browser, Supabase is `http://127.0.0.1:54321`; inside
  the container that address is the container itself, so the server side of
  the app reaches Supabase and Mailpit through `host.docker.internal`, the
  machine that runs Docker. Without it you can load the login page but
  signing in sends you back to it.
- If `nextjs/.env.local` already exists, its `FILE_ENCRYPTION_MASTER_KEY` is
  reused, so documents uploaded with `yarn dev` stay readable.

Every `docker compose` command needs `--env-file .env.docker`:

| Command | Effect |
| --- | --- |
| `docker compose --env-file .env.docker up --build -d` | Rebuild and restart in the background (after a code change or a change to a `NEXT_PUBLIC_*` value) |
| `docker compose --env-file .env.docker logs -f` | Follow the logs |
| `docker compose --env-file .env.docker down` | Stop and remove the container |

## Run it on minikube

A [Helm](https://helm.sh) chart for the app is in `helm/docsafe`. This
walkthrough deploys it on [minikube](https://minikube.sigs.k8s.io), next to the
same local Supabase stack. You need Docker, the Supabase CLI, Node.js,
minikube, `kubectl` and Helm 3.

The cluster gets its own minikube profile, `docsafe`, and every command names
it (`-p docsafe`, `--context docsafe`, `--kube-context docsafe`), so nothing
here can reach another cluster of your kubeconfig. Note that `minikube start`
makes `docsafe` your current kubectl context.

```bash
# 1. Start Supabase, from the repository root.
supabase start

# 2. Generate nextjs/.env.docker (skip if you did it for Docker) and build the
#    image docsafe-web:local.
cd nextjs
node scripts/setup-env.mjs --out .env.docker --internal-host host.docker.internal
docker compose --env-file .env.docker build
cd ..

# 3. Start a cluster and copy the image into it (there is no registry).
minikube start -p docsafe
minikube -p docsafe image load docsafe-web:local

# 4. Install the chart, taking the two required secrets from .env.docker.
set -a; . nextjs/.env.docker; set +a
helm --kube-context docsafe upgrade --install docsafe helm/docsafe \
  -f helm/docsafe/values-minikube.yaml \
  --set secrets.supabaseServiceKey="$PRIVATE_SUPABASE_SERVICE_KEY" \
  --set secrets.fileEncryptionMasterKey="$FILE_ENCRYPTION_MASTER_KEY"
kubectl --context docsafe rollout status deployment/docsafe

# 5. Publish the app on localhost:3000 (leave this running).
kubectl --context docsafe port-forward service/docsafe 3000:3000
```

Open <http://localhost:3000/auth/login/password> and sign in with
`admin@docsafe.test` / `docsafe-demo`.

How it fits together:

- `helm/docsafe/values-minikube.yaml` points the pod at
  `host.minikube.internal`, the machine that runs minikube, for Supabase
  (`SUPABASE_INTERNAL_URL`) and for Mailpit (`SMTP_HOST`). The addresses
  written in `.env.docker` for Docker are not used here; only the two secrets
  are.
- The `NEXT_PUBLIC_*` values are compiled into the image in step 2. The chart
  does not set them.
- Use the port-forward rather than `minikube service`: the image and the
  Supabase sign-in redirects are built for `http://localhost:3000`.

To try the daily report e-mail, add a cron secret and run the job once
instead of waiting for its schedule:

```bash
helm --kube-context docsafe upgrade docsafe helm/docsafe --reuse-values \
  --set dailyReport.enabled=true \
  --set secrets.cronSecret="$(openssl rand -hex 32)"
kubectl --context docsafe rollout status deployment/docsafe
kubectl --context docsafe create job daily-report-check --from=cronjob/docsafe-daily-report
kubectl --context docsafe wait --for=condition=complete job/daily-report-check
kubectl --context docsafe logs job/daily-report-check   # 200 {"ok":true,...}
```

To go through an ingress controller instead of forwarding the service
directly, enable minikube's ingress addon (ingress-nginx), turn on the
chart's Ingress for the host `localhost`, and forward the controller in place
of step 5:

```bash
minikube -p docsafe addons enable ingress
helm --kube-context docsafe upgrade docsafe helm/docsafe --reuse-values \
  --set ingress.enabled=true --set ingress.className=nginx \
  --set 'ingress.hosts[0].host=localhost'
kubectl --context docsafe -n ingress-nginx port-forward service/ingress-nginx-controller 3000:80
```

The app is again at <http://localhost:3000>, now served by the controller.
The port-forward keeps that address; `minikube tunnel` would publish the
controller on port 80 instead, which is not the address the image was built
for.

After a code change, rebuild the image, load it again and restart the pod:

```bash
(cd nextjs && docker compose --env-file .env.docker build)
minikube -p docsafe image load docsafe-web:local
kubectl --context docsafe rollout restart deployment/docsafe
```

To remove everything, uninstall the release or delete the whole cluster:

```bash
helm --kube-context docsafe uninstall docsafe
minikube delete -p docsafe
```

## Configuration

`nextjs/.env.example` documents every variable. `yarn setup:env` copies it to
`.env.local` and fills in the local Supabase keys and a
`FILE_ENCRYPTION_MASTER_KEY` (a fresh one, or the one of an environment file
it generated earlier).

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Supabase API URL and public key |
| `SUPABASE_INTERNAL_URL` | no | Address the server uses for Supabase when the public URL does not work from where the app runs (a container, a pod). The browser keeps the public URL |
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

The test uses the seeded admin account. It starts `yarn dev` if nothing is
listening on port 3000; otherwise it tests what is already there, so it also
checks the Docker container or the minikube port-forward of the sections
above.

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

3. **App.** Run `nextjs/` with the variables above, in one of three ways:

   - **Node.js 20+ host:** `yarn install && yarn build && yarn start`, with
     the variables in `nextjs/.env.local` or in the environment.
   - **Docker:** copy `nextjs/.env.example` to `nextjs/.env.docker`, fill it
     in, then:

     ```bash
     cd nextjs
     docker compose --env-file .env.docker up --build -d
     ```

   - **Kubernetes:** build the image with your `NEXT_PUBLIC_*` values as
     build arguments, push it to your registry and install the chart:

     ```bash
     docker build nextjs -t registry.example.com/docsafe-web:1.0.0 \
       --build-arg NEXT_PUBLIC_SUPABASE_URL=https://supabase.example.com \
       --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key> \
       --build-arg NEXT_PUBLIC_SITE_URL=https://docsafe.example.com \
       --build-arg NEXT_PUBLIC_PRODUCTNAME=DocSafe
     docker push registry.example.com/docsafe-web:1.0.0

     helm upgrade --install docsafe helm/docsafe -f my-values.yaml
     ```

     A `my-values.yaml` for an instance published by an ingress controller
     with TLS, its secrets kept in a Secret you create yourself:

     ```yaml
     image:
       repository: registry.example.com/docsafe-web
       tag: "1.0.0"
     existingSecret: docsafe-secrets
     config:
       disableSignup: true   # once your organization exists
       smtp:
         host: smtp.example.com
         from: "DocSafe <no-reply@example.com>"
     ingress:
       enabled: true
       className: nginx      # the IngressClass of your controller
       hosts:
         - host: docsafe.example.com
       tls:
         - secretName: docsafe-tls   # your certificate, or the one cert-manager issues
           hosts: [docsafe.example.com]
     ```

     ```bash
     kubectl create secret generic docsafe-secrets \
       --from-literal=PRIVATE_SUPABASE_SERVICE_KEY=<service-role key> \
       --from-literal=FILE_ENCRYPTION_MASTER_KEY="$(openssl rand -hex 32)"
     ```

     The ingress host must be the host of `NEXT_PUBLIC_SITE_URL`, and that
     URL must be the site URL of your Supabase instance. Documents go from
     the browser straight to Supabase Storage, so the upload size limit to
     raise is the one of the proxy in front of Supabase, not of this
     ingress. `helm/docsafe/values.yaml` lists every setting, including the
     daily report CronJob and secrets given as values instead of
     `existingSecret`.

   - **Scaleway, with Terraform:** [`deploy/`](deploy/README.md) creates the
     infrastructure (one instance with Docker, or a Kubernetes cluster) and
     runs the image on it, from your machine or from GitHub Actions or
     GitLab CI. The kit works for any containerized app; these are the
     settings that make it deploy DocSafe:

     | Setting | Value |
     | --- | --- |
     | `DOCKER_CONTEXT` | `nextjs` |
     | `APP_BUILD_ARGS` | `{"NEXT_PUBLIC_SUPABASE_URL":"https://supabase.example.com","NEXT_PUBLIC_SUPABASE_ANON_KEY":"<anon key>","NEXT_PUBLIC_SITE_URL":"https://docsafe.example.com","NEXT_PUBLIC_PRODUCTNAME":"DocSafe"}` |
     | `APP_HOSTNAME` | `docsafe.example.com` |
     | `APP_PORT` | `3000` |
     | `APP_HEALTH_PATH` | `/robots.txt` |
     | `APP_ENV` | `{"SMTP_HOST":"smtp.example.com","SMTP_FROM":"DocSafe <no-reply@example.com>","DISABLE_SIGNUP":"true"}` |
     | `APP_SECRET_ENV` | `{"PRIVATE_SUPABASE_SERVICE_KEY":"<service-role key>","FILE_ENCRYPTION_MASTER_KEY":"<64 hex characters>","SMTP_PASSWORD":"<password>","CRON_SECRET":"<random>"}` |
     | `APP_SCHEDULED_REQUESTS` | `{"daily-report":{"schedule":"0 7 * * *","path":"/api/cron/daily-report","bearer_env":"CRON_SECRET"}}` |

     Generate `FILE_ENCRYPTION_MASTER_KEY` once with `openssl rand -hex 32`
     and never change it: documents encrypted with it could no longer be
     read.

   The `NEXT_PUBLIC_*` values are baked into the image at build time (the
   other optional ones are listed in `nextjs/Dockerfile`); the secrets are
   only read at runtime. Leave `SUPABASE_INTERNAL_URL` empty when the public
   Supabase URL also works from where the app runs. Then create your first
   organization from `/app/onboarding`, and set `DISABLE_SIGNUP=true`
   afterwards unless anyone should be able to create an organization on your
   instance.
4. **Daily report** (optional). Call `GET /api/cron/daily-report` once a day
   with the header `Authorization: Bearer $CRON_SECRET`. The Helm chart does
   it with a CronJob when `dailyReport.enabled` is `true`.
5. **Legal pages.** `nextjs/public/terms/*.md` (served under `/legal`) are
   template placeholders. Replace them with your own terms and privacy notice
   before opening an instance to users.

## License

DocSafe is released under the [Apache License 2.0](./LICENSE); see also
[NOTICE](./NOTICE).
