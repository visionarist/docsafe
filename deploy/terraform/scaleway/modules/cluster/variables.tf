# Values are validated by the root module variables.
variable "name" {
  type = string
}

variable "zone" {
  type        = string
  description = "Zone of the node pool."
}

variable "kubernetes_version" {
  type = string
}

variable "node_type" {
  type = string
}

variable "node_count" {
  type = number
}
