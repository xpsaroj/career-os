.DEFAULT_GOAL := help

DEV := docker compose -f compose.yaml
PROD_ENV ?= .env.prod
PROD := docker compose --env-file "$(PROD_ENV)" -f compose.prod.yaml
SERVICE ?=

.PHONY: help up watch down restart build logs ps check test test-ui
.PHONY: prod-init prod-check prod-up prod-down prod-restart prod-build prod-logs prod-ps

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-z-]+:.*## / {printf "  make %-15s %s\n", $$1, $$2}' Makefile

up: ## Build and start development services in the background
	$(DEV) up -d --build --wait

watch: ## Start development with Compose Watch for Rust and dependency changes
	$(DEV) up --build --watch

down: ## Stop development and keep database and upload volumes
	$(DEV) down

restart: ## Restart development services, optionally with SERVICE=web
	$(DEV) restart $(SERVICE)

build: ## Build development images, optionally with SERVICE=server
	$(DEV) build $(SERVICE)

logs: ## Follow recent development logs, optionally with SERVICE=web
	$(DEV) logs --tail 100 -f $(SERVICE)

ps: ## Show development container status
	$(DEV) ps

check: ## Validate the development Compose file
	$(DEV) config --quiet

test: ## Run the isolated Docker test suite
	./scripts/test.sh

test-ui: ## Include Chromium in the isolated test suite
	./scripts/test.sh --ui

prod-init: ## Create the private production env file once
	@umask 077; set -C; cat deploy/prod.env.example > "$(PROD_ENV)"
	@echo "Fill in $(PROD_ENV) before running make prod-up."

prod-check: ## Validate production configuration without printing secrets
	$(PROD) config --quiet

prod-up: prod-check ## Build and start the home server API and Redis
	$(PROD) up -d --build --wait

prod-down: ## Stop the home server stack and keep external storage
	$(PROD) down

prod-restart: ## Restart production services, optionally with SERVICE=server
	$(PROD) restart $(SERVICE)

prod-build: ## Build the production API image
	$(PROD) build server

prod-logs: ## Follow production logs, optionally with SERVICE=server
	$(PROD) logs --tail 100 -f $(SERVICE)

prod-ps: ## Show production container status
	$(PROD) ps
