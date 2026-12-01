# 学生端 Web

面向学生的新版前端，当前只实现 UI、导航和 PWA 外壳，不接后端 API，也不包含登录或题库业务。

## 技术栈

- SvelteKit + Svelte 5 + TypeScript
- Vite
- `@sveltejs/adapter-static` 静态构建
- Web App Manifest + 手写 service worker
- Capacitor 基础配置，供后续封装 Android、iOS 和平板应用

本阶段不生成 `android/` 或 `ios/` 原生平台目录。

## 命令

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

## 分支

- `main`：稳定基线。
- `dev`：日常开发与集成。

## 与主项目关系

本仓库与 `Student-Study-AI-Agent` 主项目分离。主项目中的 `public/` 仍是当前 Node 服务使用的
旧版前端；新学生端完成业务接入、部署切换和兼容验收后，才能替换旧入口。
