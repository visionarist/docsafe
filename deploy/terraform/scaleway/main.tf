# run_mode selects the infrastructure. Give each mode its own state : in a
# shared state, switching the mode destroys the other infrastructure in the
# same apply.
locals {
  kubernetes_count = var.run_mode == "KUBERNETES" ? 1 : 0
  vm_count         = var.run_mode == "DOCKER_VM" ? 1 : 0

  registry = {
    server   = var.registry_server
    username = var.registry_username
  }

  public_ip = var.run_mode == "KUBERNETES" ? module.ingress[0].ip : module.vm[0].ip
}

#-------------------------------#
#          KUBERNETES           #
#-------------------------------#

module "cluster" {
  source             = "./modules/cluster"
  count              = local.kubernetes_count
  name               = var.name
  zone               = var.zone
  kubernetes_version = var.kubernetes_version
  node_type          = var.node_type
  node_count         = var.node_count
}

module "ingress" {
  source = "./modules/ingress"
  count  = local.kubernetes_count
  # The API server only answers once a node pool exists.
  depends_on = [module.cluster]
}

module "app" {
  source = "./modules/app"
  count  = local.kubernetes_count
  # Nothing can run before the nodes and the ingress controller exist.
  depends_on = [module.ingress]

  name     = var.name
  hostname = var.hostname
  replicas = var.replicas

  image_repository  = var.image_repository
  image_tag         = var.image_tag
  registry          = local.registry
  registry_password = var.registry_password

  port               = var.port
  health_path        = var.health_path
  env                = var.env
  secret_env         = var.secret_env
  scheduled_requests = var.scheduled_requests

  ingress_class_name = module.ingress[0].class_name
  tls_certificate    = var.tls_certificate
  tls_private_key    = var.tls_private_key
}

#-------------------------------#
#           DOCKER_VM           #
#-------------------------------#

module "vm" {
  source       = "./modules/vm"
  count        = local.vm_count
  name         = var.name
  zone         = var.zone
  vm_type      = var.vm_type
  root_disk_gb = var.root_disk_gb
  hostname     = var.hostname

  image_repository  = var.image_repository
  image_tag         = var.image_tag
  registry          = local.registry
  registry_password = var.registry_password

  port               = var.port
  health_path        = var.health_path
  env                = var.env
  secret_env         = var.secret_env
  scheduled_requests = var.scheduled_requests

  tls_certificate = var.tls_certificate
  tls_private_key = var.tls_private_key
}

#-------------------------------#
#        DNS (optional)         #
#-------------------------------#

data "cloudflare_zone" "dns" {
  count = var.cloudflare_zone == "" ? 0 : 1
  name  = var.cloudflare_zone
}

resource "cloudflare_record" "app" {
  count   = var.cloudflare_zone == "" ? 0 : 1
  zone_id = data.cloudflare_zone.dns[0].id
  # Relative to the zone : "app" for app.example.com, "@" for the zone itself.
  name    = var.hostname == var.cloudflare_zone ? "@" : trimsuffix(var.hostname, ".${var.cloudflare_zone}")
  content = local.public_ip
  type    = "A"
  proxied = var.cloudflare_proxied
}
