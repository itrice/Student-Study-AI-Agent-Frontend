# 小步学习 UI 主题规范

全站视觉以 `src/app.css` 中的 CSS 变量为准，页面样式只引用变量，不写死颜色。后续新增页面直接复用这套 Token 和卡片结构。

## 视觉定位

- 轻量学习工具，儿童友好但不过度卡通
- 清爽、温和、专注、有秩序感
- 浅色暖白背景 + 白色圆角卡片 + 柔和学科色 + 轻量状态标签

## 颜色 Token

| Token | 值 | 用途 |
|---|---:|---|
| `--paper` | `#FFFBF5` | 页面主背景 |
| `--paper-deep` | `#F7F9FC` | 胶囊底色、次级区域 |
| `--card` | `#FFFFFF` | 卡片、弹窗、输入框 |
| `--ink` | `#2F3530` | 一级文字 |
| `--ink-soft` | `#6B7280` | 二级文字、说明文字 |
| `--ink-placeholder` | `#9CA3AF` | 占位文字 |
| `--line` | `#ECEEF0` | 边框、分割线 |
| `--line-strong` | `#DFE4E8` | 悬浮态边框 |
| `--primary` / `--primary-ink` | `#B7E4C7` / `#347456` | 主操作按钮底色 / 文字 |
| `--success` / `--success-pale` / `--success-ink` | `#4FA872` / `#EBF7EE` / `#2F7A4F` | 已完成、通过 |
| `--notice` / `--notice-pale` | `#E8A33D` / `#FFF4E6` | 提示、今日标记 |
| `--error` / `--error-pale` | `#D88674` / `#FDEEEB` | 错误、未掌握 |

## 学科色

每个学科三件套：底色（进度条、按钮）、浅色底（标签、统计块）、深色文字（标题、数字）。

| 学科 | 主色 `--{subject}` | 浅色 `--{subject}-pale` | 文字 `--{subject}-ink` |
|---|---|---|---|
| 语文 | `#FFD4A8` | `#FFF4E6` | `#C77A2E` |
| 数学 | `#A8D8FF` | `#E6F3FF` | `#25638F` |
| 英语 | `#B7E4C7` | `#EBF7EE` | `#2F7A4F` |

> 规则：浅色学科色只用于背景与进度条，文字一律使用对应的 `-ink` 深色，避免对比度不足。

## 圆角 / 间距 / 阴影

- 圆角：`--radius-sm: 8px`（标签、按钮）/ `--radius-md: 12px`（内部模块、图标底）/ `--radius-lg: 18px`（主卡片）/ `--radius-xl: 24px`（大面板）
- 间距：`--space-xs: 4px` / `-sm: 8px` / `-md: 16px` / `-lg: 24px` / `-xl: 32px`
- 阴影：`--shadow-sm`（轻悬浮）/ `--shadow-md`（卡片）/ `--shadow-lg`（弹窗）

## 字体

- 正文：`PingFang SC / HarmonyOS Sans SC / Microsoft YaHei`
- 页面主标题：`--display`（霞鹜文楷），字号 `clamp(1.9rem, 3.6vw, 2.9rem)`，字重 600
- 卡片标题 18px / 600，正文 14px / 400，辅助 12px / 400，数字 20px / 700

## 组件约定

- **顶部导航**：高 68px，底部 1px `--line` 分隔；中间导航是 `--paper-deep` 胶囊容器，当前项为 `#D6ECFF` 底 + `#25638F` 字；右侧「家长入口」为白底细边按钮。
- **每日一句**：`#EAF4FF → #F7FBFF` 135° 渐变，18px 圆角，标题色 `--math-ink`；不设固定高度，只设最小高度（桌面 150px / 移动 110px），内容可以是短句、长段落或一首诗，随文字自动增高。
- **学科卡片**：固定高度——桌面 380px、平板 300px、移动 268px（`+page.svelte` 的 `grid-auto-rows`）；白底、1px `--line`、18px 圆角、`--shadow-md`；顶部学科标签为浅色底 + 深色字；中间三块统计数据块用学科浅色底，数字用学科深色；进度条高 6px、底色 `--paper-deep`；底部操作按钮用学科主色底 + 学科深色字。
- **状态标签**：已完成 `--success-pale` 底 + `--success-ink` 字；待完成/暂无任务 `--paper-deep` 底 + `--ink-soft` 字。
- **移动端**：底部导航固定，高 52px 项，当前项 `--english-pale` 底 + `--primary-ink` 字。

## 新增页面检查清单

- [ ] 只用 Token，不写死颜色
- [ ] 主标题用 `--display`，其余用默认无衬线
- [ ] 卡片统一 18px 圆角 + `--shadow-md`
- [ ] 学科色文字用 `-ink`，浅色只做底
- [ ] 桌面/移动两端都实际截图确认无横向溢出
