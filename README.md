# spaceThink

把 AI 对话长成一棵学习树：**主干往下走课程，旁枝向右解决临时好奇**。分支只继承到分叉点为止的上下文，因此追问新概念不会弄丢主线，也不会污染主线。

本项目已迁移为 **Next.js App Router + React + TypeScript**，并集成 Vercel Analytics，可直接部署至 Vercel。当前仍是本地优先 MVP：会话与消息保存在浏览器 IndexedDB，模型配置/API Key 保存在 localStorage。

## 本地开发

需要 Node.js 20.9+。

```bash
npm install
npm run dev
``

访问 http://localhost:3000。首次使用点击「模型接口」，配置 OpenAI 兼容服务商的 Base URL、模型名和 API Key。预设支持 DeepSeek、智谱 GLM、OpenAI、OpenRouter。

## Vercel 部署

1. 在 Vercel 选择 Add New → Project，导入 `chaojiangcn/spaceThink`。
2. 选择生产分支 `main`。
3. Framework Preset 选择 Next.js；Install/Build 命令保持默认（`npm install` / `next build`）。Output Directory 保持默认。
4. Deploy。部署后可在 Project Settings → Domains 绑定域名；Analytics 已接入根布局，需在 Vercel 项目中启用 Web Analytics 才能查看数据。

当前不需要服务端环境变量或数据库。模型请求仍由浏览器直连用户选择的服务商，Key 不经过本项目服务器。请注意浏览器本地 Key 的 XSS/扩展风险。未来如增加服务端代理，必须加入身份认证、限流和目标地址白名单/SSRF 防护。

## 保留的核心能力

- 主题树与 IndexedDB 持久化；
- 会话节点任意分叉；分支只继承到父会话的分叉消息；
- 画布缩放、平移、适应视图；主干向下、旁枝向右布局；
- 选中文字引用或深入了解；
- OpenAI 兼容接口 SSE 流式输出；
- 首页输入框飞入新节点的过渡动画。

## 当前边界

目前仍是单设备本地数据，不包含账号、多端同步、云端会话存储、服务端模型代理。后续可增加 Markdown/JSON 导出、概念卡片、上下文预算、子树管理、搜索和多端同步。

## 项目结构

```text
app/                         # Next.js App Router：页面、布局与全局样式
features/
  workspace/                 # 学习树工作区、画布与节点
  landing/                   # 首页主题输入
  settings/                  # 模型接口设置
lib/                         # LLM 调用、分支上下文、Dexie IndexedDB 与领域类型
public/                      # 静态资源
```

业务代码按功能归入 `features/`；`app/` 只负责路由和页面入口。通用 UI 组件后续放在 `components/`，跨业务复用的 React Hooks 放在 `hooks/`。


## Continuous integration

GitHub Actions runs `npm install` and `npm run build` on pushes to `main` and `nextjs-vercel`, and can also be started manually.
