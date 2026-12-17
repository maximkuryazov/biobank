#!/bin/bash
set -e

echo "Importing CSV data..."

echo "Creating projects..."
podman exec biobank-api sh -c "cd /app/apps/api && node scripts/create-projects.js"

echo "Importing samples..."
podman exec biobank-api sh -c "cd /app/apps/api && node scripts/import-csv.js"

echo "Populating locations..."
podman exec biobank-api sh -c "cd /app/apps/api && node scripts/populate-locations.js"

echo "Data import completed!"
