#!/usr/bin/env bash
# Waits until the app answers on its health path. Usage : verify.sh <public IP>
#   APP_HOSTNAME     host name of the app
#   APP_HEALTH_PATH  default : /
set -euo pipefail

ip="${1:?public IP of the deployment}"
url="https://${APP_HOSTNAME:?}${APP_HEALTH_PATH:-/}"

# --resolve : asks this deployment, even when DNS does not point to it yet.
# --insecure : without a certificate of yours, the deployment serves a self-signed one.
# A new VM installs Docker and pulls the image before it answers : up to 15 minutes.
for attempt in $(seq 1 90); do
  if curl --fail --silent --show-error --insecure --output /dev/null --max-time 10 \
    --resolve "${APP_HOSTNAME}:443:${ip}" "$url" 2>/dev/null; then
    echo "$url answers on $ip."
    exit 0
  fi
  echo "Waiting for $url on $ip ($attempt/90)."
  sleep 10
done
echo "$url does not answer on $ip." >&2
exit 1
