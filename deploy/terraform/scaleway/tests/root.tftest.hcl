# All providers are mocked : these tests never call Scaleway, a cluster or Cloudflare.
mock_provider "scaleway" {
  # The provider checks the shape of the identifiers it is given.
  mock_resource "scaleway_vpc_private_network" {
    defaults = {
      id = "fr-par/11111111-1111-1111-1111-111111111111"
    }
  }
}
mock_provider "cloudflare" {}
mock_provider "kubernetes" {}
mock_provider "helm" {}
mock_provider "tls" {}

variables {
  run_mode         = "DOCKER_VM"
  name             = "my-app"
  project_id       = "00000000-0000-0000-0000-000000000000"
  hostname         = "app.example.com"
  image_repository = "rg.fr-par.scw.cloud/example/my-app"
  image_tag        = "0123456789abcdef0123456789abcdef01234567"
  port             = 8080
  secret_env       = { CRON_TOKEN = "test-only-token" }
}

run "docker_vm_mode_has_no_kubernetes" {
  command = plan
  assert {
    condition     = length(module.vm) == 1 && length(module.cluster) == 0 && length(module.ingress) == 0 && length(module.app) == 0
    error_message = "DOCKER_VM must only create the VM."
  }
  assert {
    condition     = length(cloudflare_record.app) == 0
    error_message = "Without cloudflare_zone, DNS is left to the user."
  }
}

run "kubernetes_mode_has_no_vm" {
  command = plan
  variables {
    run_mode = "KUBERNETES"
  }
  assert {
    condition     = length(module.vm) == 0 && length(module.cluster) == 1 && length(module.ingress) == 1 && length(module.app) == 1
    error_message = "KUBERNETES must only create the cluster, its ingress controller and the app."
  }
}

run "cloudflare_record_of_a_subdomain" {
  command = apply
  variables {
    cloudflare_zone      = "example.com"
    cloudflare_api_token = "test-only"
  }
  assert {
    condition = (
      cloudflare_record.app[0].name == "app" &&
      cloudflare_record.app[0].type == "A" &&
      cloudflare_record.app[0].content == module.vm[0].ip &&
      cloudflare_record.app[0].proxied
    )
    error_message = "The record of the hostname must point to the VM, through the Cloudflare proxy by default."
  }
}

run "cloudflare_record_of_the_zone_itself" {
  command = apply
  variables {
    hostname             = "example.com"
    cloudflare_zone      = "example.com"
    cloudflare_api_token = "test-only"
    cloudflare_proxied   = false
  }
  assert {
    condition     = cloudflare_record.app[0].name == "@" && !cloudflare_record.app[0].proxied
    error_message = "A hostname equal to the zone is its apex record."
  }
}

run "cloudflare_record_points_to_the_load_balancer" {
  command = apply
  variables {
    run_mode             = "KUBERNETES"
    cloudflare_zone      = "example.com"
    cloudflare_api_token = "test-only"
  }
  # A mocked cluster has no kubeconfig to give to the kubernetes provider.
  override_module {
    target = module.cluster[0]
    outputs = {
      host                   = "https://cluster.example.com:6443"
      token                  = "test-only"
      cluster_ca_certificate = "test-only"
    }
  }
  override_module {
    target = module.ingress[0]
    outputs = {
      ip         = "203.0.113.10"
      class_name = "traefik"
    }
  }
  assert {
    condition     = cloudflare_record.app[0].content == "203.0.113.10" && output.public_ip == "203.0.113.10"
    error_message = "In KUBERNETES mode the hostname must point to the load balancer of the ingress controller."
  }
}

run "reject_unknown_run_mode" {
  command = plan
  variables {
    run_mode = "SERVERLESS"
  }
  expect_failures = [var.run_mode]
}

run "reject_hostname_with_scheme" {
  command = plan
  variables {
    hostname = "https://app.example.com"
  }
  expect_failures = [var.hostname]
}

run "reject_tag_in_image_repository" {
  command = plan
  variables {
    image_repository = "rg.fr-par.scw.cloud/example/my-app:LATEST"
  }
  expect_failures = [var.image_repository]
}

run "reject_partial_registry_credentials" {
  command = plan
  variables {
    registry_server = "rg.fr-par.scw.cloud"
  }
  expect_failures = [var.registry_password]
}

run "reject_invalid_environment_variable_name" {
  command = plan
  variables {
    env = { "MY-SETTING" = "1" }
  }
  expect_failures = [var.env]
}

run "reject_setting_both_plain_and_secret" {
  command = plan
  variables {
    env = { CRON_TOKEN = "again" }
  }
  expect_failures = [var.secret_env]
}

run "reject_schedule_that_is_not_cron" {
  command = plan
  variables {
    scheduled_requests = { report = { schedule = "@daily", path = "/report" } }
  }
  expect_failures = [var.scheduled_requests]
}

run "reject_scheduled_path_with_shell_characters" {
  command = plan
  variables {
    scheduled_requests = { report = { schedule = "0 7 * * *", path = "/report; reboot" } }
  }
  expect_failures = [var.scheduled_requests]
}

run "reject_bearer_that_is_not_a_secret" {
  command = plan
  variables {
    scheduled_requests = { report = { schedule = "0 7 * * *", path = "/report", bearer_env = "MISSING" } }
  }
  expect_failures = [var.scheduled_requests]
}

run "reject_certificate_without_key" {
  command = plan
  variables {
    tls_certificate = "test-only-certificate"
  }
  expect_failures = [var.tls_private_key]
}

run "reject_zone_of_another_region" {
  command = plan
  variables {
    zone = "nl-ams-1"
  }
  expect_failures = [var.zone]
}

run "reject_hostname_outside_the_cloudflare_zone" {
  command = plan
  variables {
    cloudflare_zone      = "example.org"
    cloudflare_api_token = "test-only"
  }
  expect_failures = [var.cloudflare_zone]
}

run "reject_cloudflare_zone_without_token" {
  command = plan
  variables {
    cloudflare_zone = "example.com"
  }
  expect_failures = [var.cloudflare_api_token]
}
