output "ip" {
  value = scaleway_instance_ip.web.address
  # A DNS record must not point here before the VM exists.
  depends_on = [scaleway_instance_server.web]
}

output "release" {
  description = "Changes with anything the VM receives at creation : the VM is recreated when it does."
  value       = terraform_data.release.output
}
