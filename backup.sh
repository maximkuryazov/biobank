#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE}")" && pwd)"

if [ -f "${SCRIPT_DIR}/.env" ]; then
    ENV_FILE="${SCRIPT_DIR}/.env"
elif [ -f "${SCRIPT_DIR}/apps/api/.env" ]; then
    ENV_FILE="${SCRIPT_DIR}/apps/api/.env"
else
    echo "Ошибка: Файл .env не найден ни в корне, ни в apps/api/"
    exit 1
fi

DATABASE_URL=$(grep -v '^#' "$ENV_FILE" | grep 'DATABASE_URL=' | head -n 1 | sed 's/^DATABASE_URL=//' | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")

if [ -z "$DATABASE_URL" ]; then
    echo "Ошибка: Переменная DATABASE_URL не найдена в файле $ENV_FILE"
    exit 1
fi
# ==============================================================================

BACKUP_DIR="${SCRIPT_DIR}/biobank_backups"
PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${PATH}"
PROTO_URL="${DATABASE_URL#*://}"
USER_PASS_HOST_PORT="${PROTO_URL%%/*}"
DB_AND_PARAMS="${PROTO_URL#*/}"
DB_NAME="${DB_AND_PARAMS%%\?*}"
USER_PASS="${USER_PASS_HOST_PORT%@*}"

if [ "$USER_PASS" = "$USER_PASS_HOST_PORT" ]; then
    DB_USER=""
    DB_PASS=""
    HOST_PORT="$USER_PASS_HOST_PORT"
else
    DB_USER="${USER_PASS%%:*}"
    DB_PASS="${USER_PASS#*:}"
    HOST_PORT="${USER_PASS_HOST_PORT#*@}"
fi

if [[ "$HOST_PORT" == *:* ]]; then
    DB_HOST="${HOST_PORT%%:*}"
    DB_PORT="${HOST_PORT#*:}"
else
    DB_HOST="$HOST_PORT"
    DB_PORT="5432"
fi

if [ -z "$DB_PORT" ]; then
    DB_PORT="5432"
fi

TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

echo "=== [$(date +"%Y-%m-%d %H:%M:%S")] Начало создания бэкапа ==="

export PGPASSWORD="${DB_PASS}"
set -o pipefail 2>/dev/null

if command -v pg_dump &> /dev/null; then
    # Вариант 1: Если pg_dump есть на хосте
	pg_dump -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -F c -b -d "${DB_NAME}" -f "${BACKUP_FILE}"
	STATUS=$?
elif command -v podman &> /dev/null; then
    # Вариант 2: Если pg_dump на хосте нет, заходим в точный контейнер biobank-db
    PODMAN_CONTAINER="biobank-db"
    echo "ℹ️ Локальный pg_dump не найден. Делаю дамп через Podman-контейнер: ${PODMAN_CONTAINER}"
    podman exec -i -e PGPASSWORD="${DB_PASS}" "${PODMAN_CONTAINER}" pg_dump -U "${DB_USER}" -F c -b -d "${DB_NAME}" > "${BACKUP_FILE}"
    STATUS=$?
else
    echo "❌ Ошибка: Утилита pg_dump не найдена на хосте и Podman не обнаружен."
    unset PGPASSWORD
    exit 1
fi

if [ $STATUS -eq 0 ]; then
    echo "✅ Бэкап успешно создан: ${BACKUP_FILE}"
    echo "Размер файла: $(du -sh "${BACKUP_FILE}" | cut -f1)"
else
    echo "❌ Ошибка при создании бэкапа базы данных! Код ошибки: $STATUS"
    rm -f "${BACKUP_FILE}"
    exit 1
fi

echo "Очистка старых бэкапов..."
find "${BACKUP_DIR}" -name "${DB_NAME}_*.dump" -type f -mtime +7 -exec rm -f {} \;
echo "✅ Старые бэкапы удалены."

unset PGPASSWORD
