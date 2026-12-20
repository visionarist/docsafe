#!/usr/bin/env bash
# Builds the image of the app and pushes it. Settings, from the environment :
#   IMAGE_REPOSITORY        image name without tag ; its first segment is the registry
#   IMAGE_TAG               tag to push
#   DOCKER_CONTEXT          directory to build (default : .)
#   DOCKERFILE              default : <DOCKER_CONTEXT>/Dockerfile
#   APP_BUILD_ARGS          build arguments, as a JSON object (optional)
#   REGISTRY_PUSH_PASSWORD  credential allowed to push ; no login without it
#   REGISTRY_PUSH_USERNAME  its user name, required with the password
set -euo pipefail

image="${IMAGE_REPOSITORY:?}:${IMAGE_TAG:?}"
context="${DOCKER_CONTEXT:-.}"
build_args="${APP_BUILD_ARGS:-}"

# One --build-arg per entry. Values are separated by NUL bytes : they may hold
# spaces or newlines.
arguments=()
while IFS= read -r -d '' argument; do
  arguments+=(--build-arg "$argument")
done < <(jq -j 'to_entries[] | "\(.key)=\(.value)\u0000"' <<<"${build_args:-"{}"}")

if [ -n "${REGISTRY_PUSH_PASSWORD:-}" ]; then
  registry="${IMAGE_REPOSITORY%%/*}"
  # As for Docker : a first segment names a registry only with a dot or a port.
  if [[ "$registry" != *[.:]* && "$registry" != localhost ]]; then
    echo "IMAGE_REPOSITORY must start with the host of its registry (docker.io/... for Docker Hub)." >&2
    exit 1
  fi
  printf '%s' "$REGISTRY_PUSH_PASSWORD" |
    docker login "$registry" --username "${REGISTRY_PUSH_USERNAME:?}" --password-stdin
fi
docker build "$context" --file "${DOCKERFILE:-$context/Dockerfile}" --tag "$image" ${arguments[@]+"${arguments[@]}"}
docker push "$image"
