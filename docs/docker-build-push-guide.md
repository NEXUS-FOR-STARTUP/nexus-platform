# Build and Push Docker Images — Nexus Platform

Guide build và push Docker images cho Nexus Platform lên Docker Hub.

> ⚠️ **WARNING — Web image bắt BUỘC 3 `--build-arg`: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_CENTRIFUGO_URL`, `NEXT_PUBLIC_JOURNEY_WORKSPACE`**
>
> Cả 3 là **build-time argument**, Next.js inline giá trị này vào JS bundle.
> **Không phải runtime env**. Nếu thiếu:
> - `NEXT_PUBLIC_API_URL`: bundle dùng fallback `http://localhost:8000` → browser fetch tới localhost → **auth loop, loading vô hạn**.
> - `NEXT_PUBLIC_CENTRIFUGO_URL`: bundle dùng fallback `ws://localhost:8010/connection/websocket` → WebSocket không kết nối được ngoài dev local.
> - `NEXT_PUBLIC_JOURNEY_WORKSPACE`: `page.tsx` của case workspace rẽ nhánh `process.env.NEXT_PUBLIC_JOURNEY_WORKSPACE === "true"`; inline thành `false` → nhánh workspace mới bị dead-code-eliminate → **prod rơi về giao diện workspace cũ dù image đúng commit**. Set trong `.env.prod`/compose vô tác dụng.
>
> **Phải có cả 3 `--build-arg` trong lệnh `docker build` web image.**
> `NEXT_PUBLIC_ALLOW_MULTI_PACKAGE_ORDER` (optional, default `false`): cờ mua nhiều gói/đơn. Mặc định 1 gói/đơn để mỗi lượt mua tính là 1 đơn KPI; truyền `--build-arg NEXT_PUBLIC_ALLOW_MULTI_PACKAGE_ORDER=true` để bật lại hành vi cũ.
> Kiểm tra bằng cách grep bundle trong image (env runtime **không** chứa NEXT_PUBLIC_* — chúng chỉ tồn tại ở build stage):
> ```bash
> docker run --rm --entrypoint sh lgdlong/nexus-web:latest -c \
>   'cat apps/web-1/.next/BUILD_ID; echo; grep -rl "nexusforstartup.site" apps/web-1/.next | wc -l; grep -rl "Hành trình" apps/web-1/.next | wc -l'
> # Output đúng: BUILD_ID + 2 dòng số, cả hai > 0 (thiếu arg nào thì dòng tương ứng = 0)
> ```

## Prerequisites

- Docker installed and running
- Docker Hub account: `lgdlong`

## Image Naming Convention

| Service | Image Name | Dockerfile |
|---------|------------|------------|
| API | `lgdlong/nexus-api:latest` | `apps/api/Dockerfile` |
| Web | `lgdlong/nexus-web:latest` | `apps/web-1/Dockerfile` |
| Worker OMP | `lgdlong/nexus-worker-omp:latest` | `apps/worker-omp/Dockerfile` |

## Architecture

Dùng Turborepo `turbo prune --docker` trong Dockerfile — chỉ prune workspace cần thiết + lockfile:

```
turbo prune → bun install (pruned deps) → build → runner (minimal)
```

Build context là **repo root**, Dockerfile nằm trong `apps/*`.

### ⚠️ Workspace Node Modules & Hoisting

Trong builder stage, Dockerfile copy thêm workspace-level `node_modules/` để đảm bảo resolve đầy đủ dependencies của từng app:

```dockerfile
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
```

Lý do: Trong cấu trúc monorepo với Turborepo và Bun workspaces, một số dependencies hoặc binaries được đặt tại workspace-level (ví dụ `@ai-sdk/google` hoặc binary `next`). Tại deps stage, Dockerfile chạy `bun install --frozen-lockfile && mkdir -p /app/apps/<workspace>/node_modules` để layer này luôn tồn tại kể cả khi toàn bộ dependencies đã được hoist lên root.
Nếu thiếu dòng COPY này, build sẽ fail với lỗi:
- **API**: `TS2307: Cannot find module '@ai-sdk/google'`
- **Web**: `sh: next: not found`

## ⚠️ Deploy Log — BẮT BUỘC

**Trước khi build:** đọc [`docs/deploy-log.md`](./deploy-log.md) để biết image hiện tại đang ở commit nào.

**Sau khi push thành công:** ghi log để trace được image nào chứa code nào:

```bash
echo "| $(date '+%Y-%m-%d %H:%M') | $(git rev-parse --short HEAD) | $(git branch --show-current) | $(git log --oneline -1 --format='%s') | 🔵 api 🟢 web |" >> docs/deploy-log.md
```

Nếu chỉ build API hoặc Web riêng, sửa `🔵 api 🟢 web` thành `🔵 api` hoặc `🟢 web`.

## Build and Push Commands

### 1. Login Docker Hub

```bash
docker login
```

### 2. Build API Image

```bash
docker build --no-cache -f apps/api/Dockerfile -t lgdlong/nexus-api:latest .
```

> **Why `--no-cache`?** Prisma Client generate phụ thuộc vào `schema.prisma`. Docker cache layer build không invalidate khi chỉ schema thay đổi → image cũ chạy Prisma Client cũ → lỗi `Unknown argument` hoặc missing field. Luôn `--no-cache` cho API build.

### 3. Build Web Image

```bash
# NEXT_PUBLIC_* baked at build time (Next.js inlines vào JS bundle)
docker build -f apps/web-1/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://nexusforstartup.site \
  --build-arg NEXT_PUBLIC_CENTRIFUGO_URL="wss://nexusforstartup.site/connection/websocket" \
  --build-arg NEXT_PUBLIC_JOURNEY_WORKSPACE=true \
  -t lgdlong/nexus-web:latest .
```

`NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_CENTRIFUGO_URL` là build-time only — không cần trong `.env.prod` hay compose environment.

### 4. Push cả 2 lên Docker Hub

```bash
docker push lgdlong/nexus-api:latest
docker push lgdlong/nexus-web:latest
```

## Quick — Makefile

Repo **không có** target Makefile để build/push image: root `Makefile` chỉ có task dev (`dev`, `build` = turbo build, `db-*`), `Makefile.prod` chỉ có task VPS ops (`deploy`, `deploy-web`, `migrate`, …). Vì vậy image build/push phải chạy trực tiếp bằng `docker build` (xem [Manual One-Liner](#manual-one-liner)).

VPS deploy: `make -f Makefile.prod deploy` (hoặc `deploy-web` / `deploy-api` / `deploy-worker`).

## Manual One-Liner

```bash
# Build & push API
docker build --no-cache -f apps/api/Dockerfile -t lgdlong/nexus-api:latest . && docker push lgdlong/nexus-api:latest

# Build & push Web
docker build -f apps/web-1/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://nexusforstartup.site \
  --build-arg NEXT_PUBLIC_CENTRIFUGO_URL="wss://nexusforstartup.site/connection/websocket" \
  --build-arg NEXT_PUBLIC_JOURNEY_WORKSPACE=true \
  -t lgdlong/nexus-web:latest . && docker push lgdlong/nexus-web:latest

# ⚠️ Sau khi push: ghi deploy log
echo "| $(date '+%Y-%m-%d %H:%M') | $(git rev-parse --short HEAD) | $(git branch --show-current) | $(git log --oneline -1 --format='%s') | 🔵 api 🟢 web |" >> docs/deploy-log.md
```

## On VPS — Deploy

```bash
make deploy
# Hoặc manual
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

`pull_policy: always` trong `docker-compose.prod.yml` đảm bảo luôn pull image mới nhất.

### ⚠️ SSE stream router (Notifications)

Từ phase notifications, `docker-compose.prod.yml` có **router Traefik riêng** cho SSE:

```yaml
# SSE stream router — KHÔNG compress (compress + SSE rủi ro buffer/treo connection)
- "traefik.http.routers.nexus-api-stream.rule=Host(`${DOMAIN}`) && PathPrefix(`/api/notifications/stream`)"
- "traefik.http.routers.nexus-api-stream.middlewares=security-headers-api"
- "traefik.http.services.nexus-api-stream.loadbalancer.server.port=8000"
```

- Router `nexus-api` (middleware `compress`) **không** match `/api/notifications/stream` — route stream qua `nexus-api-stream` (chỉ `security-headers-api`, **bỏ compress**).
- Cả 2 router trỏ cùng service port `8000`.
- Sau khi sửa labels: chạy lại `docker compose -f docker-compose.prod.yml up -d` để Traefik nhận label mới.

> Khi **schema thay đổi** (vd migration `20260819171456_case_messages_pagination_index`) → **bắt buộc `--no-cache`** build API: `prisma generate` chạy trong build stage, cache layer không invalidate khi chỉ schema đổi → image cũ chạy Prisma Client cũ → lỗi `Unknown argument`/missing field khi ghi notification.

## Troubleshooting

### "file not found" khi build

- Chạy từ **repo root** (không từ `apps/api/` hay `apps/web-1/`)
- `.dockerignore` không block file cần thiết
- `prisma/` directory tồn tại ở root

### "module not found" / "binary not found" khi build (Docker)

Lỗi điển hình:
```
src/services/google-provider.ts: TS2307: Cannot find module '@ai-sdk/google'
# hoặc
sh: next: not found
```

**Nguyên nhân:** Monorepo workspaces có thể giữ package/binary ở workspace-level `node_modules/`. Dockerfile builder stage nếu chỉ copy root `node_modules/` sẽ thiếu workspace-level `node_modules/`.

**Fix:** Thêm dòng COPY workspace node_modules trong builder stage:
```dockerfile
COPY --from=deps /app/apps/<workspace>/node_modules ./apps/<workspace>/node_modules
```

Đã áp dụng cho cả `apps/api/Dockerfile` và `apps/web-1/Dockerfile`.

### Prisma schema not found

API Dockerfile COPY `prisma/` thủ công vì `turbo prune` không include file ngoài workspace deps.

### Web image sai NEXT_PUBLIC_API_URL [TRIỆU CHỨNG: auth loading vô hạn]

**Hậu quả:** `useSession()` trên browser fetch tới `http://localhost:8000/api/auth/get-session`
(không phải server) → kết nối bị từ chối → `isPending` không bao giờ resolve →
"Đang tải phiên làm việc..." vô hạn.

**Fix:**
1. Build lại web image với đúng build arg: `--build-arg NEXT_PUBLIC_API_URL=https://nexusforstartup.site`
2. Push image lên Docker Hub
3. Deploy lại web container
4. Không restart container cũng không set env trong compose — phải rebuild image

**Verify:**
```bash
# Bundle có chứa domain thật không (NEXT_PUBLIC_* không có trong env runtime của container)
docker exec nexus-web sh -c 'grep -rl "nexusforstartup.site" apps/web-1/.next | wc -l'
# Output kỳ vọng: > 0

# Kết hợp kiểm tra cờ journey workspace (workspace hiện tại của prod)
docker exec nexus-web sh -c 'grep -rl "Hành trình" apps/web-1/.next | wc -l'
# Output kỳ vọng: > 0
```

### Web image đúng commit nhưng prod vẫn hiện workspace cũ [TRIỆU CHỨNG: UI cũ ở /dashboard/case/...]

**Nguyên nhân:** build thiếu `--build-arg NEXT_PUBLIC_JOURNEY_WORKSPACE=true`. Giá trị này được Next.js inline
lúc build, nên nhánh `process.env.NEXT_PUBLIC_JOURNEY_WORKSPACE === "true"` trong
`apps/web-1/app/dashboard/case/[id]/page.tsx` bị fold thành `false` → toàn bộ `JourneyWorkspaceShell`
bị dead-code-eliminate khỏi bundle. Set `NEXT_PUBLIC_JOURNEY_WORKSPACE` trong `.env.prod` hay compose
environment **không** sửa được — phải rebuild image.

**Chẩn đoán nhanh (không cần login prod):**
```bash
# Image CŨ (thiếu arg): 0 dòng match. Image ĐÚNG: có match.
docker run --rm --entrypoint sh lgdlong/nexus-web:latest \
  -c 'grep -rl "Hành trình" apps/web-1/.next | wc -l'
```

**Fix:** rebuild web image với đủ 3 build arg (xem mục [Build Web Image](#3-build-web-image)) → push → trên VPS
`make -f Makefile.prod deploy-web` (hoặc `docker compose -f docker-compose.prod.yml pull web && … up -d --no-deps web`).
Sau khi deploy, hard-reload (Ctrl+Shift+R) vì HTML/JS chunk đã đổi hash.

### BuildKit

Docker Desktop mặc định bật BuildKit. Nếu dùng Docker engine cũ:

```bash
# Linux/macOS
export DOCKER_BUILDKIT=1

# Windows PowerShell
$env:DOCKER_BUILDKIT=1
```

## CI/CD Integration

```yaml
- name: Build and push API
  run: |
    docker build --no-cache -f apps/api/Dockerfile -t lgdlong/nexus-api:latest .
    docker push lgdlong/nexus-api:latest

- name: Build and push Web
  run: |
    docker build -f apps/web-1/Dockerfile \
      --build-arg NEXT_PUBLIC_API_URL=https://nexusforstartup.site \
      --build-arg NEXT_PUBLIC_CENTRIFUGO_URL="wss://nexusforstartup.site/connection/websocket" \
      --build-arg NEXT_PUBLIC_JOURNEY_WORKSPACE=true \
      -t lgdlong/nexus-web:latest .
    docker push lgdlong/nexus-web:latest

- name: Ghi deploy log
  run: |
    echo "| $(date -u '+%Y-%m-%d %H:%M') | ${{ github.sha }} | ${{ github.ref_name }} | ${{ github.event.head_commit.message }} | 🔵 api 🟢 web |" >> docs/deploy-log.md
```
