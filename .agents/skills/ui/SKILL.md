---
name: ui
description: spaceThink 界面规范。改样式、布局、组件或主题时先读 DESIGN.md 与 DESIGN.dark.md，只用 --st-* 语义变量。
---

# UI

改 `app/`、`features/`、`components/` 里的界面时遵守本技能。色值与尺度以仓库根目录的 [DESIGN.md](../../../DESIGN.md)（浅色）和 [DESIGN.dark.md](../../../DESIGN.dark.md)（深色）为准，变量定义在 `app/globals.css`。

## 颜色

- 用 `var(--st-color-text)`、`var(--st-color-bg-container)` 这类语义变量。不要把 DESIGN 文档里的十六进制写进组件。
- 文本用 `--st-color-text` → `--st-color-text-quaternary` 区分层级。表面用 `--st-color-bg-layout`、`--st-color-bg-container`、`--st-color-bg-elevated`，不要和文本色互换。
- 主操作和焦点用 `--st-color-accent`。成功、警告、错误、信息只用对应的功能色。

## 尺度

- 间距只用 4 / 8 / 12 / 16 / 20 / 24 / 32（`--st-space-*`）。
- 圆角只用 `--st-radius-xs`（4）、`--st-radius-sm`（6）、`--st-radius`（8）、`--st-radius-lg`（12）。同一视图不混用尖角和大圆角。
- 控件高度默认 `--st-control-height`（36px），小号 28px，大号 40px。

## 组件

- 首页输入条、画布节点、飞入动画继续用项目自己的类（如 `.landing-input`）。外层容器已经有边框时，内部输入框保持无边框、透明背景。
- 设置弹窗、菜单等还没有专门设计的通用控件可以用 `components/ui/`。
- 每个视图只放一个主按钮。可聚焦元素要有 `:focus-visible` 焦点环。动效尊重 `prefers-reduced-motion`。
