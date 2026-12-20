#!/usr/bin/env bash
# Runs once, at the first boot of a freshly created VM (cloud-init runcmd).
# Arguments : registry host and user name, when the image is private.
set -euo pipefail
# Nobody can log in to the VM: the Scaleway console is where this output is read.
if [ -w /dev/console ]; then
  exec > >(tee /dev/console) 2>&1
fi
# The metadata service serves the secrets of this VM: never start containers that can reach it.
iptables -w -t raw -C PREROUTING -d 169.254.42.42 -j DROP
cd /opt/app
compose=(docker compose -p app -f compose.json)
if [ -f registry-password ]; then
  docker login "${1:?registry host}" -u "${2:?registry user name}" --password-stdin < registry-password
fi
"${compose[@]}" config --quiet
for attempt in 1 2 3; do
  if "${compose[@]}" pull --quiet; then
    break
  fi
  if [ "$attempt" = 3 ]; then
    echo 'app: image pull failed.' >&2
    exit 1
  fi
  sleep 20
done
if "${compose[@]}" up -d --wait --wait-timeout 300; then
  "${compose[@]}" ps --all
  echo 'app: started.'
else
  echo 'app: health checks failed.' >&2
  "${compose[@]}" ps --all
  "${compose[@]}" logs --tail 50 app
  exit 1
fi
