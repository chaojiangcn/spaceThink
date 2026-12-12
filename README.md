# spaceThink

**Turn linear AI conversations into a visual, branching space for knowledge exploration.**

spaceThink is an AI-powered workspace for exploring ideas beyond the limits of a single chat thread. When an answer introduces an unfamiliar concept or an interesting question, you can branch from the exact point where it appeared, investigate that direction independently, and return to the original discussion without losing your place.

> Explore a new question without losing the question you started with.

[简体中文说明](#简体中文)

## Why spaceThink?

Most AI chat interfaces organize research as one ever-growing message list. As a conversation moves into side topics, the original question and useful context get buried. Different lines of inquiry become mixed together, and returning to an earlier point takes effort.

spaceThink makes the structure of exploration visible:

- Keep the main conversation intact.
- Create a branch from a specific message or selected passage.
- Continue the new line of inquiry in its own conversation context.
- See where each branch came from.
- Return to the parent conversation and the original branching point.

## How it works

Imagine asking an AI assistant: **How do large language models generate responses?** The answer mentions Transformers, attention, token prediction, and embeddings. You realize that attention is unfamiliar and want to understand Query, Key, Value, and self-attention.

Instead of extending the original thread with a long series of side questions:

1. **Spot a knowledge gap** in an AI response.
2. **Start a branch** from the relevant message or selected text.
3. **Explore independently** in a separate conversation.
4. **Return to the parent** and resume from the original branching point.
5. **Branch again** whenever another question deserves its own exploration.

Branches retain the upstream context needed to understand the question, up to the selected source message. Their subsequent messages remain independent and do not alter the parent conversation.

## Core concepts

| Concept | Description |
| --- | --- |
| **Main topic** | The central subject and its primary conversation. |
| **Branch** | An independent exploration path created from a message in a parent conversation. |
| **Node** | A conversation with its own message history and context. Main topics and branches are both represented as nodes. |
| **Workspace** | The visual canvas that organizes nodes, shows their relationships, and lets you navigate the exploration. |

## Product principles

- **Knowledge first, chat history second.** The canvas should help people understand how ideas connect, not merely display messages in a different layout.
- **The main thread stays intact.** Exploring a side topic must not overwrite or disrupt the original conversation.
- **Branches have explicit origins.** Every branch should retain a clear relationship to the message or passage that inspired it.
- **Independent context, visible relationships.** Each node has its own conversation while the parent-child relationship remains clear.
- **Exploration is recursive.** Any main topic or branch can become the starting point for another branch.
- **Return to the moment, not just the transcript.** Switching back should help restore the relevant message and exploration position.

## Features

- Visual conversation canvas built with React Flow (@xyflow/react).
- Independent main and branch conversations with upstream context inherited to the branch point.
- Create a branch from selected text in an AI response and continue exploring that passage.
- Create a new branch from the latest conversation response.
- Recursive branch trees with collapse, expand, and branch deletion.
- Canvas node dragging, pan, zoom, fit-to-view, and focus navigation.
- Persistent node positions, collapsed state, and viewport per topic.
- Search across topic titles and conversation messages, with navigation to matching nodes.
- Independently scrollable message areas with selectable and copyable text.
- Markdown rendering for common content such as headings, lists, quotes, code blocks, tables, and links.
- Streaming responses through OpenAI-compatible chat completion APIs.
- Failed responses remain visible in the local conversation history.
- The first research prompt is sent automatically after the landing composer transitions into the canvas.
- If no API key is configured, the app prompts for model settings and resumes sending the pending prompt after the configuration is saved.

## Getting started

### Requirements

- Node.js 20.9 or later
- pnpm 9.15.5 (the version declared in package.json)

### Install and run

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

### Configure an AI provider

On first use, enter a research question and start exploring. If no API key has been configured, spaceThink opens the model settings dialog. Choose a provider, enter its API key, and save; the pending question is then sent automatically.

The built-in presets are:

| Provider | Default model |
| --- | --- |
| DeepSeek | deepseek-chat |
| Zhipu GLM | glm-4-flash |
| OpenAI | gpt-4o-mini |
| OpenRouter | deepseek/deepseek-chat |

You can also enter a custom OpenAI-compatible Base URL and model name.

## Deployment

spaceThink can be deployed to Vercel:

1. Import chaojiangcn/spaceThink as a Vercel project.
2. Use main as the production branch.
3. Select Next.js as the framework preset.
4. Keep the default output directory. The repository's vercel.json configures the install and build commands.
5. Deploy the project.

No server-side database or environment variables are required by the current implementation. Vercel Web Analytics is included in the root layout; enable Web Analytics in the Vercel project to view analytics.

## Data, privacy, and security

- Conversations, topic metadata, and canvas layout are stored locally in the browser using IndexedDB via Dexie.
- Model requests are sent directly from the browser to the provider selected by the user.
- The API key is stored in the browser's local storage and is not sent to the spaceThink application server.
- This architecture does not currently provide accounts, cloud conversation storage, cross-device synchronization, or cloud backups.
- Browser-stored API keys can still be exposed by malicious scripts or browser extensions. Only use this application in a browser environment you trust.

If a server-side model proxy is introduced in the future, it should include authentication, rate limiting, and strict destination allowlisting / SSRF protection.

## Technology

| Area | Technology |
| --- | --- |
| Framework | Next.js 15 with App Router |
| UI | React 19, Tailwind CSS 4, and shadcn/ui patterns |
| Canvas | React Flow 12 |
| Motion | Motion |
| Icons | Lucide via lucide-react |
| Local persistence | Dexie / IndexedDB |
| AI API | OpenAI-compatible Chat Completions with SSE streaming |
| Deployment and analytics | Vercel |

The canvas interaction layer is built on React Flow rather than a custom graph engine. Product-specific behavior—conversation nodes, branch relationships, context assembly, and local persistence—lives in the application layer.

## Project structure

```text
app/                         # Next.js App Router entry points and global styles
components/                  # Shared UI components
features/
  landing/                   # Landing page and initial research composer
  settings/                  # AI provider and model settings
  workspace/                 # Canvas, conversation nodes, and exploration workspace
lib/                         # LLM client, context assembly, and local database
public/                      # Static assets
types/                       # Shared domain types
```

Feature-specific code belongs in features/; app/ is kept focused on routing, layout, and page entry points.

## Current limitations

spaceThink is currently a local-first, single-device application. The following capabilities are not implemented:

- User accounts and multi-device synchronization
- Cloud-stored conversations and cloud backup
- Server-side model proxy or node-level model routing
- Collaborative editing
- Server-side knowledge retrieval
- Full CommonMark / GitHub Flavored Markdown coverage

The current Markdown renderer supports common formats, but it is not a complete CommonMark or GFM implementation.

## Core acceptance checklist

Before a release, verify the complete exploration workflow:

1. Create a topic from the landing page and send the first prompt; confirm that the composer transitions into the main node and sends automatically.
2. Repeat the first-use flow without an API key; confirm that model settings open, and saving a valid key automatically resumes the pending prompt.
3. Select a concept in an AI response and create a branch; confirm that the branch inherits the required context up to the source message.
4. Continue the branch for multiple turns and create a child branch; confirm that conversation contexts remain independent.
5. Return to the parent; confirm that the original branching message is brought back into view and the parent conversation remains unchanged.
6. Collapse and expand branches, drag nodes, pan and zoom the canvas, scroll messages, and select/copy text; confirm that these interactions do not interfere with one another.
7. Delete a branch; confirm that only that branch and its descendants are removed.
8. Reload the page or reopen a topic; confirm that messages, node positions, viewport, and collapsed state are restored.
9. Test an invalid API key, network interruption, and streaming failure; confirm that errors remain visible and the user can continue the conversation.

## Continuous integration

GitHub Actions runs the Next.js build on pushes to main and nextjs-vercel, and supports manual runs. The workflow uses the project's pnpm setup:

```bash
pnpm install --no-frozen-lockfile
pnpm run build
```

---

## 简体中文

**spaceThink 是一个面向知识探索的 AI 可视化工作空间。**

它希望解决线性 AI 对话中的一个问题：当回答引出新的概念或知识盲区时，用户需要深入探索，但又不应该因此打断或丢失原来的研究主线。

### 核心体验

- **主体会话保持完整**：原始问题和研究进度不会被旁支讨论挤走。
- **从具体位置发起分支**：可以从 AI 回复中的消息或选中文字创建独立探索。
- **分支上下文独立**：分支继承来源位置之前必要的上下文，后续讨论独立发展。
- **关系清晰、随时回溯**：通过画布查看分支来源，并返回父会话的原始位置。
- **探索可以继续分叉**：主体和分支都可以成为下一次探索的起点。

### 本地运行

环境要求 Node.js 20.9+ 和 pnpm 9.15.5。

```bash
pnpm install
pnpm dev
```

访问 http://localhost:3000。首次使用时输入研究问题；如果尚未配置 API Key，系统会打开模型设置。选择服务商并保存有效配置后，会自动发送刚才的问题。

### 当前实现

- 基于 React Flow 的可视化探索画布；
- 主体与分支独立会话、按分叉位置继承上下文；
- 选中文字深入探索、递归分支、折叠与删除；
- 节点位置、画布视口和折叠状态本地持久化；
- 主题和消息搜索、Markdown 常见格式、SSE 流式回复；
- 使用 Dexie / IndexedDB 在浏览器本地保存数据。

### 当前边界

当前版本是单设备本地应用，暂不包含账号体系、多端同步、云端会话存储、云端备份、协作编辑、服务端模型代理和服务端知识检索。API Key 保存在浏览器本地存储中，仍需注意浏览器脚本和扩展带来的安全风险。

### 项目目标

**深入一个新问题，不应该让用户丢失正在研究的原问题。**

spaceThink 希望让 AI 对话从一条不断增长的消息列表，变成一张可以展开、关联和回溯的知识探索空间。
