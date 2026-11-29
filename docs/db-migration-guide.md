# Database Migration trên Production VPS — Nexus Platform

Hướng dẫn chạy Prisma migration an toàn trên production sử dụng Docker container.

_Cập nhật: 2026-08-24. Hiện có 23 migration folders trong `prisma/migrations/` (latest: `20260819171456_case_messages_pagination_index`)._

> Sau bất kỳ thay đổi schema nào, **bắt buộc chạy `migrate deploy`** (bước 5) khi deploy lên VPS — không thì migration mới chưa áp dụng và API fail khi ghi vào bảng/cột mới. Luôn kiểm tra migration hiện hành bằng `ls prisma/migrations/` trước khi viết doc.

> ⚠️ **ĐỌC TRƯỚC KHI CHẠY BẤT CỨ LỆNH NÀO**
>
> Migration trên production DB là thao tác **nguy hiểm**. Sai sót có thể gây mất dữ liệu không thể khôi phục.
>
> **Tham khảo:** [.agents/rules/prisma-migration-safety.md](../.agents/rules/prisma-migration-safety.md) — migration safety, DB mutation rules, target DB classification.

## Prerequisites

- SSH vào VPS
- Docker container API đang chạy (check: `docker ps | grep nexus-api`)
- File `.env.prod` tại thư mục chứa `docker-compose.prod.yml`
- Migration file đã được tạo ở local và **push lên Docker Hub** (qua build API image mới)

## Lệnh Migration

```bash
# Cách 1: Dùng Makefile (khuyến nghị)
make migrate

# Cách 2: Dùng docker compose trực tiếp qua container api đang chạy
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api \
  bun x prisma migrate deploy --schema prisma/schema.prisma
```

### Giải thích

| Phần | Ý nghĩa |
|------|---------|
| `make migrate` | Lệnh rút gọn chạy `docker compose exec api bun x prisma migrate deploy ...` |
| `exec api` | Chạy lệnh trực tiếp trong container `nexus-api` đang hoạt động |
| `bun x prisma migrate deploy` | Áp dụng migration chưa chạy vào database (an toàn, không reset) |
| `--schema prisma/schema.prisma` | Đường dẫn schema file trong container |
## Workflow Chuẩn

### 1. Local — Tạo Migration File

```bash
# Chỉ --create-only, tuyệt đối không migrate dev trên production DB
npx prisma migrate dev --create-only
```

Kiểm tra file migration ở `prisma/migrations/<timestamp>_<name>/`.

### 2. Build & Push API Image

```bash
docker build --no-cache -f apps/api/Dockerfile -t lgdlong/nexus-api:latest .
docker push lgdlong/nexus-api:latest
```

> `--no-cache` bắt buộc — Prisma Client generate phụ thuộc vào schema. Cache layer không tự invalidate.

### 3. Pull Image trên VPS

```bash
docker compose -f docker-compose.prod.yml pull api
```

### 4. Chạy Migration trên VPS — trước khi restart API

Migration phải chạy bằng container one-off từ **image mới**, trước khi container API mới start. Nếu API mới select cột chưa tồn tại, API sẽ fail.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod pull api
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps \
  -v "$PWD/scripts/migrate.sh:/tmp/migrate.sh:ro" \
  api sh /tmp/migrate.sh deploy
```

Output kỳ vọng:
```
Prisma Migrate deployed the following migration(s):
  <timestamp>_<name>

✔ All migrations have been successfully applied.
```

### 5. Restart Container

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-deps api
```

> Không dùng `make migrate` cho bước này khi migration đi kèm code mới: `make migrate` exec vào container API **đang chạy**, nên nó không thấy migration nằm trong image mới. `make migrate` vẫn dùng được sau khi API mới đã chạy, hoặc khi migration chỉ thay đổi tương thích ngược.

## Verify

### Kiểm tra migration đã áp dụng

```bash
make migrate-status
# hoặc:
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api \
  bun x prisma migrate status --schema prisma/schema.prisma
```
Output kỳ vọng:
```
Prisma Migrate status:
- <timestamp>_<name>: Already applied
```

### Kiểm tra Prisma Client version khớp với schema

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api \
  npx prisma version
```

## Quick — One-liner

```bash
# Pull new image, migrate with the new image, then restart API
docker compose -f docker-compose.prod.yml --env-file .env.prod pull api && \
  docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps \
    -v "$PWD/scripts/migrate.sh:/tmp/migrate.sh:ro" \
    api sh /tmp/migrate.sh deploy && \
  docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-deps api
```

## Troubleshooting

### "Error: P1001: Can't reach database server"

- Kiểm tra `DATABASE_URL` trong `.env.prod` — có thể sai host/port/credentials
- Kiểm tra network container có reach được database không:
  ```bash
  docker compose -f docker-compose.prod.yml exec api sh -c 'nc -zv $DATABASE_HOST 5432'
  ```

### Migration conflict (migration file đã applied nhưng Prisma không nhận ra)

Không chạy `prisma migrate resolve`. Liên hệ admin.

### "Error: P3016 — Migration failed"

Migration có lỗi SQL. Rollback bằng cách deploy image cũ và sửa migration file ở local.

## Safety Rules (KHÔNG VI PHẠM)

| Hành động | Được phép? | Ghi chú |
|-----------|-----------|---------|
| `prisma migrate deploy` | ✅ | Chỉ chạy migration chưa applied |
| `prisma migrate status` | ✅ | Chỉ đọc, an toàn |
| `prisma migrate dev --create-only` | ✅ | Tạo migration file ở local, không áp dụng lên DB |
| `prisma migrate dev` (full run) | ❌ | **Tuyệt đối không** — chạy full run, có thể reset DB |
| `prisma migrate reset` | ❌ | Sẽ xoá toàn bộ dữ liệu |
| `prisma db push` | ❌ | Không qua migration, không thể rollback |
| `prisma migrate resolve` | ❌ | Tuyệt đối không chạy trên production (xem `.agents/rules/prisma-migration-safety.md` — thuộc danh sách Absolute Forbidden) |

## Reference

- [Prisma Migrate Deploy Documentation](https://www.prisma.io/docs/orm/prisma-migrate/workflows/deploying-changes)
- [Docker Compose Exec Reference](https://docs.docker.com/compose/reference/exec/)
- [docs/docker-build-push-guide.md](./docker-build-push-guide.md)
- [docs/db-backup-guide.md](./db-backup-guide.md)
- [.agents/rules/prisma-migration-safety.md](../.agents/rules/prisma-migration-safety.md)
