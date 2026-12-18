# M1 新前端实施说明

> 日期：2026-12-18  
> 上游：`xiaoan` 产品开发指导 v2、ADR-0002、M1 架构与语言听写设计

## 本轮交付

- 接入后端真实家庭认证：登录、邀请注册、家庭上下文和当前孩子切换；
- 统一英语单词听写与语文词语听写界面，原 `/chinese`、`/english` 路由保留并渲染同一组件；
- 新增 `/practice` 学习会话页，对接真实 `/api/learning/v2/sessions`、事件与不透明音频授权，支持数学、英语和语文入口；
- PWA 不拦截 `/api/` 和 `/vocab-audio/`，退出、401 和孩子切换时清理私有缓存及学习会话 ID；
- 增加家庭会话头、401 处理、学习会话恢复键和 Service Worker 边界测试。

## 复用与调整

- 保留：原有语文/英语听写播放、核对、提交和退出逻辑，家长词书/计划页面，题库和教材接口；
- 调整：把两份重复听写页面抽为 `SubjectDictation.svelte`，由学科配置驱动；
- 新接：`/api/auth/login`、`/api/auth/register`、`/api/auth/logout`、`/api/family`、`/api/family/current-student`；
- 新接学习会话：`/api/learning/v2/sessions`、`/sessions/{id}`、`/events`、`/audio/{audioId}`；
- 旧 `xiaoan-backend/public` 不参与新前端。

## 安全边界

- 家庭 token 存在当前页会话存储与内存中，不写入长期 localStorage；
- 所有业务 API 统一附加 `X-Family-Session`；匿名请求不带该头；
- 401 会触发会话失效处理；退出、切换孩子和会话失效清空学习会话 ID 与私有 PWA 缓存；
- 前端不计算掌握状态或独立完成，只提交原始动作并展示后端返回的 `allowedActions`、任务与反馈。

## 验证

- `pnpm check`：0 errors，7 个既有可访问性/兼容性 warnings；
- `pnpm test`：34/34 通过；
- `pnpm build`：生产客户端与服务端静态构建成功；
- `pnpm check:pwa`：manifest、图标与 Service Worker 检查通过。

## 尚未完成

- 图片型数学题的浏览器展示仍依赖后续后端页面/媒体能力；当前不伪造成功页；
- 慢速音频未生成，前端只使用后端允许的 normal 音频；
- 邀请码创建、平台后台和完整家庭管理不在本轮；
- 尚未连接真实后端做浏览器端 E2E，真机/移动端安装与离线体验仍需后续验收；
- 既有 7 个 Svelte 警告属于旧组件/页面，未在本轮做无关的大范围格式化或组件重写。
