variable "chart_version" {
  type        = string
  default     = "43.3.1"
  description = "Version of the traefik/traefik chart."
}

variable "service_type" {
  type        = string
  default     = "LoadBalancer"
  description = "LoadBalancer makes Scaleway create a load balancer with a public IP. NodePort is for clusters without one (minikube)."
  validation {
    condition     = contains(["LoadBalancer", "NodePort"], var.service_type)
    error_message = "service_type must be LoadBalancer or NodePort."
  }
}
