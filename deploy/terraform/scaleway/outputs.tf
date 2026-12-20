output "public_ip" {
  description = "Address the DNS record of the hostname must point to : the load balancer of the ingress controller, or the VM."
  value       = local.public_ip
}

output "url" {
  value = "https://${var.hostname}"
}

output "health_path" {
  value = var.health_path
}
