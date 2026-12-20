output "host" {
  description = "URL of the API server."
  value       = scaleway_k8s_cluster.this.apiserver_url
}

output "token" {
  value     = scaleway_k8s_cluster.this.kubeconfig[0].token
  sensitive = true
}

output "cluster_ca_certificate" {
  value     = base64decode(scaleway_k8s_cluster.this.kubeconfig[0].cluster_ca_certificate)
  sensitive = true
}
