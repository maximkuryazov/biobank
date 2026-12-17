#!/bin/bash

set -e

# ==========================================
# Frontend Deployment Script
# ==========================================

FRONTEND_IMAGE_TAG=${1:-latest}

echo "=========================================="
echo "Deploying Frontend"
echo "=========================================="
echo "Frontend Image Tag: $FRONTEND_IMAGE_TAG"
echo ""

echo "Logging in to GitLab Container Registry..."
echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"

echo "Pulling frontend image..."
docker pull "${CI_REGISTRY_IMAGE}:${FRONTEND_IMAGE_TAG}"

echo "Stopping old containers..."
docker compose --env-file .env.production down || true

export FRONTEND_IMAGE_TAG="${FRONTEND_IMAGE_TAG}"
export NODE_ENV="production"
export RESTART_POLICY="unless-stopped"

echo "Starting new containers..."
docker compose --env-file .env.production up -d

echo ""
echo "Running containers:"
docker compose ps

echo ""
echo "Cleaning up old images..."
docker image prune -f

echo ""
echo "=========================================="
echo "Deployment completed successfully!"
echo "=========================================="
