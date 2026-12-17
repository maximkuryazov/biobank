# Biobank Deployment Guide

Полное руководство по деплою монорепы Biobank на препрод сервер с GitLab CI/CD.

## Архитектура

```
[Nginx Reverse Proxy] (порт 8080)
    ↓
    ├─→ [Web App] (Next.js) → порт 3002
    └─→ [API] (Fastify) → порт 3001 → [PostgreSQL] порт 5432
```

### Маршрутизация
- `http://your-domain.com/` → Web приложение (Next.js)
- `http://your-domain.com/api` → API (Fastify)

## Первоначальная настройка

### 1. GitLab CI/CD Variables

Добавьте в Settings → CI/CD → Variables:

| Variable | Value | Description |
|----------|-------|-------------|
| `SSH_PRIVATE_KEY` | `<ваш SSH ключ>` | SSH ключ для доступа к серверу |
| `DEPLOY_HOST` | `192.168.1.100` | IP или домен сервера |
| `DEPLOY_USER` | `ubuntu` | SSH пользователь |
| `CI_DEPLOY_USER` | `gitlab-ci-token` | GitLab registry username |
| `CI_DEPLOY_PASSWORD` | `<deploy token>` | GitLab Deploy Token |

### 2. Создание Deploy Token в GitLab

1. Settings → Repository → Deploy Tokens
2. Name: `biobank-preprod`
3. Scopes: `read_registry`
4. Create token
5. Сохраните token в `CI_DEPLOY_PASSWORD`

### 3. Настройка сервера

На препрод сервере:

```bash
# Создать директорию
mkdir -p ~/biobank-monorepo/deploy

# Создать .env.preprod
cd ~/biobank-monorepo/deploy
nano .env.preprod
```

Содержимое `.env.preprod`:

```env
# Database
DB_USER=biobank
DB_PASSWORD=your_strong_password_here
DB_NAME=biobank

# API
JWT_SECRET=your_jwt_secret_here
PORT=3001

# Web
NEXT_PUBLIC_API_URL=http://your-domain.com/api
PORT=3002

# Docker Registry
CI_REGISTRY_IMAGE=registry.gitlab.com/your-org/biobank-monorepo
API_IMAGE_TAG=latest
WEB_IMAGE_TAG=latest
```

### 4. Настройка главного Nginx на сервере

Для разделения нескольких проектов на одном сервере:

```bash
sudo nano /etc/nginx/sites-available/biobank
```

```nginx
server {
    listen 80;
    server_name biobank.your-domain.com;

    location / {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/biobank /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## Деплой

### Автоматический деплой через GitLab CI

1. Запушить код в `main` ветку:
```bash
git add .
git commit -m "Add deployment configuration"
git push origin main
```

2. Открыть GitLab → CI/CD → Pipelines

3. Дождаться завершения `build:api` и `build:web` jobs

4. Вручную запустить `deploy:preprod` job

### Ручной деплой на сервере

Если нужно задеплоить без GitLab CI:

```bash
ssh user@server
cd ~/biobank-monorepo

# Задать переменные
export CI_REGISTRY_IMAGE="registry.gitlab.com/your-org/biobank-monorepo"
export API_IMAGE_TAG="latest"
export WEB_IMAGE_TAG="latest"

# Запустить деплой
./deploy/deploy.sh
```

## Импорт данных

После первого деплоя импортировать CSV данные:

```bash
ssh user@server
cd ~/biobank-monorepo
./deploy/import-data.sh
```

Скрипт выполнит:
1. Создание проектов (`create-projects.js`)
2. Импорт образцов из CSV (`import-csv.js`)
3. Обновление локаций (`populate-locations.js`)

## Управление

### Просмотр логов

```bash
# Все сервисы
podman-compose -f compose.yml --profile prod logs -f

# Только API
podman-compose -f compose.yml --profile prod logs -f api

# Только Web
podman-compose -f compose.yml --profile prod logs -f web

# Только БД
podman-compose -f compose.yml --profile prod logs -f db
```

### Остановка сервисов

```bash
cd ~/biobank-monorepo
podman-compose -f compose.yml --profile prod down
```

### Перезапуск отдельного сервиса

```bash
# Перезапустить API
podman-compose -f compose.yml --profile prod restart api

# Перезапустить Web
podman-compose -f compose.yml --profile prod restart web
```

### Выполнение команд в контейнере

```bash
# Открыть shell в API контейнере
podman exec -it biobank-api sh

# Выполнить миграцию
podman exec biobank-api sh -c "cd /app/apps/api && pnpm db:migrate"

# Открыть psql
podman exec -it biobank-db psql -U biobank -d biobank
```

### Просмотр статуса

```bash
podman-compose -f compose.yml --profile prod ps
```

### Очистка старых образов

```bash
podman image prune -a -f
```

## Troubleshooting

### Проблема: контейнеры не запускаются

Проверьте логи:
```bash
podman-compose -f compose.yml --profile prod logs --tail=100
```

### Проблема: ошибка подключения к базе данных

Проверьте что PostgreSQL запущен:
```bash
podman-compose -f compose.yml --profile prod ps db
```

Проверьте переменные окружения в `deploy/.env.preprod`

### Проблема: 502 Bad Gateway

Проверьте что все сервисы работают:
```bash
podman-compose -f compose.yml --profile prod ps
```

Проверьте health checks:
```bash
podman inspect biobank-api | grep -A 10 Health
```

### Проблема: нет места на диске

Очистить старые образы и volumes:
```bash
podman system prune -a --volumes -f
```

## Rollback

Откатиться на предыдущую версию:

```bash
# Найти предыдущий тег образа
podman images | grep biobank

# Установить переменные с нужным тегом
export API_IMAGE_TAG="1.0.0-abc123"
export WEB_IMAGE_TAG="0.1.0-def456"

# Запустить деплой
./deploy/deploy.sh
```

## Мониторинг

### Health checks endpoints

- API: `http://your-domain.com/api/health`
- Web: `http://your-domain.com`

### Проверка доступности

```bash
curl http://your-domain.com/health
curl http://your-domain.com/api/health
```

## Безопасность

1. **Всегда используйте сильные пароли** в `.env.preprod`
2. **Никогда не коммитьте** `.env.preprod` в репозиторий
3. **Регулярно обновляйте** образы:
   ```bash
   podman-compose -f compose.yml --profile prod pull
   podman-compose -f compose.yml --profile prod up -d
   ```
4. **Настройте firewall** на сервере:
   ```bash
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw allow 22/tcp
   sudo ufw enable
   ```

## SSL/TLS (HTTPS)

Для production добавить SSL через Let's Encrypt:

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d biobank.your-domain.com
```

Certbot автоматически настроит Nginx для HTTPS.

## Контакты

При проблемах с деплоем обращайтесь к DevOps команде.
