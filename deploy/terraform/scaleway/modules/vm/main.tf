locals {
  directory = "/opt/app"

  self_signed     = var.tls_certificate == ""
  tls_certificate = local.self_signed ? tls_self_signed_cert.web[0].cert_pem : var.tls_certificate
  tls_private_key = local.self_signed ? tls_private_key.web[0].private_key_pem : var.tls_private_key

  private_image = var.registry.server != ""
  # The scheduled requests, which the VM itself sends, reach the app on this
  # loopback port : the port of the app may be one the proxy publishes (80).
  local_port = 8000
  app_url    = "http://127.0.0.1:${local.local_port}"

  logging = {
    driver  = "json-file"
    options = { max-size = "10m", max-file = "3" }
  }
  # The app is stateless : the VM mounts no data volume.
  compose = {
    services = {
      app = {
        image   = "${var.image_repository}:${var.image_tag}"
        restart = "unless-stopped"
        # Compose interpolates dollars even in JSON strings : escape every literal dollar.
        environment = { for name, value in merge(var.env, var.secret_env) : name => replace(value, "$", "$$") }
        ports       = ["127.0.0.1:${local.local_port}:${var.port}"]
        logging     = local.logging
      }
      proxy = {
        image      = "nginx:stable-alpine"
        restart    = "unless-stopped"
        ports      = ["80:80", "443:443"]
        volumes    = ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro", "./tls:/etc/nginx/tls:ro"]
        logging    = local.logging
        depends_on = ["app"]
        # The app image may hold no HTTP client : the proxy checks both itself
        # and the app.
        healthcheck = {
          test         = ["CMD-SHELL", "wget -q -O /dev/null http://127.0.0.1:8080/healthz && wget -q -O /dev/null http://app:${var.port}${var.health_path}"]
          interval     = "10s"
          timeout      = "5s"
          retries      = 6
          start_period = "60s"
        }
      }
    }
  }

  # One line per request in /etc/cron.d. The bearer token stays in a file only
  # root can read, never on a command line.
  cron = join("", [for name, request in var.scheduled_requests : join(" ", concat(
    [request.schedule, "root", "curl", "--fail", "--silent", "--show-error", "--max-time", "120", "--output", "/dev/null"],
    request.bearer_env == "" ? [] : ["--header", "@${local.directory}/cron/${name}.header"],
    ["${local.app_url}${request.path}", "2>&1", "|", "logger", "-t", "${name}\n"],
  ))])

  files = concat(
    [
      {
        path        = "/usr/local/sbin/install-docker"
        permissions = "0755"
        content     = file("${path.module}/install-docker.sh")
      },
      {
        path        = "/etc/systemd/system/block-container-metadata.service"
        permissions = "0644"
        content     = file("${path.module}/block-container-metadata.service")
      },
      {
        path        = "/usr/local/sbin/start-app"
        permissions = "0755"
        content     = file("${path.module}/start.sh")
      },
      {
        path        = "${local.directory}/compose.json"
        permissions = "0600"
        content     = jsonencode(local.compose)
      },
      {
        path        = "${local.directory}/nginx.conf"
        permissions = "0644"
        content     = replace(replace(file("${path.module}/nginx.conf"), "APP_HOSTNAME", var.hostname), "APP_PORT", var.port)
      },
      {
        path        = "${local.directory}/tls/certificate.pem"
        permissions = "0600"
        content     = local.tls_certificate
      },
      {
        path        = "${local.directory}/tls/private-key.pem"
        permissions = "0600"
        content     = local.tls_private_key
      },
    ],
    local.private_image ? [
      {
        path        = "${local.directory}/registry-password"
        permissions = "0600"
        content     = var.registry_password
      },
    ] : [],
    [for name, request in var.scheduled_requests :
      {
        path        = "${local.directory}/cron/${name}.header"
        permissions = "0600"
        content     = "Authorization: Bearer ${var.secret_env[request.bearer_env]}"
      } if request.bearer_env != ""
    ],
    local.cron == "" ? [] : [
      {
        # cron ignores file names with a dot.
        path        = "/etc/cron.d/app-scheduled-requests"
        permissions = "0644"
        content     = local.cron
      },
    ],
  )

  # No SSH : the VM receives everything at creation and starts the app by itself.
  cloud_init = "#cloud-config\n${yamlencode({
    ssh_pwauth = false
    # The schedules of the requests are in UTC.
    timezone    = "Etc/UTC"
    write_files = local.files
    runcmd = [
      ["bash", "/usr/local/sbin/install-docker"],
      concat(["bash", "/usr/local/sbin/start-app"], local.private_image ? [var.registry.server, var.registry.username] : []),
    ]
  })}"
}

# Without a certificate the VM serves a self-signed one : enough behind a proxy
# such as Cloudflare ("Full" mode), not for browsers.
resource "tls_private_key" "web" {
  count       = local.self_signed ? 1 : 0
  algorithm   = "ECDSA"
  ecdsa_curve = "P256"
}

resource "tls_self_signed_cert" "web" {
  count                 = local.self_signed ? 1 : 0
  private_key_pem       = tls_private_key.web[0].private_key_pem
  validity_period_hours = 87600
  allowed_uses          = ["digital_signature", "key_encipherment", "server_auth"]
  dns_names             = [var.hostname]
  subject {
    common_name = var.hostname
  }
}

resource "scaleway_instance_ip" "web" {
  type = "routed_ipv4"
  zone = var.zone
}

resource "scaleway_instance_security_group" "web" {
  name                    = var.name
  zone                    = var.zone
  inbound_default_policy  = "drop"
  outbound_default_policy = "accept"
  stateful                = true
  inbound_rule {
    action   = "accept"
    protocol = "TCP"
    port     = 80
    ip_range = "0.0.0.0/0"
  }
  inbound_rule {
    action   = "accept"
    protocol = "TCP"
    port     = 443
    ip_range = "0.0.0.0/0"
  }
}

# Scaleway updates user_data in place and cloud-init only runs at first boot :
# a new image, setting or certificate must recreate the VM to be applied.
resource "terraform_data" "release" {
  input = nonsensitive(sha256(local.cloud_init))
}

resource "scaleway_instance_server" "web" {
  name              = var.name
  zone              = var.zone
  type              = var.vm_type
  image             = "ubuntu_noble"
  ip_id             = scaleway_instance_ip.web.id
  security_group_id = scaleway_instance_security_group.web.id
  tags              = [var.name, "docker"]
  root_volume {
    size_in_gb  = var.root_disk_gb
    volume_type = "sbs_volume"
    # The VM is stateless : keeping the volume would leave one orphan per release.
    delete_on_termination = true
  }
  user_data = {
    cloud-init = local.cloud_init
  }
  lifecycle {
    replace_triggered_by = [terraform_data.release]
  }
}
