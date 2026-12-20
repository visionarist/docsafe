# Values are validated by the root module variables.
variable "name" {
  type = string
}

variable "zone" {
  type        = string
  description = "Zone of the VM, its IP and its security group."
}

variable "vm_type" {
  type = string
}

variable "root_disk_gb" {
  type = number
}

variable "hostname" {
  type = string
}

variable "image_repository" {
  type = string
}

variable "image_tag" {
  type = string
}

variable "registry" {
  type = object({
    server   = string
    username = string
  })
}

variable "registry_password" {
  type      = string
  sensitive = true
}

variable "port" {
  type = number
}

variable "health_path" {
  type = string
}

variable "env" {
  type = map(string)
}

variable "secret_env" {
  type      = map(string)
  sensitive = true
}

variable "scheduled_requests" {
  type = map(object({
    schedule   = string
    path       = string
    bearer_env = string
  }))
}

variable "tls_certificate" {
  type        = string
  description = "Certificate of hostname (PEM); self-signed when empty."
}

variable "tls_private_key" {
  type      = string
  sensitive = true
}
