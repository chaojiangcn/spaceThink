---
version: 1.0
name: spaceThink
description: spaceThink 设计系统，移植并适配自 LobeHub (DESIGN.md)。所有语义 Token 通过 CSS 变量（--st-*）在 app/globals.css 中定义，并在 Tailwind v4 @theme inline 中映射。本文档为浅色主题（Light）；深色主题使用相同的 Token 名称，色值定义见 DESIGN.dark.md。
colors:
  # 语义色（Semantic Tokens）— 组件必须读取 CSS 变量，禁止硬编码色值
  colorPrimary: '#222222'             # 默认单色主操作（浅色下近黑）；强调态可用品牌色 --st-color-accent
  colorAccent: '#2f6bff'              # spaceThink 品牌强调色（焦点环、链接、高亮）
  colorSuccess: '#379d4a'             # 成功
  colorWarning: '#ee9e0b'             # 警告
  colorError: '#ec5e41'               # 错误 / 危险操作
  colorInfo: '#0072f5'                # 信息提示
  # 文本色阶 — 实色中性灰，用此色阶区分信息层级，而非滥用彩色
  colorText: '#080808'                # 主文本与图标
  colorTextSecondary: '#666666'       # 次要文本、表单标签
  colorTextTertiary: '#999999'        # 占位符、辅助说明、元数据
  colorTextQuaternary: '#bbbbbb'      # 禁用态
  # 表面色阶（Surfaces）— 与文本色阶独立，禁止混用
  colorBgLayout: '#f8f8f8'            # 页面画布底色
  colorBgContainer: '#ffffff'         # 主卡片 / 面板表面
  colorBgContainerSecondary: '#fbfbfb' # 次级柔和表面
  colorBgElevated: '#ffffff'          # 浮层、菜单、弹窗
  colorBgSpotlight: '#dddddd'         # Tooltip 背景
  # 边框与填充 — 透明色阶，可叠加于任意表面
  colorBorder: '#e3e3e3'              # 强边框
  colorBorderSecondary: '#eeeeee'     # 默认分割线 / 柔和边框
  colorFill: 'rgba(0, 0, 0, 0.12)'
  colorFillSecondary: 'rgba(0, 0, 0, 0.06)'
  colorFillTertiary: 'rgba(0, 0, 0, 0.03)'   # Hover 轻底色
  colorFillQuaternary: 'rgba(0, 0, 0, 0.015)' # Active 轻底色
elevation:
  # 浅色与深色共用阴影 Token，需与对应圆角配对使用
  boxShadowTertiary: '0 3px 1px -1px rgba(26, 26, 26, 0.06)' # 轻微抬起的卡片
  boxShadowSecondary: '0 8px 16px -4px rgba(0, 0, 0, 0.2)'   # 浮层、下拉菜单
  boxShadow: '0 20px 20px -8px rgba(0, 0, 0, 0.24)'          # 弹窗、对话框
typography:
  fontFamily: 'Geist, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, "HarmonyOS Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif'
  fontFamilyCode: '"Geist Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, "Cascadia Code", Consolas, "HarmonyOS Sans SC", monospace'
  fontSizeSM: 12       # 辅助说明、紧凑元数据
  fontSize: 14         # 默认正文与 UI 文本
  fontSizeLG: 16       # 强调文本、大号控件
  fontSizeXL: 20
  lineHeight: 1.5714   # 14px 下约 22px
  lineHeightSM: 1.6667 # 12px 下约 20px
  fontSizeHeading1: 38
  fontSizeHeading2: 30
  fontSizeHeading3: 24
  fontSizeHeading4: 20
  fontSizeHeading5: 16
  fontWeightStrong: 600
spacing:
  # 4px 基准步进
  XXS: 4
  XS: 8
  SM: 12
  base: 16
  MD: 20
  LG: 24
  XL: 32
radius:
  borderRadiusXS: 4    # 标签、Chip
  borderRadiusSM: 6    # 输入框、小控件
  borderRadius: 8      # 默认 — 按钮、卡片
  borderRadiusLG: 12   # 菜单、弹窗、大表面
controls:
  controlHeightSM: 28
  controlHeight: 36    # 默认控件高度
  controlHeightLG: 40
---

# spaceThink UI 设计规范

## 概述

spaceThink 的视觉风格以**克制、安静、内容优先**为核心：留白充足、色彩克制、近中性灰画布，让知识树与对话内容始终处于视觉焦点。色彩只用于表达状态与层级，不用于纯装饰。所有界面同时支持浅色与深色模式，并兼顾桌面端与移动端。

本文件定义浅色主题色值与通用规范；深色主题色值见 [DESIGN.dark.md](./DESIGN.dark.md)。所有语义 Token 在 `app/globals.css` 中以 `--st-*` CSS 变量形式定义，并通过 Tailwind v4 `@theme inline` 暴露。

## 色彩（Colors）

组件必须通过语义变量消费颜色（如 `var(--st-color-text)`、`var(--st-color-bg-container)`），禁止硬编码色值。

- **文本层级**（实色中性灰，用色阶而非彩色区分主次）：
  - `--st-color-text`：主文本、主图标
  - `--st-color-text-secondary`：次要文本、表单标签
  - `--st-color-text-tertiary`：占位符、辅助说明、元数据
  - `--st-color-text-quaternary`：禁用态
- **表面层级**（与文本色阶独立，禁止混用）：
  - `--st-color-bg-layout`：页面与画布底色
  - `--st-color-bg-container`：主卡片 / 面板 / 侧栏表面
  - `--st-color-bg-container-secondary`：次级柔和表面
  - `--st-color-bg-elevated`：浮层、下拉菜单、弹窗
  - `--st-color-bg-spotlight`：Tooltip 提示表面
- **边框与填充**（半透明，可叠加于任意背景）：
  - `--st-color-border-secondary`：默认分割线、柔和边框
  - `--st-color-border`：强调边界
  - `--st-color-fill-tertiary` / `--st-color-fill-quaternary`：Hover / Active 轻底色
- **功能色**：仅用于状态与语义（`--st-color-success` / `warning` / `error` / `info`），主操作使用 `--st-color-primary` 或品牌强调色 `--st-color-accent`。

## 排版（Typography）

- 正文与 UI 文本默认 `14px`（`--st-font-size`），行高 `1.5714`；辅助信息 `12px`；大号控件与强调 `16px`。
- 避免引入非规范字号（如随意使用 `13px`），优先用文本色阶区分主次。
- 代码、数据与对齐数字使用 `--st-font-family-code`，并开启 `tabular-nums`。

## 间距与布局（Layout）

- 间距严格遵循 **4px 基准步进**：`4 / 8 / 12 / 16 / 20 / 24 / 32`（`--st-space-xxs` 到 `--st-space-xl`）。
- 组内元素紧密（`8px`），组间适中（`16px`），区块之间宽松（`24–32px`）；卡片内边距 `16–24px`。
- 避免出现 `6px`、`10px`、`13px` 等非步进间距（除非用于特定视觉微调）。

## 层级与阴影（Elevation）

优先用表面色差与 `1px` 边框表达层级，阴影保持克制，只给真正“浮起”的元素加阴影：

- 普通卡片：优先仅用 `--st-color-border-secondary`，必要时用 `--st-shadow-tertiary`。
- 浮层与下拉菜单：`--st-shadow-secondary`。
- 弹窗与对话框：`--st-shadow`。

## 动效（Motion）

- 动效只用于解释状态变化与空间连接（如首页输入框飞入画布节点），不做无意义装饰。
- 必须尊重 `prefers-reduced-motion: reduce`。
- 状态切换与浮层控制在 `100–200ms`，弹窗与大面积过渡不超过 `300ms`。

## 圆角（Shapes）

同一视图内保持统一圆角家族，不混用尖角与大圆角：

- `--st-radius-xs`（`4px`）：标签、Chip
- `--st-radius-sm`（`6px`）：输入框、小控件
- `--st-radius`（`8px`）：默认按钮、卡片
- `--st-radius-lg`（`12px`）：菜单、弹窗、大表面
- `9999px`：仅用于胶囊、头像与圆形图标按钮

## 控件与交互（Components）

- 默认控件高度 `36px`（`--st-control-height`），小号 `28px`，大号 `40px`。
- 每个视图只保留一个主操作按钮（Primary），其余操作使用默认或幽灵按钮；危险操作使用 `--st-color-error`。
- 所有可交互元素必须有清晰的 `:focus-visible` 焦点环。
- 核心定制交互（首页输入条、画布节点、连线、飞入动画）保持独立语义化样式；通用表单/弹窗/菜单控件可使用 `components/ui/` 下的基础组件。

## Do's & Don'ts

- **Do**：始终读取 `--st-*` 语义变量，保证浅色/深色自动适配。
- **Do**：为所有数据区域设计完整四态：空态、加载态、错误态、成功态。
- **Do**：保证正文对比度满足 WCAG AA（≥ 4.5:1），不要只用颜色区分状态（需配图标或文案）。
- **Don't**：不要在业务组件中硬编码十六进制色值。
- **Don't**：不要把 `colorBg*` 表面色和 `colorText*` 文本色混用。
- **Don't**：不要把带完整边框阴影的通用表单组件直接套进已有外框的复合容器（如 `.landing-form`）。
