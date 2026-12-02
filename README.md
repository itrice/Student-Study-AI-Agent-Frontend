# 学生端 Web

面向学生的新版前端，语文字词训练营已接入后端 API；数学和英语页面仍为占位。

API 基址已按 Vite 环境配置：浏览器统一请求同源 `/api/`；`pnpm dev` 由 Vite 代理到 Dev API，生产环境由 Nginx 代理到 K3s 后端。业务代码从 `src/lib/config.ts` 导入 `API_BASE_URL`。

新版语文字词页读取旧版显式语文教材和训练计划。旧版系统配置入口由
`VITE_LEGACY_APP_URL` 配置；未配置时页面只显示文字提示，不生成跳转链接。

## 技术栈

- SvelteKit + Svelte 5 + TypeScript
- Vite
- `@sveltejs/adapter-static` 静态构建
- Web App Manifest + 手写 service worker
- Capacitor 基础配置，供后续封装 Android、iOS 和平板应用

本阶段不生成 `android/` 或 `ios/` 原生平台目录。

## 启动项目

### 环境要求

- Node.js `>=22.5.0`
- pnpm `11.25.0`

### 本地开发

在项目根目录执行：

```powershell
pnpm install
pnpm dev
```

启动后访问 Vite 输出的本地地址（默认 `http://localhost:5173`）。开发服务器将 `/api/` 代理到 `.env.development` 中的 Dev API。按 `Ctrl+C` 可停止服务器。

### 生产构建与预览

```powershell
pnpm build
pnpm preview
```

构建产物输出到 `build/`，预览服务器默认地址为 `http://localhost:4173`。生产构建及预览使用 `.env.production` 中的 Prod API 配置；`pnpm preview` 会代理 `/api/`，K3s 部署则由 Nginx 代理。

### 检查

```powershell
pnpm check
pnpm check:pwa
```

## 自动发布（K3s）

`.github/workflows/deploy.yml` 使用应用合约和 K3s 发布清单：

- PR 指向 `dev` 或 `main` 时，在 GitHub 托管 Runner 上安装依赖、检查类型、构建并验证 PWA 产物。
- 推送到 `dev` 时，发布到独立 dev namespace 和域名；推送到 `main` 时发布到 production。镜像按环境构建并以不可变 digest 部署，rollout 或 smoke test 失败时会回滚。
- 也可以在 GitHub Actions 页面手动运行工作流；选择 `dev` 或 `main` 分支会部署到对应环境。

| 环境 | 分支 | 前端地址 | Kubernetes namespace | `/api/` 后端 |
| --- | --- | --- | --- | --- |
| Dev | `dev` | `http://student-study-ai-agent-frontend-dev.home.arpa` | `student-study-ai-agent-frontend-dev` | `student-study-ai-agent` Service，`student-study-ai-agent-dev` namespace |
| Production | `main` | `http://student-study-ai-agent-frontend.home.arpa` | `student-study-ai-agent-frontend` | `student-study-ai-agent` Service，`student-study-ai-agent` namespace |

开发环境镜像使用 dev 后端的 Service 端口 80，production 使用 production Service 端口 3000。两个环境的 Nginx API 代理与旧版系统入口分别在构建镜像时配置，避免 dev 前端误连 production API。

### 首次配置

1. 在仓库 Settings → Actions → Runners 中注册可访问 K3s 集群的 self-hosted Runner，标签需包含 `EA`。Runner 需要 `kubectl`、可用的集群凭证，以及创建/更新 dev 和 production namespaces 中资源及 Secret 的权限。
2. 为 dev 与 production 前端域名配置到 Traefik Ingress 的 DNS 记录，供用户访问。Smoke test 使用仓库 Actions variable `K3S_INGRESS_IP` 直连 Ingress 并附带正确 Host；未设置时默认使用 `192.168.1.66`，若集群入口地址不同请设置该 variable。
3. 在仓库 Settings → Environments 创建 `dev` 和 `production` 环境，并在两个环境分别配置 `GHCR_PULL_USER` 与 `GHCR_PULL_TOKEN` secrets。使用有权读取该 GHCR 包的账号和长期有效的 classic PAT（`read:packages`）；令牌到期前需轮换。部署工作流会用它维护各 namespace 内的 `ghcr-pull-frontend` Secret。可在 `production` 配置 required reviewers，为生产部署增加审批门禁。
4. 确认 `ghcr.io/itrice/student-study-ai-agent-frontend` 已允许该仓库的 `GITHUB_TOKEN` 发布镜像；部署时从对应 GitHub Environment 的 Secret 拉取镜像。
5. 在仓库 Settings → Branches 为 `dev` 和 `main` 配置保护规则：要求 PR 合并，并将 `Application CI CD / Validate and test` 设为必需检查。

## 常用命令

```powershell
pnpm dev
pnpm check
pnpm build
pnpm check:pwa
```

静态产物位于 `build/`，Capacitor 的 `webDir` 指向同一目录。

## 路由

- `/`：学生首页
- `/practice`：练习占位页
- `/mistakes`：错题占位页
- `/profile`：我的占位页
- `/parent`：家长入口占位页
- `/chinese`：语文字词训练营

## 分支

- `main`：稳定基线。
- `dev`：日常开发与集成。

## 与主项目关系

本仓库与 `Student-Study-AI-Agent` 主项目分离。主项目中的 `public/` 仍是当前 Node 服务使用的
旧版前端；新学生端完成业务接入、部署切换和兼容验收后，才能替换旧入口。
