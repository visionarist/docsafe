# Values are validated by the root module variables.
variable "name" {
  type        = string
  description = "Namespace, Deployment and Service."
}

variable "hostname" {
  type = string
}

variable "replicas" {
  type = number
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

variable "ingress_class_name" {
  type = string
}

variable "tls_certificate" {
  type = string
}

variable "tls_private_key" {
  type      = string
  sensitive = true
}
