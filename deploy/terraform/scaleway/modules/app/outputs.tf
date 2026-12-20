output "checksum" {
  description = "Changes with the secret settings : the pods are replaced when it does."
  value       = kubernetes_deployment_v1.app.spec[0].template[0].metadata[0].annotations["checksum/secret-env"]
}
