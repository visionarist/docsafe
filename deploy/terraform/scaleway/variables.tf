# Optional text settings use "" for "not set" : an unset CI variable arrives as
# an empty string, not as null.

variable "run_mode" {
  type        = string
  description = "KUBERNETES : Kapsule cluster, Traefik ingress controller and a Deployment. DOCKER_VM : one instance running the image with Docker Compose behind nginx."
  validation {
    condition     = contains(["KUBERNETES", "DOCKER_VM"], var.run_mode)
    error_message = "run_mode must be KUBERNETES or DOCKER_VM."
  }
}

variable "name" {
  type        = string
  description = "Name of the app : Scaleway resources and Kubernetes namespace. Each deployment of a project needs its own."
  validation {
    condition     = can(regex("^[a-z]([a-z0-9-]{0,30}[a-z0-9])?$", var.name))
    error_message = "name must be a DNS label : lowercase letters, digits and hyphens, 32 characters at most."
  }
}

#----------------------------#
#          SCALEWAY          #
#----------------------------#

variable "project_id" {
  type        = string
  description = "Scaleway project that receives the resources."
}

variable "region" {
  type    = string
  default = "fr-par"
}

variable "zone" {
  type    = string
  default = "fr-par-1"
  validation {
    condition     = startswith(var.zone, "${var.region}-")
    error_message = "zone must belong to region."
  }
}

#----------------------------#
#        APPLICATION         #
#----------------------------#

variable "hostname" {
  type        = string
  description = "Public host name of the app, without scheme."
  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}$", var.hostname))
    error_message = "hostname must be a lowercase DNS name such as app.example.com, without https:// and without path."
  }
}

variable "image_repository" {
  type        = string
  description = "Image to run, without tag : rg.fr-par.scw.cloud/my-namespace/my-app."
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9._:/-]*[a-z0-9]$", var.image_repository))
    error_message = "image_repository must be an image name without tag."
  }
}

variable "image_tag" {
  type        = string
  description = "Tag to run. In DOCKER_VM mode a new tag recreates the VM, which keeps its IP."
  validation {
    condition     = can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$", var.image_tag))
    error_message = "image_tag must be a valid image tag."
  }
}

variable "registry_server" {
  type        = string
  default     = ""
  description = "Registry host to log in to before pulling (rg.fr-par.scw.cloud, ghcr.io...). Leave empty for a public image."
}

variable "registry_username" {
  type        = string
  default     = ""
  description = "\"nologin\" for the Scaleway registry."
}

variable "registry_password" {
  type        = string
  sensitive   = true
  default     = ""
  description = "Pull credential. It is stored on the VM or in the cluster : use a key that can only read the registry."
  validation {
    condition     = (var.registry_server == "") == (var.registry_username == "") && (var.registry_server == "") == (var.registry_password == "")
    error_message = "Set registry_server, registry_username and registry_password together, or none of them."
  }
}

variable "port" {
  type        = number
  description = "Port the container listens on (plain HTTP)."
  validation {
    condition     = var.port >= 1 && var.port <= 65535 && floor(var.port) == var.port
    error_message = "port must be a TCP port."
  }
}

variable "health_path" {
  type        = string
  default     = "/"
  description = "Path the app answers with a 2xx status once it is ready, without authentication."
  validation {
    condition     = can(regex("^/[A-Za-z0-9/_.~-]*$", var.health_path))
    error_message = "health_path must be an absolute path without query string."
  }
}

variable "env" {
  type        = map(string)
  default     = {}
  description = "Environment variables of the container that are not secret."
  validation {
    condition     = alltrue([for name in keys(var.env) : can(regex("^[A-Za-z_][A-Za-z0-9_]*$", name))])
    error_message = "env names must be made of letters, digits and underscores."
  }
}

variable "secret_env" {
  type        = map(string)
  sensitive   = true
  default     = {}
  description = "Secret environment variables of the container. Stored in a Kubernetes Secret, or in a root-only file of the VM."
  validation {
    condition     = alltrue([for name in keys(var.secret_env) : can(regex("^[A-Za-z_][A-Za-z0-9_]*$", name))])
    error_message = "secret_env names must be made of letters, digits and underscores."
  }
  validation {
    condition     = length(setintersection(keys(var.env), keys(var.secret_env))) == 0
    error_message = "A name cannot be in both env and secret_env."
  }
}

variable "scheduled_requests" {
  type = map(object({
    schedule   = string
    path       = string
    bearer_env = optional(string, "")
  }))
  default     = {}
  description = "HTTP GET requests sent to the app on a schedule (cron syntax, UTC), for apps whose periodic tasks are HTTP endpoints. bearer_env names the secret_env entry to send as bearer token."
  validation {
    condition     = alltrue([for name in keys(var.scheduled_requests) : can(regex("^[a-z]([a-z0-9-]{0,30}[a-z0-9])?$", name))])
    error_message = "scheduled_requests names must be DNS labels of 32 characters at most."
  }
  validation {
    condition     = alltrue([for request in values(var.scheduled_requests) : can(regex("^([0-9*/,-]+ ){4}[0-9*/,-]+$", request.schedule))])
    error_message = "schedule must be five cron fields made of digits, *, /, comma and hyphen : \"0 7 * * *\"."
  }
  validation {
    condition     = alltrue([for request in values(var.scheduled_requests) : can(regex("^/[A-Za-z0-9/_.~-]*$", request.path))])
    error_message = "path must be an absolute path without query string."
  }
  validation {
    condition     = alltrue([for request in values(var.scheduled_requests) : request.bearer_env == "" || contains(keys(var.secret_env), request.bearer_env)])
    error_message = "bearer_env must name an entry of secret_env."
  }
}

#----------------------------#
#        TLS AND DNS         #
#----------------------------#

variable "tls_certificate" {
  type        = string
  default     = ""
  description = "Certificate of hostname (PEM, with its chain). Without it the app answers with a self-signed certificate : fine behind a proxy such as Cloudflare, not for browsers."
}

variable "tls_private_key" {
  type      = string
  sensitive = true
  default   = ""
  validation {
    condition     = (var.tls_certificate == "") == (var.tls_private_key == "")
    error_message = "Set tls_certificate and tls_private_key together, or neither."
  }
}

variable "cloudflare_zone" {
  type        = string
  default     = ""
  description = "Cloudflare zone (example.com) in which Terraform creates the A record of hostname. Leave empty to manage DNS yourself from the public_ip output."
  validation {
    condition     = var.cloudflare_zone == "" || var.hostname == var.cloudflare_zone || endswith(var.hostname, ".${var.cloudflare_zone}")
    error_message = "hostname must belong to cloudflare_zone."
  }
}

variable "cloudflare_api_token" {
  type        = string
  sensitive   = true
  default     = ""
  description = "Token allowed to edit the DNS records of cloudflare_zone."
  validation {
    condition     = var.cloudflare_zone == "" || var.cloudflare_api_token != ""
    error_message = "cloudflare_api_token is required with cloudflare_zone."
  }
}

variable "cloudflare_proxied" {
  type        = bool
  default     = true
  description = "Serve the record through the Cloudflare proxy, which gives browsers a valid certificate even without tls_certificate."
}

#----------------------------#
#      KUBERNETES MODE       #
#----------------------------#

variable "kubernetes_version" {
  type        = string
  default     = "1.35"
  description = "Kapsule version. A minor version (1.35) lets Scaleway apply patch upgrades on Sunday nights; a full version (1.35.3) pins it."
  validation {
    condition     = can(regex("^[0-9]+\\.[0-9]+(\\.[0-9]+)?$", var.kubernetes_version))
    error_message = "kubernetes_version must look like 1.35 or 1.35.3."
  }
}

variable "node_type" {
  type    = string
  default = "DEV1-M"
}

variable "node_count" {
  type    = number
  default = 1
  validation {
    condition     = var.node_count >= 1 && floor(var.node_count) == var.node_count
    error_message = "node_count must be a positive integer."
  }
}

variable "replicas" {
  type        = number
  default     = 1
  description = "Number of pods of the app."
  validation {
    condition     = var.replicas >= 1 && floor(var.replicas) == var.replicas
    error_message = "replicas must be a positive integer."
  }
}

#----------------------------#
#       DOCKER_VM MODE       #
#----------------------------#

variable "vm_type" {
  type    = string
  default = "DEV1-S"
}

variable "root_disk_gb" {
  type    = number
  default = 20
  validation {
    condition     = var.root_disk_gb >= 20 && floor(var.root_disk_gb) == var.root_disk_gb
    error_message = "Root disk must be an integer of at least 20 GB."
  }
}
