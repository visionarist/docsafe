# All providers are mocked : these tests never call a cluster.
mock_provider "kubernetes" {}

variables {
  name               = "my-app"
  hostname           = "app.example.com"
  replicas           = 2
  image_repository   = "rg.fr-par.scw.cloud/example/my-app"
  image_tag          = "0123456789abcdef0123456789abcdef01234567"
  registry           = { server = "", username = "" }
  registry_password  = ""
  port               = 8080
  health_path        = "/healthz"
  env                = { LOG_LEVEL = "info", PATTERN = "a$b $(LOG_LEVEL) $$" }
  secret_env         = { API_KEY = "test-only-key", CRON_TOKEN = "test-only-token" }
  scheduled_requests = {}
  ingress_class_name = "traefik"
  tls_certificate    = ""
  tls_private_key    = ""
}

run "public_image_without_certificate" {
  command = apply
  module {
    source = "./modules/app"
  }
  assert {
    condition     = length(kubernetes_secret_v1.registry) == 0 && length(kubernetes_secret_v1.tls) == 0 && length(kubernetes_cron_job_v1.request) == 0
    error_message = "A public image, no certificate and no schedule need nothing more."
  }
  assert {
    condition = (
      kubernetes_deployment_v1.app.spec[0].replicas == "2" &&
      kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].image == "rg.fr-par.scw.cloud/example/my-app:0123456789abcdef0123456789abcdef01234567" &&
      kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].port[0].container_port == 8080 &&
      length(kubernetes_deployment_v1.app.spec[0].template[0].spec[0].image_pull_secrets) == 0
    )
    error_message = "The Deployment must run the requested image, replicas and port."
  }
  assert {
    condition = (
      join(" ", [for env in kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].env : "${env.name}=${env.value}"]) == "LOG_LEVEL=info PATTERN=a$$b $$(LOG_LEVEL) $$$$" &&
      kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].env_from[0].secret_ref[0].name == kubernetes_secret_v1.env.metadata[0].name &&
      nonsensitive(kubernetes_secret_v1.env.data) == tomap({ API_KEY = "test-only-key", CRON_TOKEN = "test-only-token" })
    )
    error_message = "Plain settings go in the pod, each dollar sign doubled against the expansion Kubernetes does ; secret ones go in a Secret the pod reads."
  }
  assert {
    condition = alltrue([
      for probe in [
        kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].startup_probe[0],
        kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].readiness_probe[0],
        kubernetes_deployment_v1.app.spec[0].template[0].spec[0].container[0].liveness_probe[0],
      ] : probe.http_get[0].path == "/healthz" && probe.http_get[0].port == "http"
    ])
    error_message = "Every probe must call the health path."
  }
  assert {
    condition = (
      kubernetes_ingress_v1.app.spec[0].ingress_class_name == "traefik" &&
      kubernetes_ingress_v1.app.spec[0].rule[0].host == "app.example.com" &&
      kubernetes_ingress_v1.app.spec[0].rule[0].http[0].path[0].backend[0].service[0].name == kubernetes_service_v1.app.metadata[0].name &&
      length(kubernetes_ingress_v1.app.spec[0].tls) == 0 &&
      kubernetes_service_v1.app.spec[0].selector == kubernetes_deployment_v1.app.spec[0].template[0].metadata[0].labels
    )
    error_message = "The Ingress must route the hostname to the pods."
  }
}

run "new_secret_restarts_the_pods" {
  command = apply
  module {
    source = "./modules/app"
  }
  variables {
    secret_env = { API_KEY = "test-only-other-key", CRON_TOKEN = "test-only-token" }
  }
  assert {
    condition     = kubernetes_deployment_v1.app.spec[0].template[0].metadata[0].annotations["checksum/secret-env"] != run.public_image_without_certificate.checksum
    error_message = "Pods must be replaced when a secret changes."
  }
}

run "private_image_certificate_and_schedule" {
  command = apply
  module {
    source = "./modules/app"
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
    condition = (
      kubernetes_secret_v1.registry[0].type == "kubernetes.io/dockerconfigjson" &&
      jsondecode(nonsensitive(kubernetes_secret_v1.registry[0].data[".dockerconfigjson"])).auths["rg.fr-par.scw.cloud"].auth == base64encode("nologin:test-only-registry") &&
      kubernetes_deployment_v1.app.spec[0].template[0].spec[0].image_pull_secrets[0].name == kubernetes_secret_v1.registry[0].metadata[0].name
    )
    error_message = "A private image needs a pull secret, used by the pods."
  }
  assert {
    condition = (
      kubernetes_secret_v1.tls[0].type == "kubernetes.io/tls" &&
      nonsensitive(kubernetes_secret_v1.tls[0].data["tls.crt"]) == "test-only-certificate" &&
      kubernetes_ingress_v1.app.spec[0].tls[0].secret_name == kubernetes_secret_v1.tls[0].metadata[0].name &&
      one(kubernetes_ingress_v1.app.spec[0].tls[0].hosts) == "app.example.com"
    )
    error_message = "A provided certificate must be the one the Ingress serves."
  }
  assert {
    condition = (
      kubernetes_cron_job_v1.request["report"].spec[0].schedule == "0 7 * * *" &&
      kubernetes_cron_job_v1.request["report"].spec[0].job_template[0].spec[0].template[0].spec[0].container[0].args == tolist(["--fail", "--silent", "--show-error", "--max-time", "120", "--header", "Authorization: Bearer $(TOKEN)", "http://my-app/api/cron/report"]) &&
      kubernetes_cron_job_v1.request["report"].spec[0].job_template[0].spec[0].template[0].spec[0].container[0].env[0].name == "TOKEN" &&
      kubernetes_cron_job_v1.request["report"].spec[0].job_template[0].spec[0].template[0].spec[0].container[0].env[0].value_from[0].secret_key_ref[0].key == "CRON_TOKEN"
    )
    error_message = "A scheduled request must call the app with its token, read from the Secret."
  }
  assert {
    condition = (
      kubernetes_cron_job_v1.request["ping"].spec[0].job_template[0].spec[0].template[0].spec[0].container[0].args == tolist(["--fail", "--silent", "--show-error", "--max-time", "120", "http://my-app/ping"]) &&
      length(kubernetes_cron_job_v1.request["ping"].spec[0].job_template[0].spec[0].template[0].spec[0].container[0].env) == 0
    )
    error_message = "A request without token sends none."
  }
}
