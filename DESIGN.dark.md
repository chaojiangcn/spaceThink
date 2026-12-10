---
version: 1.0
name: spaceThink (Dark)
description: spaceThink 设计系统深色主题（Dark），移植并适配自 LobeHub (DESIGN.dark.md)。与 DESIGN.md 共用完全相同的语义 Token 名称，仅替换色值。排版、间距、圆角、控件高度、阴影、动效与组件规范与 DESIGN.md 完全一致。
colors:
  # 语义色（深色默认）
  colorPrimary: '#eeeeee'             # 默认单色主操作（深色下近白）
  colorAccent: '#6b8dff'              # spaceThink 品牌强调色（深色提亮以保证可读性）
  colorSuccess: '#c4f042'             # 成功（深色下提亮为亮绿）
  colorWarning: '#ffb224'             # 警告
  colorError: '#f4416c'               # 错误（深色下偏红）
  colorInfo: '#60b1ff'                # 信息提示
  # 文本色阶 — 实色中性灰
  colorText: '#ffffff'                # 主文本与图标
  colorTextSecondary: '#aaaaaa'       # 次要文本、标签
  colorTextTertiary: '#6f6f6f'        # 占位符、辅助说明
  colorTextQuaternary: '#555555'      # 禁用态
  # 表面色阶 — 深色下“越高越亮”
  colorBgLayout: '#000000'            # 页面画布底色（最深）
  colorBgContainer: '#0d0d0d'         # 主卡片 / 面板表面
  colorBgContainerSecondary: '#070707' # 次级柔和表面
  colorBgElevated: '#1a1a1a'          # 浮层、菜单、弹窗（最高、最亮）
  colorBgSpotlight: '#2d2d2d'         # Tooltip 背景
  # 边框与填充 — 透明白色阶
  colorBorder: '#202020'              # 强边框
  colorBorderSecondary: '#1a1a1a'     # 默认分割线 / 柔和边框
  colorFill: 'rgba(255, 255, 255, 0.16)'
  colorFillSecondary: 'rgba(255, 255, 255, 0.1)'
  colorFillTertiary: 'rgba(255, 255, 255, 0.06)'   # Hover 轻底色
  colorFillQuaternary: 'rgba(255, 255, 255, 0.02)' # Active 轻底色
---

# spaceThink (Dark)

本文件为 [DESIGN.md](./DESIGN.md) 的深色主题配套规范。除色值外，所有排版、间距、圆角、阴影、动效与组件规则均与浅色主题完全一致。

## 深色模式要点

- **表面越浮起越亮**：画布底色 `--st-color-bg-layout` 为纯黑 `#000000`，主面板 `--st-color-bg-container` 为 `#0d0d0d`，浮层与弹窗 `--st-color-bg-elevated` 为 `#1a1a1a`。不要压平表面层级。
- **文本使用实色灰阶**：`#ffffff` → `#aaaaaa` → `#6f6f6f` → `#555555`，而非半透明白，保证在任意深色表面上对比度稳定。
- **交互填充使用半透明白**：`--st-color-fill-tertiary`（6% 白）做 Hover，`--st-color-fill-quaternary`（2% 白）做 Active。
- **功能色针对深色提亮**：成功、警告、错误、信息色与品牌强调色在深色下均采用更高明度的色值，组件只需读取语义变量即可自动切换。
