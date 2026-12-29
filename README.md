# jeminw 操作文档（jdoc）

jeminw 节点式 AI 创作工作台的**完整操作文档站**，基于 Hugo 构建。

架构上把「内容」与「主题 / 样式」拆开：

- **jdoc（本仓）**：只放文档内容 `content/` 与站点配置 `hugo.toml`，通过软链引用主题；
- **themes 仓（本机 `/Volumes/About/themes`）**：
  - `doc/`：文档站 Hugo 主题（`layouts/` 模板 + `assets/js/doc.js`），**主题内不写样式**；
  - `css/`：文档站用到的全部样式（12 个共享样式 + Markdown 排版 + 文档适配层），由 `doc/static/css` 软链引用。

视觉与 jeminw 应用共用同一套全局样式与莫兰迪·浅主题，整体保持大圆角、大间距、留白充足的风格。

- 本地预览：<http://127.0.0.1:1313/>
- 工作台地址（文档页右上角按钮）：<http://localhost:5180/>
- 文档版本：v0.1（草稿，随产品迭代）

---

## 1. 快速开始

依赖 **Hugo Extended ≥ 0.147**（用到 Pipes 资源指纹与 `resources.Get`）。
本机可执行文件在 `/opt/homebrew/bin/hugo`，非交互 shell 需先补 PATH：

```bash
cd /Volumes/About/jdoc
export PATH=/opt/homebrew/bin:$PATH

# 首次运行：确保 jdoc/themes 软链指向主题仓根（该目录下应有 doc/ 与 css/）
ln -sfn /Volumes/About/themes themes

# 本地开发预览（含草稿、监听重建）
hugo server -D --port 1313 --bind 127.0.0.1
# 打开 http://127.0.0.1:1313/

# 生产构建（产物输出到 public/，已被 .gitignore 忽略）
hugo --minify
```

> `themes/doc/static/css` 是指向 `../../css` 的**相对软链**，Hugo 构建时会跟随它，把 `themes/css/` 原样发布到 `public/css/`，无需复制文件。

---

## 2. 目录结构

### jdoc（内容仓，只保留内容与配置）

```
jdoc/
├── hugo.toml                  # 站点配置：theme="doc"、菜单、Markdown/高亮、params
├── content/
│   ├── _index.md              # 首页内容（首页模板主要读 config，此文件仅占位）
│   └── docs/
│       ├── _index.md          # /docs/ 文档总览（阅读路径 + 文档约定）
│       ├── getting-started/   # 01 快速开始（page bundle，index.md）
│       ├── home-composer/     # 02 首页与一句话直建
│       ├── workspace-canvas/  # 03 工作区与画布
│       ├── creation-nodes/    # 04 节点 gen/edit/post
│       ├── node-flows/        # 05 节点流与典型链路
│       ├── project-library/   # 06 我的资产 / 项目库
│       ├── node-library/      # 07 我的资产 / 节点库
│       ├── media-library/     # 08 我的资产 / 媒体库
│       ├── elements-library/  # 09 我的资产 / 元素库
│       ├── supply-market/     # 10 供需市场
│       ├── billing-account/   # 11 计费、账号与设置
│       └── faq/               # 12 常见问题
└── themes -> /Volumes/About/themes   # 软链：主题仓根（内含 doc/ 与 css/）
```

### themes 仓（`/Volumes/About/themes`）

```
themes/
├── doc/                       # Hugo 主题（不含样式文件）
│   ├── theme.toml
│   ├── layouts/
│   │   ├── index.html         # 首页：Hero + 章节卡片 + 特性卡
│   │   ├── _default/
│   │   │   ├── baseof.html    # 全局骨架：<html theme="morandi-light">
│   │   │   ├── list.html      # /docs/ 总览：左导航 + 正文 + 横向卡片
│   │   │   └── single.html    # 文档页：左章节树 + 正文 + 右本页目录
│   │   └── partials/
│   │       ├── head.html      # 按序引入 /css/*.css（样式本体在 themes/css）
│   │       ├── doc-header.html# 毛玻璃顶栏 + 主导航 + 工作台按钮
│   │       ├── doc-footer.html
│   │       └── docs-nav.html   # 左侧章节树（自动按 weight 生成）
│   ├── assets/js/doc.js       # 移动端导航 + 右侧 TOC scrollspy（无依赖）
│   ├── static/css -> ../../css  # 相对软链：把 themes/css 发布为站点 /css/
│   └── scripts/setup-links.sh  # 旧版软链脚本（已废弃，仅留存参考）
└── css/                       # 文档站全部样式（实体维护）
    ├── tokens.css             # 设计令牌
    ├── theme-morandi-light.css
    ├── theme-morandi-brown.css
    ├── theme-gold.css
    ├── theme-dark.css
    ├── theme-light.css
    ├── aliases.css
    ├── base.css
    ├── layout.css
    ├── components.css
    ├── utilities.css
    ├── subpage.css
    ├── doc-override.css       # 文档站适配层（重点维护文件）
    └── markdown/
        └── github-markdown-light.css
```

---

## 3. 样式机制（重要）

样式**集中在主题仓 `themes/css/`**，`doc` 主题内不写样式，只在 `layouts/partials/head.html` 用
`<link rel="stylesheet" href="{{ "css/xxx.css" | relURL }}">` 引用；
`doc/static/css -> ../../css` 让 Hugo 把该目录发布到站点 `/css/`。

引入顺序严格对齐 jeminw `src/css/import.css`（但不引入 `import.css` 本身，也不引入 `shape.css`）：

`tokens.css` → 5 套 `theme-*.css`（morandi-light / morandi-brown / gold / dark / light）
→ `aliases.css` → `base.css` → `layout.css` → `components.css` → `utilities.css` → `subpage.css`，
最后是 `markdown/github-markdown-light.css` 与 `doc-override.css`。

两个关键约定：

1. **`<html theme="morandi-light">`**：`theme-morandi-light.css` 的变量挂在 `:root[theme="morandi-light"]` 下，
   必须在 `<html>` 上显式设置该属性，莫兰迪·浅变量（主色 `#5f7a6b`、底色 `#f4f3ee / #edece5`）才会生效。
2. **唯独不引入 `shape.css`**：该文件是应用内的全局去边框收口层（`*,*::before,*::after { border:0 !important }`），
   会抹掉文档表格、代码块、引用块所需的边框。文档站的边框与排版统一在 `doc-override.css` 中管理。

### 适配层 `themes/css/doc-override.css`

jeminw 的 `base.css / layout.css` 是为**应用内部滚动壳**设计的，直接用于文档站会有冲突，适配层已做解除与重排：

- 解除 `html,body{user-select:none}`、`main{min-height:calc(100vh-74px);overflow-y:auto}`、`body{border-radius}` 等应用壳约束；
- 以 `.markdown-body` 作用域恢复文档排版（标题、链接、列表、引用、表格、代码、图片、勾选框）；
- 实现 Hero、章节卡片、特性卡、三栏文档布局、左侧章节树、右侧 TOC、面包屑、上一篇/下一篇、页脚；
- 响应式断点：`1240px` 隐藏右栏 TOC、`960px` 隐藏左栏并启用抽屉导航、`560px` 收紧 Hero 与卡片。

> 若后续 jeminw 源样式改动导致文档站某元素异常，**优先在 `themes/css/doc-override.css` 用更高特异性覆盖**。
> 注意：`themes/css/` 目前是 jeminw `src/css/` 的一份**快照副本**；待三仓（lehuye / jeminw / jdoc）设计令牌
> 统一为版本化共享包后，再把这里收口为依赖引用，避免长期两份漂移。

### 代码块配色

`hugo.toml` 中 `markup.highlight` 使用 `noClasses = true` + `style = "github"`，chroma 会在 `<pre>` 与
token 上输出**内联浅色样式**。`doc-override.css` 用 `!important` 把 `pre` 背景统一为燕麦浅底
（`var(--color-bg-secondary)`），并把无内联着色的 `code` 文本回退为深色，保证浅底可读。
若以后改为 class 模式高亮，需同步调整这一段。

---

## 4. 主题与共享仓原则

- 文档站使用**自有 `doc` 主题**，不再依赖 `blog` 主题；原 blog 自带的 GitHub Markdown 排版资产已复制到
  `themes/css/markdown/github-markdown-light.css`。
- `themes/` 是独立 git 仓（本机 `/Volumes/About/themes`），`doc/` 与 `css/` 都在其中维护；
  仓内原有的 `blog/`、`official/` 为其他 Hugo 主题，勿误改。
- 旧版 blog 主题捆绑的 **Tailwind CDN、FontAwesome、AOS、百度统计、评论、付费授权（淘宝/授权码）与阅读进度脚本均未引入**
  （`doc` 主题的 `head.html` / `baseof.html` 不加载它们）。

---

## 5. 新增 / 修改文档章节

每章是一个 **page bundle**：`content/docs/<slug>/index.md`，front matter 示例：

```yaml
---
title: "快速开始"
chapter: "01"            # 左侧导航与首页卡片显示的编号
weight: 10               # 排序：左栏、首页卡片、上一篇/下一篇均按 weight 升序
description: "一句话摘要，用于首页卡片、列表页与 SEO。"
date: 2026-12-27
draft: false
---
```

- 左侧章节树由 `themes/doc/layouts/partials/docs-nav.html` 自动列出 `Section "docs"` 的全部 `RegularPages` 并按 `weight` 排序，**新增章节无需改导航模板**。
- 顶部主导航在 `hugo.toml` 的 `[menu] [[menu.main]]` 手动维护（仅放最常用入口）。
- 章节内的二级/三级标题（`##` / `###`）会自动进入右侧「本页目录」（TOC 范围 2–4 级）。
- 截图：优先放在 bundle 目录内用相对路径引用；若要用 `/shots/xxx.png` 绝对路径，放到 `themes/doc/static/shots/`。
  尚未补图的位置沿用现有 `.shot` 虚线占位块（见 `creation-nodes` 等篇），后续替换即可。
- 文档内容以 `/Volumes/About/jeminw` **当前代码为准**（节点定义 `src/flow/utils/nodeTypes.js`、
  快捷键 `shortcuts.js`、画布观感 `canvasLook.js`、计费能力 `handle/routes/gen/capability.js` 等）。
  价格、模型、市场开放范围等易变信息，统一用「以实际界面 / 后端下发为准」对冲，不要写死易过期数值。

---

## 6. 软链与跨机说明

当前有一个跨目录的绝对路径软链，外加主题内一个相对软链：

- `jdoc/themes` → `/Volumes/About/themes`（**绝对路径**，依赖本机目录布局，换机需重建）；
- `themes/doc/static/css` → `../../css`（**相对路径**，随 themes 仓整体移动仍有效）。

换机、移动仓库或软链失效后，按实际路径重建 `jdoc/themes` 即可：

```bash
ln -sfn /Volumes/About/themes /Volumes/About/jdoc/themes
```

> **公开仓注意**：jdoc 是 GitHub public 仓，`jdoc/themes` 这种绝对路径软链**不能直接提交**
> （Git 会以 mode `120000` 记录，且他人 clone 后路径失效）。首次推送前需把 `themes` 软链加入
> `.gitignore` 并在 README 说明本地准备方式，或改用 Hugo Module / git submodule / 构建时拉取主题仓。

---

## 7. 部署

`hugo --minify` 产出纯静态文件到 `public/`，可托管到任意静态平台（Nginx / GitHub Pages / OSS 等）。
部署前修改：

- `hugo.toml` 的 `baseURL` 为正式域名（候选 `https://doc.jeminw.cn/`）；
- `params.appURL` 为线上 jeminw 工作台地址（候选 `https://jeminw.cn`）；
- `params.analyticsScript`（如需统计）再接入，当前为空。

---

## 8. 已知待办

- 各章 `.shot` 截图占位待按真实界面补齐（优先：节点、节点流、画布、头像裁剪、设置面板）。
- 站点尚未做 git commit；`public/` 与缓存已在 `.gitignore` 忽略。
- 公开前脱敏：README / FAQ / `hugo.toml` 中的本机绝对路径、内部 alias、localhost 与运维信息需清理；并确定 LICENSE（代码 MIT / 文档 CC BY 4.0 等）。
- 字体：`base.css` 通过绝对路径引用 `/fonts/zpix.woff2`、`/fonts/jexel.woff`，当前文档站未携带字体（回退系统字体）；如需像素字体，把字体放入 `themes/doc/static/fonts/` 并确认公开仓字体许可与体积（zpix 约 0.95 MB）。
- 响应式断点已写（1240 / 960 / 560px），建议在真实手机宽度再过一遍抽屉导航与表格横向滚动。
- 文档计费篇已写入「创作组全节点（含 edit/post）均经 handle 后端闸门计费、前端不记账」的口径；
  jeminw / handle 工作区中与该口径相关的代码改动尚未提交，提交时请按功能拆分。
- `themes/css` 是 jeminw 样式快照，后续与 lehuye / jeminw 三仓设计令牌统一为版本化共享来源。
