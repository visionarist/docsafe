output "ip" {
  description = "Public address of the load balancer; null with a NodePort service."
  value       = try(data.kubernetes_service_v1.traefik.status[0].load_balancer[0].ingress[0].ip, null)
}

output "class_name" {
  description = "IngressClass created by the chart."
  value       = local.name
  # Not before the controller is there to serve the Ingress.
  depends_on = [helm_release.traefik]
}
