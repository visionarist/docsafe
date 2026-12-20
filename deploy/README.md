# Deployment kit

Terraform code and CI templates that put a containerized web app online.
DocSafe is deployed with it, but nothing here knows DocSafe: you give an
image, a port and environment variables. Copy this directory to any
repository.

| Cloud | Modes | Code |
| --- | --- | --- |
| Scaleway | `KUBERNETES`, `DOCKER_VM` | [`terraform/scaleway`](terraform/scaleway) |

Other clouds will follow, each in its own `terraform/<cloud>` directory with
the same settings.

## What the app must be

- A container image that listens in plain HTTP on one port.
- A path that answers with a 2xx status, without authentication, once the app
  is ready (`health_path`).
- Configured by environment variables.
- Stateless: a release replaces the containers, and in `DOCKER_VM` mode the
  whole machine. Databases and files belong to other services.

## The two modes

`run_mode` picks what Terraform creates:

| | `DOCKER_VM` | `KUBERNETES` |
| --- | --- | --- |
| Runs on | One instance (default `DEV1-S`), Docker Compose | A Kapsule cluster (default one `DEV1-M` node) |
| In front of the app | nginx, ports 80 and 443 | Traefik and a Scaleway load balancer |
| A release | Recreates the instance: a few minutes offline, same IP | Rolling update: the previous pods serve until the new ones are ready |
| Scheduled requests | cron on the instance | CronJobs, which never run twice at the same time |
| An app that stops answering | Docker restarts it when its process ends, not when it hangs | Restarted when the health path fails |
| Access | No SSH: ports 80 and 443 only | The Kubernetes API of the cluster |

Both redirect HTTP to HTTPS and forward to the app in plain HTTP.

## Settings

The same settings exist as Terraform variables (`terraform/scaleway/variables.tf`)
and as CI settings. Required ones are in bold.

| CI setting | Terraform variable | Meaning |
| --- | --- | --- |
| **`RUN_MODE`** | `run_mode` | `DOCKER_VM` or `KUBERNETES` |
| `APP_NAME` | `name` | Name of the resources, lower-case letters, digits and hyphens. CI default: the repository name |
| **`APP_HOSTNAME`** | `hostname` | Public host name, `app.example.com` |
| **`APP_PORT`** | `port` | Port the container listens on |
| `APP_HEALTH_PATH` | `health_path` | Default `/` |
| `APP_ENV` | `env` | Environment variables that are not secret. In CI, a JSON object: `{"LOG_LEVEL":"info"}` |
| `APP_SECRET_ENV` | `secret_env` | Secret environment variables, same format |
| `APP_SCHEDULED_REQUESTS` | `scheduled_requests` | See [Scheduled requests](#scheduled-requests) |
| **`IMAGE_REPOSITORY`** | `image_repository` | Image without tag, `rg.fr-par.scw.cloud/my-namespace/my-app`. With a registry password, it must start with the host of the registry (`docker.io/...` for Docker Hub) |
| `IMAGE_TAG` | `image_tag` | CI default: the commit SHA |
| `REGISTRY_PULL_PASSWORD` | `registry_password` | Credential that can pull the image. Leave empty for a public image |
| `REGISTRY_PULL_USERNAME` | `registry_username` | Default `nologin`, the user name of the Scaleway registry |
| **`SCW_ACCESS_KEY`**, **`SCW_SECRET_KEY`** | (environment) | Scaleway API key. Never a Terraform variable, so never in the state |
| **`SCW_PROJECT_ID`** | `project_id` | Scaleway project |
| `SCW_REGION`, `SCW_ZONE` | `region`, `zone` | Default `fr-par`, `fr-par-1` |
| `TLS_CERTIFICATE`, `TLS_PRIVATE_KEY` | `tls_certificate`, `tls_private_key` | See [TLS and DNS](#tls-and-dns) |
| `CLOUDFLARE_ZONE`, `CLOUDFLARE_API_TOKEN` | `cloudflare_zone`, `cloudflare_api_token` | See [TLS and DNS](#tls-and-dns) |
| `TERRAFORM_VARS` | any other | Lines in `terraform.tfvars` syntax: `node_count = 2` |

CI only:

| CI setting | Meaning |
| --- | --- |
| **`STATE_BUCKET`** | Scaleway Object Storage bucket that keeps the Terraform state |
| `BUILD_IMAGE` | `false` deploys `IMAGE_TAG` of an image built somewhere else. Default: build it |
| `DOCKER_CONTEXT`, `DOCKERFILE` | What to build. Default `.` and `<DOCKER_CONTEXT>/Dockerfile` |
| `APP_BUILD_ARGS` | Docker build arguments, a JSON object |
| `REGISTRY_PUSH_PASSWORD`, `REGISTRY_PUSH_USERNAME` | Credential that can push the image. The templates set the user name to `nologin`, the one of the Scaleway registry |

At Scaleway the registry passwords are secret keys of API keys. Use one
that can only read the registry for `REGISTRY_PULL_PASSWORD`: in
`DOCKER_VM` mode it is written on the instance.

## Deploy from your machine

You need Terraform 1.9 or later, a Scaleway API key and the image in a
registry.

```bash
cd deploy/terraform/scaleway
cp terraform.tfvars.example terraform.tfvars   # then fill it in
export SCW_ACCESS_KEY=<access key> SCW_SECRET_KEY=<secret key>
terraform init
terraform apply
```

`terraform apply` shows what it will create and asks before doing it. The
`public_ip` output is the address your DNS record must point to. A new
instance needs a few minutes to install Docker and pull the image; a new
cluster about ten.

The state is a local `terraform.tfstate` file unless you copy
`backend.tf.example` to `backend.tf`. Either way it holds every secret you
gave: keep it private. `terraform.tfvars`, the state and `backend.tf` are
ignored by git.

## Deploy from CI

Both templates call the same scripts in [`scripts/`](scripts): build and push
the image, run Terraform, then wait until the app answers on its health path.
Create a private Object Storage bucket for the state first.

### GitHub Actions

1. Copy `deploy/` to your repository, and
   [`ci/github/deploy-scaleway.yml`](ci/github/deploy-scaleway.yml) to its
   `.github/workflows/` directory. The workflow never starts by itself.
2. Create an environment (Settings > Environments), `production` for
   instance, and give it the settings above: secrets for `APP_SECRET_ENV`,
   the `*_PASSWORD`, `SCW_ACCESS_KEY`, `SCW_SECRET_KEY`, `TLS_*` and
   `CLOUDFLARE_API_TOKEN`, variables for the others.
3. Run the workflow "Deploy to Scaleway" (Actions tab) with the action
   `plan`, read the plan, then run it with `apply`.

One environment is one deployment: create a second environment with its own
`APP_NAME` and `APP_HOSTNAME` for a staging instance. Required reviewers on
the environment make every run wait for an approval.

GitHub only hides a secret when it appears whole in the log. Nothing in this
kit prints `APP_SECRET_ENV` or its values; keep it that way if you add steps.

### GitLab CI

1. Copy `deploy/` to your repository and include the template from your
   `.gitlab-ci.yml`:

   ```yaml
   include:
     - local: deploy/ci/gitlab/deploy-scaleway.gitlab-ci.yml
   ```

2. Give the settings above as CI/CD variables (Settings > CI/CD >
   Variables). Protect the secret ones. Use the type "File" for
   `APP_SECRET_ENV`, `TLS_CERTIFICATE` and `TLS_PRIVATE_KEY`: GitLab cannot
   mask values with quotes or several lines.
3. A pipeline on the default branch builds the image and shows the plan.
   Start the job `scaleway:deploy` to apply it.

The jobs run in the GitLab environment named by `ENVIRONMENT` (default
`production`), so variables scoped to an environment work. The build job
needs a runner that allows Docker-in-Docker, as the shared runners of
gitlab.com do.

### State

The scripts keep the state in `STATE_BUCKET` under
`<APP_NAME>/<ENVIRONMENT>-<RUN_MODE>.tfstate`. It has no lock: the templates
run one deployment at a time per environment instead (`concurrency` on
GitHub, `resource_group` on GitLab). Do not run Terraform by hand on the same
state while a pipeline runs.

The deploy step plans again before it applies: a plan file would carry the
secrets from one job to the next.

## TLS and DNS

- **Certificate.** Give `tls_certificate` (with its chain) and
  `tls_private_key`. Without them the app answers with a self-signed
  certificate: browsers refuse it, a proxy such as Cloudflare in "Full" mode
  accepts it.
- **DNS.** With `cloudflare_zone` and `cloudflare_api_token`, Terraform
  creates the A record of the hostname in that zone, proxied by Cloudflare
  unless `cloudflare_proxied = false`. Without them, create the record
  yourself from the `public_ip` output. The address stays the same from one
  release to the next.

## Scheduled requests

For apps whose periodic tasks are HTTP endpoints. Each entry is a GET
request the deployment sends to the app, from inside, on a cron schedule in
UTC:

```json
{
  "daily-report": {
    "schedule": "0 7 * * *",
    "path": "/api/cron/daily-report",
    "bearer_env": "CRON_SECRET"
  }
}
```

`bearer_env` is optional: it names the entry of the secret environment
variables to send as `Authorization: Bearer <value>`. In `KUBERNETES` mode
the requests are sent by the image `curlimages/curl`.

## Changes and removal

- A new image tag, setting or certificate is a new `terraform apply`. In
  `DOCKER_VM` mode it recreates the instance; in `KUBERNETES` mode pods
  restart when the image or a variable changed.
- Changing `run_mode` in CI starts a second deployment with its own state,
  next to the first one. Move the DNS record, then destroy the first one.
  With `cloudflare_zone`, remove the record of the first deployment before
  you apply the second.
- `terraform destroy` removes everything a state created. No template runs
  it. In `KUBERNETES` mode the cluster is deleted with its load balancer.

## What has been tested

- `terraform validate` and `terraform test` (in `terraform/scaleway/tests`,
  every provider mocked) run on each pull request.
- The Kubernetes resources and the Traefik chart were applied on a local
  minikube cluster; the Compose and nginx files of the instance were run
  with Docker on a workstation.
- **Not yet applied on a real Scaleway account**, and the two CI templates
  have not run on GitHub or GitLab. Expect to adjust details on the first
  run, and please report them.

The CI templates pin Terraform 1.9.7, the version the code was tested with.
