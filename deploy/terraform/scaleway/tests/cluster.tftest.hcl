# All providers are mocked : these tests never call Scaleway.
mock_provider "scaleway" {}

variables {
  name       = "my-app"
  zone       = "fr-par-1"
  node_type  = "DEV1-M"
  node_count = 1
}

run "cluster_follows_patch_upgrades_of_a_minor_version" {
  command = plan
  module {
    source = "./modules/cluster"
  }
  variables {
    kubernetes_version = "1.35"
  }
  assert {
    condition     = scaleway_k8s_cluster.this.auto_upgrade[0].enable
    error_message = "A minor version must let Scaleway apply patch upgrades."
  }
}

run "cluster_pinned_to_a_full_version" {
  command = plan
  module {
    source = "./modules/cluster"
  }
  variables {
    kubernetes_version = "1.35.3"
  }
  assert {
    condition     = !scaleway_k8s_cluster.this.auto_upgrade[0].enable
    error_message = "A full version must stay pinned."
  }
}
