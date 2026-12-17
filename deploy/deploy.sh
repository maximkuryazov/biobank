#!/bin/bash
set -e

PROJECT_NAME="biobank-monorepo"
COMPOSE_FILE="compose.yml"
NETWORK_NAME="biobank-network"
DB_CONTAINER="biobank-db"
API_CONTAINER="biobank-api"
MIGRATE_CONTAINER="biobank-migrate"

echo "Starting deployment of $PROJECT_NAME"
echo "API image tag: ${API_IMAGE_TAG:-latest}"
echo "Web image tag: ${WEB_IMAGE_TAG:-latest}"

if [ -n "$CI_DEPLOY_USER" ] && [ -n "$CI_DEPLOY_PASSWORD" ]; then
    echo "Logging in to GitLab Registry..."
    echo "$CI_DEPLOY_PASSWORD" | podman login -u "$CI_DEPLOY_USER" --password-stdin "$CI_REGISTRY"
else
    echo "CI_DEPLOY_USER or CI_DEPLOY_PASSWORD not set!"
    exit 1
fi

export API_IMAGE_TAG="${API_IMAGE_TAG:-latest}"
export WEB_IMAGE_TAG="${WEB_IMAGE_TAG:-latest}"
export CI_REGISTRY_IMAGE="${CI_REGISTRY_IMAGE}"

echo "Pulling latest images..."
podman pull ${CI_REGISTRY_IMAGE}/api:${API_IMAGE_TAG}
podman pull ${CI_REGISTRY_IMAGE}/web:${WEB_IMAGE_TAG}

echo "=== Down: stopping old containers ==="
podman-compose -f "$COMPOSE_FILE" down || true

# На случай если предыдущий migrate-контейнер не убрался
podman rm -f "$MIGRATE_CONTAINER" >/dev/null 2>&1 || true

echo "=== DB up: starting only database ==="
podman-compose -f "$COMPOSE_FILE" up -d db

echo "=== Wait DB: polling healthcheck (timeout 60s) ==="
DB_READY=0
for i in $(seq 1 30); do
    STATUS=$(podman inspect "$DB_CONTAINER" --format '{{.State.Health.Status}}' 2>/dev/null || echo "starting")
    echo "  attempt $i/30: db status = $STATUS"
    if [ "$STATUS" = "healthy" ]; then
        DB_READY=1
        break
    fi
    sleep 2
done

if [ "$DB_READY" -ne 1 ]; then
    echo "ERROR: database did not become healthy within 60s"
    podman logs --tail 100 "$DB_CONTAINER" || true
    exit 1
fi

echo "=== Migrate: running drizzle migrations in one-shot container ==="
# DB_USER/DB_PASSWORD/DB_NAME должны быть в окружении деплоя (как и для compose).
# Используем тот же api-образ — в нём есть drizzle.config.ts, drizzle/, drizzle-kit в node_modules.
podman run --rm \
    --name "$MIGRATE_CONTAINER" \
    --network "$NETWORK_NAME" \
    -e NODE_ENV=production \
    -e DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@db:5432/${DB_NAME}" \
    -w /app/apps/api \
    "${CI_REGISTRY_IMAGE}/api:${API_IMAGE_TAG}" \
    pnpm db:migrate

echo "=== App up: starting api and web ==="
podman-compose -f "$COMPOSE_FILE" up -d api web

echo "=== Verify: checking service status ==="
podman-compose -f "$COMPOSE_FILE" ps

echo "=== Verify: api /ready (poll up to 60s) ==="
READY_OK=0
for i in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:3001/ready >/dev/null 2>&1; then
        READY_OK=1
        echo "  api /ready OK on attempt $i"
        break
    fi
    sleep 2
done

if [ "$READY_OK" -ne 1 ]; then
    echo "WARNING: api /ready did not respond within 60s"
    podman logs --tail 100 "$API_CONTAINER" || true
    exit 1
fi

echo "Deployment completed!"
