# Traefik : ingress-nginx, the usual choice, is retired since March 2026 and no
# longer receives security fixes.
locals {
  name = "traefik"
}

resource "helm_release" "traefik" {
  name             = local.name
  namespace        = local.name
  create_namespace = true
  repository       = "https://traefik.github.io/charts"
  chart            = "traefik"
  version          = var.chart_version
  # Waits for the load balancer to get its address.
  timeout = 600
  values = [yamlencode({
    service = { spec = { type = var.service_type } }
    ports = {
      web = {
        http = { redirections = { entryPoint = { to = "websecure", scheme = "https", permanent = true } } }
      }
    }
  })]
}

data "kubernetes_service_v1" "traefik" {
  metadata {
    name      = local.name
    namespace = local.name
  }
  depends_on = [helm_release.traefik]
}
