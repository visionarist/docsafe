# Credentials are read from the environment (SCW_ACCESS_KEY, SCW_SECRET_KEY) :
# they never go through a Terraform variable, so they stay out of the state.
provider "scaleway" {
  region     = var.region
  zone       = var.zone
  project_id = var.project_id
}

# Only used when cloudflare_zone is set. The provider refuses to start without
# a token, even when it manages nothing : it then gets a placeholder that is
# never sent anywhere.
provider "cloudflare" {
  api_token = var.cloudflare_api_token != "" ? var.cloudflare_api_token : "0000000000000000000000000000000000000000"
}

# Left unconfigured in DOCKER_VM mode : no resource uses these providers then.
# Each output is referenced on its own : module.cluster as a whole would depend
# on these providers (cycle).
provider "kubernetes" {
  host                   = local.kubernetes_count == 1 ? module.cluster[0].host : null
  token                  = local.kubernetes_count == 1 ? module.cluster[0].token : null
  cluster_ca_certificate = local.kubernetes_count == 1 ? module.cluster[0].cluster_ca_certificate : null
}

provider "helm" {
  kubernetes {
    host                   = local.kubernetes_count == 1 ? module.cluster[0].host : null
    token                  = local.kubernetes_count == 1 ? module.cluster[0].token : null
    cluster_ca_certificate = local.kubernetes_count == 1 ? module.cluster[0].cluster_ca_certificate : null
  }
}
