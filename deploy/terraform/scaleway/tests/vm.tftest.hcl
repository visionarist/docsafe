# All providers are mocked : these tests never call Scaleway.
mock_provider "scaleway" {}
mock_provider "tls" {}

variables {
  name               = "my-app"
  zone               = "fr-par-1"
  vm_type            = "DEV1-S"
  root_disk_gb       = 20
  hostname           = "app.example.com"
  image_repository   = "rg.fr-par.scw.cloud/example/my-app"
  image_tag          = "0123456789abcdef0123456789abcdef01234567"
  registry           = { server = "", username = "" }
  registry_password  = ""
  port               = 8080
  health_path        = "/healthz"
  env                = { LOG_LEVEL = "info" }
  secret_env         = { API_KEY = "test-only-$key", CRON_TOKEN = "test-only-token" }
  scheduled_requests = {}
  tls_certificate    = ""
  tls_private_key    = ""
}

run "public_image_without_certificate" {
  command = apply
  module {
    source = "./modules/vm"
  }
  assert {
    condition = (
      scaleway_instance_security_group.web.inbound_default_policy == "drop" &&
      join(",", sort([for rule in scaleway_instance_security_group.web.inbound_rule : "${rule.protocol}/${rule.port}"])) == "TCP/443,TCP/80"
    )
    error_message = "Only HTTP and HTTPS may reach the VM : it has no SSH."
  }
  assert {
    condition = (
      yamldecode(nonsensitive(local.cloud_init)).ssh_pwauth == false &&
      !can(yamldecode(nonsensitive(local.cloud_init)).users) &&
      strcontains(file("${path.module}/block-container-metadata.service"), "-d 169.254.42.42 -j DROP") &&
      strcontains(file("${path.module}/start.sh"), "iptables -w -t raw -C PREROUTING -d 169.254.42.42 -j DROP")
    )
    error_message = "Nobody logs in to the VM, and containers must not reach the metadata service, which serves the secrets."
  }
  assert {
    condition = nonsensitive(local.compose.services.app) == {
      image       = "rg.fr-par.scw.cloud/example/my-app:0123456789abcdef0123456789abcdef01234567"
      restart     = "unless-stopped"
      environment = { LOG_LEVEL = "info", API_KEY = "test-only-$$key", CRON_TOKEN = "test-only-token" }
      ports       = ["127.0.0.1:8000:8080"]
      logging     = local.logging
    }
    error_message = "The app must run the requested image with every setting, dollars escaped for Compose, and stay unreachable from outside except through the proxy."
  }
  assert {
    condition = (
      strcontains(local.compose.services.proxy.healthcheck.test[1], "http://app:8080/healthz") &&
      strcontains(one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file.content if file.path == "/opt/app/nginx.conf"]), "proxy_pass http://app:8080;") &&
      strcontains(one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file.content if file.path == "/opt/app/nginx.conf"]), "server_name app.example.com;")
    )
    error_message = "The proxy must serve the hostname, forward to the port of the app and check its health path."
  }
  assert {
    condition     = length(tls_self_signed_cert.web) == 1 && one(tls_self_signed_cert.web[0].dns_names) == "app.example.com"
    error_message = "Without a certificate the VM generates one for the hostname."
  }
  assert {
    condition = (
      yamldecode(nonsensitive(local.cloud_init)).runcmd[1] == ["bash", "/usr/local/sbin/start-app"] &&
      length([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file if file.path == "/opt/app/registry-password" || startswith(file.path, "/etc/cron.d/")]) == 0
    )
    error_message = "A public image and no schedule need no login and no cron file."
  }
  assert {
    condition     = alltrue([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file.permissions == "0600" if contains(["/opt/app/compose.json", "/opt/app/tls/private-key.pem"], file.path)])
    error_message = "Files holding secrets must be readable by root only."
  }
}

run "private_image_certificate_and_schedule" {
  command = apply
  module {
    source = "./modules/vm"
  }
  variables {
    registry          = { server = "rg.fr-par.scw.cloud", username = "nologin" }
    registry_password = "test-only-registry"
    tls_certificate   = "test-only-certificate"
    tls_private_key   = "test-only-key"
    scheduled_requests = {
      report = { schedule = "0 7 * * *", path = "/api/cron/report", bearer_env = "CRON_TOKEN" }
      ping   = { schedule = "*/5 * * * *", path = "/ping", bearer_env = "" }
    }
  }
  assert {
    condition     = length(tls_self_signed_cert.web) == 0 && length(tls_private_key.web) == 0
    error_message = "A provided certificate replaces the generated one."
  }
  assert {
    condition     = one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file.content if file.path == "/opt/app/tls/certificate.pem"]) == "test-only-certificate"
    error_message = "The VM must receive the provided certificate."
  }
  assert {
    condition = (
      yamldecode(nonsensitive(local.cloud_init)).runcmd[1] == ["bash", "/usr/local/sbin/start-app", "rg.fr-par.scw.cloud", "nologin"] &&
      one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file if file.path == "/opt/app/registry-password"]) == { path = "/opt/app/registry-password", permissions = "0600", content = "test-only-registry" }
    )
    error_message = "A private image needs a registry login, with a password only root can read."
  }
  assert {
    condition = one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file if file.path == "/etc/cron.d/app-scheduled-requests"]) == {
      path        = "/etc/cron.d/app-scheduled-requests"
      permissions = "0644"
      content     = <<-CRON
        */5 * * * * root curl --fail --silent --show-error --max-time 120 --output /dev/null http://127.0.0.1:8000/ping 2>&1 | logger -t ping
        0 7 * * * root curl --fail --silent --show-error --max-time 120 --output /dev/null --header @/opt/app/cron/report.header http://127.0.0.1:8000/api/cron/report 2>&1 | logger -t report
      CRON
    }
    error_message = "Each scheduled request needs its cron line, without any secret in it."
  }
  assert {
    condition     = one([for file in yamldecode(nonsensitive(local.cloud_init)).write_files : file if file.path == "/opt/app/cron/report.header"]) == { path = "/opt/app/cron/report.header", permissions = "0600", content = "Authorization: Bearer test-only-token" }
    error_message = "The token of a scheduled request must be in a file only root can read."
  }
  assert {
    condition     = yamldecode(nonsensitive(local.cloud_init)).timezone == "Etc/UTC"
    error_message = "Schedules are in UTC."
  }
}

run "new_image_recreates_the_vm" {
  command = apply
  module {
    source = "./modules/vm"
  }
  variables {
    image_tag = "next"
  }
  assert {
    condition     = terraform_data.release.output != run.public_image_without_certificate.release
    error_message = "cloud-init only runs at first boot : a new image must recreate the VM."
  }
}
