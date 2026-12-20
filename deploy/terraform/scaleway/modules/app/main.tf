locals {
  namespace   = kubernetes_namespace_v1.this.metadata[0].name
  labels      = { "app.kubernetes.io/name" = var.name }
  pull_secret = var.registry.server == "" ? [] : ["registry"]
  tls_secret  = var.tls_certificate == "" ? [] : ["tls"]
  # Its entry point is curl : the scheduled requests need nothing from the app image.
  request_image = "curlimages/curl:8.14.1"
}

resource "kubernetes_namespace_v1" "this" {
  metadata {
    name = var.name
  }
}

resource "kubernetes_secret_v1" "env" {
  metadata {
    name      = "env"
    namespace = local.namespace
  }
  data = var.secret_env
}

resource "kubernetes_secret_v1" "registry" {
  count = length(local.pull_secret)
  metadata {
    name      = local.pull_secret[0]
    namespace = local.namespace
  }
  type = "kubernetes.io/dockerconfigjson"
  data = {
    ".dockerconfigjson" = jsonencode({
      auths = {
        (var.registry.server) = {
          username = var.registry.username
          password = var.registry_password
          auth     = base64encode("${var.registry.username}:${var.registry_password}")
        }
      }
    })
  }
}

resource "kubernetes_secret_v1" "tls" {
  count = length(local.tls_secret)
  metadata {
    name      = local.tls_secret[0]
    namespace = local.namespace
  }
  type = "kubernetes.io/tls"
  data = {
    "tls.crt" = var.tls_certificate
    "tls.key" = var.tls_private_key
  }
}

# Terraform waits for the new pods to be ready. Until they are, the previous
# ones keep serving : a release that does not start fails the apply without
# taking the app down.
resource "kubernetes_deployment_v1" "app" {
  metadata {
    name      = var.name
    namespace = local.namespace
    labels    = local.labels
  }
  spec {
    replicas = var.replicas
    selector {
      match_labels = local.labels
    }
    template {
      metadata {
        labels = local.labels
        # Pods only read the Secret when they start : a new value must replace them.
        annotations = { "checksum/secret-env" = nonsensitive(sha256(jsonencode(var.secret_env))) }
      }
      spec {
        dynamic "image_pull_secrets" {
          for_each = local.pull_secret
          content {
            name = image_pull_secrets.value
          }
        }
        container {
          name  = "app"
          image = "${var.image_repository}:${var.image_tag}"
          port {
            name           = "http"
            container_port = var.port
          }
          dynamic "env" {
            for_each = var.env
            content {
              name = env.key
              # Kubernetes expands "$(NAME)" and reduces "$$" to "$" in a value :
              # doubling each "$" hands the app the value as it was written.
              value = replace(env.value, "$", "$$")
            }
          }
          env_from {
            secret_ref {
              name = kubernetes_secret_v1.env.metadata[0].name
            }
          }
          # Up to five minutes to start, then checked every ten seconds.
          startup_probe {
            http_get {
              path = var.health_path
              port = "http"
            }
            period_seconds    = 5
            failure_threshold = 60
          }
          readiness_probe {
            http_get {
              path = var.health_path
              port = "http"
            }
          }
          liveness_probe {
            http_get {
              path = var.health_path
              port = "http"
            }
            timeout_seconds = 5
          }
        }
      }
    }
  }
  timeouts {
    create = "10m"
    update = "10m"
  }
  depends_on = [kubernetes_secret_v1.registry]
}

resource "kubernetes_service_v1" "app" {
  metadata {
    name      = var.name
    namespace = local.namespace
  }
  spec {
    selector = local.labels
    port {
      name        = "http"
      port        = 80
      target_port = "http"
    }
  }
}

resource "kubernetes_ingress_v1" "app" {
  metadata {
    name      = var.name
    namespace = local.namespace
  }
  spec {
    ingress_class_name = var.ingress_class_name
    rule {
      host = var.hostname
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = kubernetes_service_v1.app.metadata[0].name
              port {
                name = "http"
              }
            }
          }
        }
      }
    }
    # Without a certificate the ingress controller answers with its own
    # self-signed one.
    dynamic "tls" {
      for_each = local.tls_secret
      content {
        hosts       = [var.hostname]
        secret_name = tls.value
      }
    }
  }
  depends_on = [kubernetes_secret_v1.tls]
}

resource "kubernetes_cron_job_v1" "request" {
  for_each = var.scheduled_requests
  metadata {
    name      = each.key
    namespace = local.namespace
  }
  spec {
    schedule                      = each.value.schedule
    timezone                      = "Etc/UTC"
    concurrency_policy            = "Forbid"
    successful_jobs_history_limit = 1
    failed_jobs_history_limit     = 3
    job_template {
      metadata {}
      spec {
        backoff_limit = 1
        template {
          metadata {}
          spec {
            restart_policy = "Never"
            container {
              name  = "request"
              image = local.request_image
              # Kubernetes replaces $(TOKEN) with the variable below.
              args = concat(
                ["--fail", "--silent", "--show-error", "--max-time", "120"],
                each.value.bearer_env == "" ? [] : ["--header", "Authorization: Bearer $(TOKEN)"],
                ["http://${kubernetes_service_v1.app.metadata[0].name}${each.value.path}"],
              )
              dynamic "env" {
                for_each = each.value.bearer_env == "" ? [] : [each.value.bearer_env]
                content {
                  name = "TOKEN"
                  value_from {
                    secret_key_ref {
                      name = kubernetes_secret_v1.env.metadata[0].name
                      key  = env.value
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
