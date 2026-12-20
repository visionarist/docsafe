locals {
  # Scaleway only upgrades by itself a cluster declared with a minor version (x.y).
  auto_upgrade = length(split(".", var.kubernetes_version)) == 2
}

resource "scaleway_vpc" "this" {
  name = var.name
}

resource "scaleway_vpc_private_network" "this" {
  name   = var.name
  vpc_id = scaleway_vpc.this.id
}

resource "scaleway_k8s_cluster" "this" {
  name               = var.name
  version            = var.kubernetes_version
  cni                = "cilium"
  private_network_id = scaleway_vpc_private_network.this.id
  # The app is stateless : on destroy, nothing in the cluster (load balancer
  # of the ingress controller, volumes) is worth keeping.
  delete_additional_resources = true

  auto_upgrade {
    enable                        = local.auto_upgrade
    maintenance_window_day        = "sunday"
    maintenance_window_start_hour = 2
  }
}

resource "scaleway_k8s_pool" "this" {
  cluster_id             = scaleway_k8s_cluster.this.id
  name                   = var.name
  zone                   = var.zone
  node_type              = var.node_type
  size                   = var.node_count
  autohealing            = true
  root_volume_size_in_gb = 40
}
