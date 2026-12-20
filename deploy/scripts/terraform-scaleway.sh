#!/usr/bin/env bash
# Runs deploy/terraform/scaleway from the settings of a CI system, the same way
# on all of them. Usage : terraform-scaleway.sh plan|apply
# deploy/README.md lists the settings.
set -euo pipefail

action="${1:?plan or apply}"
scripts="$(cd "$(dirname "$0")" && pwd)"
cd "$scripts/../terraform/scaleway"
# The files written below hold secrets.
umask 077

: "${RUN_MODE:?}" "${APP_NAME:?}" "${APP_HOSTNAME:?}" "${APP_PORT:?}" "${IMAGE_REPOSITORY:?}" "${IMAGE_TAG:?}"
: "${SCW_ACCESS_KEY:?}" "${SCW_SECRET_KEY:?}" "${SCW_PROJECT_ID:?}" "${STATE_BUCKET:?}"

# A multi-line setting holds its value or, where the CI system stores such
# values as files (GitLab "File" variables), the path of the file.
setting() {
  local value="${!1:-}"
  if [[ "$value" == /* && -f "$value" ]]; then
    cat "$value"
  else
    printf '%s' "$value"
  fi
}

# Settings go to Terraform in a JSON variables file, not in TF_VAR_ variables :
# Terraform reads a TF_VAR_ map as an expression, where a "${" or "%{" in a
# secret is a template. An empty setting leaves the variable to its default.
variables='{}'
add_variable() { # <terraform variable> <setting> [json]
  local value filter='. + {($name): env.VALUE}'
  value="$(setting "$2")"
  if [ -z "$value" ]; then
    return
  fi
  if [ "${3:-}" = json ]; then
    filter='(env.VALUE | fromjson) as $value | if ($value | type) == "object" then . + {($name): $value} else error("not an object") end'
  fi
  # jq quotes the text it cannot parse : its message stays out of the log.
  if ! variables="$(VALUE="$value" jq --arg name "$1" "$filter" <<<"$variables" 2>/dev/null)"; then
    echo "$2 is not a JSON object." >&2
    exit 1
  fi
}

add_variable run_mode RUN_MODE
add_variable name APP_NAME
add_variable project_id SCW_PROJECT_ID
add_variable region SCW_REGION
add_variable zone SCW_ZONE
add_variable hostname APP_HOSTNAME
add_variable image_repository IMAGE_REPOSITORY
add_variable image_tag IMAGE_TAG
add_variable port APP_PORT
add_variable health_path APP_HEALTH_PATH
add_variable env APP_ENV json
add_variable secret_env APP_SECRET_ENV json
add_variable scheduled_requests APP_SCHEDULED_REQUESTS json
add_variable tls_certificate TLS_CERTIFICATE
add_variable tls_private_key TLS_PRIVATE_KEY
add_variable cloudflare_zone CLOUDFLARE_ZONE
add_variable cloudflare_api_token CLOUDFLARE_API_TOKEN
# A private image : the deployment logs in to the registry of the image.
if [ -n "${REGISTRY_PULL_PASSWORD:-}" ]; then
  REGISTRY_SERVER="${IMAGE_REPOSITORY%%/*}"
  # As for Docker : a first segment names a registry only with a dot or a port.
  if [[ "$REGISTRY_SERVER" != *[.:]* && "$REGISTRY_SERVER" != localhost ]]; then
    echo "IMAGE_REPOSITORY must start with the host of its registry (docker.io/... for Docker Hub)." >&2
    exit 1
  fi
  : "${REGISTRY_PULL_USERNAME:=nologin}"
  add_variable registry_server REGISTRY_SERVER
  add_variable registry_username REGISTRY_PULL_USERNAME
  add_variable registry_password REGISTRY_PULL_PASSWORD
fi
printf '%s\n' "$variables" > ci-settings.auto.tfvars.json
# Any other variable of variables.tf (sizes, versions...), in tfvars syntax.
setting TERRAFORM_VARS > ci.auto.tfvars

# State in Scaleway Object Storage : one file per app, environment and mode.
region="${SCW_REGION:-fr-par}"
export AWS_ACCESS_KEY_ID="$SCW_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$SCW_SECRET_KEY"
export AWS_ENDPOINT_URL_S3="https://s3.${region}.scw.cloud"
cp backend.tf.example backend.tf
terraform init -input=false \
  -backend-config="bucket=${STATE_BUCKET}" \
  -backend-config="key=${APP_NAME}/${ENVIRONMENT:-production}-${RUN_MODE}.tfstate" \
  -backend-config="region=${region}"

case "$action" in
  plan)
    terraform plan -input=false
    ;;
  apply)
    terraform apply -input=false -auto-approve
    APP_HEALTH_PATH="$(terraform output -raw health_path)" bash "$scripts/verify.sh" "$(terraform output -raw public_ip)"
    ;;
  *)
    echo "Usage : $0 plan|apply" >&2
    exit 1
    ;;
esac
