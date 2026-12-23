# 书架 InkShelf

> 面向 **飞牛 OS（fnOS）、NAS 与家庭服务器** 的轻量自托管漫画阅读器。  
> 服务端零第三方 npm 依赖，打开浏览器即可使用，电脑、平板、手机实时同步书架、收藏与阅读进度。

[![Docker](https://img.shields.io/badge/Docker-amd64%20%7C%20arm64-2496ED?logo=docker&logoColor=white)](https://github.com/chengfa2333/inkshelf/pkgs/container/inkshelf)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Version](https://img.shields.io/badge/Version-v2.22.2-3b82f6)](./package.json)

---

## 目录

- [核心功能](#-核心功能)
- [3 分钟快速部署](#-3-分钟快速部署)
  - [第一步：准备漫画目录](#第一步准备漫画目录)
  - [第二步：部署启动（飞牛图形界面 / Docker Compose / 本地运行）](#第二步部署启动)
  - [第三步：首次访问与初始化](#第三步首次访问与初始化)
- [环境变量说明](#-环境变量说明)
- [日常使用指南](#-日常使用指南)
  - [快捷键速查](#快捷键速查)
  - [自动更新与手动更新](#自动更新与手动更新)
  - [使用 ComicInfo.md 管理元数据](#使用-comicinfomd-管理元数据)
  - [数据备份与安全说明](#数据备份与安全说明)
- [支持格式](#-支持格式)
- [常见问题](#-常见问题)
- [更新日志](#-更新日志)

---

## ✨ 核心功能

### 🎨 现代化书架与流畅动效
- **统一黑曜石毛玻璃界面**：60fps GPU 加速动效，支持卡片交错入场、封面渐显、平滑抽屉与收藏微交互。
- **高密度封面墙与多维筛选**：支持按 **类型**（日漫 / 国漫 / 韩漫 / 条漫 / 同人志 / 画集 / 轻小说等）、**年龄分级**、**收藏状态**、**阅读进度** 组合筛选，支持按名称、作者、字母、数字、中文拼音、更新时间排序。
- **自定义书架**：自由新建、编辑、删除自定义书架，一部作品可同时归属多个书架。
- **个性化外观**：支持自定义应用名称、界面字体、字号和侧边栏宽度。

### 📖 沉浸式多模式阅读器
- **四种阅读模式**：单页、双页、上下连续滚动（条漫）、水平连续滚动。
- **方向感知翻页动效**：支持 **日漫右开（RTL）** 与 **欧美左开（LTR）**，翻页过渡自动匹配阅读方向。
- **灵活缩放与主题**：支持原始大小 / 适配宽度 / 适配高度 / 适配屏幕、自由缩放与双击放大；提供 **沉浸黑 / 柔和白 / 暖纸色** 三种背景主题。
- **不遮挡画面的固定控制栏**：支持进度条拖动预览、页码直达跳转、右侧页面缩略列表、末页一键跳转下一话。

### 🗂️ 强大的元数据与封面管理
- **全字段编辑**：支持在网页端直接编辑显示标题、原标题、排序标题、作者、社团、原作（同人志）、标签、简介、状态、出版日期、语言和多个外网来源链接。
- **自定义封面**：默认使用第一页或目录中的 `cover.*`，也支持上传本地图片（最大 10 MB）或填写图片 URL。
- **`ComicInfo.md` 双向同步**：自动读取系列及章节压缩包内的 `ComicInfo.md` / `metadata.md`，网页修改后自动写回系列目录的 Markdown 文件。

### 👥 多用户与权限隔离
- **内置账号与用户组**：首次访问引导创建管理员账号；管理员可创建多个用户与用户组，精细控制每个用户组可见的漫画范围。
- **数据完全独立**：每个账号拥有独立的阅读进度、收藏夹和阅读历史时间线，互不干扰。
- **安全防护**：密码采用异步 `scrypt` 加盐哈希存储，内置登录失败限速防爆破；同时兼容旧版 HTTP Basic 模式。

### 📦 低内存流式读取与下载
- **即放即看**：支持图片文件夹与 `.cbz` / `.zip` 压缩包，同一目录下的多个压缩包会自动合并为同一系列的不同章节。
- **流式解压**：图片和下载包均采用流式传输，不把整本漫画加载进内存，低配 NAS 也能流畅运行。
- **一键下载**：支持在详情页下载整部漫画、在阅读器下载当前章节（文件夹会自动打包为 `.cbz`）。

---

## 🚀 3 分钟快速部署

### 第一步：准备漫画目录

在你的 NAS / 飞牛 OS 中准备好存放漫画的文件夹（例如 `/vol2/1000/Comics`）。  
InkShelf 支持以下任意目录结构，**无需改变你原有的整理习惯**：

```text
Comics/
├── 星海巡航记/                 # 方式 1：图片文件夹（单本漫画）
│   ├── cover.jpg              # 可选：自定义封面
│   ├── ComicInfo.md           # 可选：元数据说明
│   ├── 001.jpg
│   └── 002.jpg
├── 单行本.cbz                  # 方式 2：单个 CBZ / ZIP 文件
└── 某长篇系列/                 # 方式 3：多章节系列（自动按文件名自然排序）
    ├── cover.png              # 可选：系列封面
    ├── 第01话.cbz
    ├── 第02话.cbz
    └── 第03话.cbz
```

---

### 第二步：部署启动

#### 方式 A：飞牛 OS（fnOS）Docker 图形界面部署（推荐新手）

1. 打开飞牛 OS 桌面上的 **Docker** 应用，点击左侧 **Compose** → **新增项目**。
2. 填写项目名称（如 `inkshelf`）和路径，选择 **创建 docker-compose.yml**，将下方配置完整粘贴进去：

```yaml
services:
  inkshelf:
    image: ghcr.io/chengfa2333/inkshelf:latest
    pull_policy: always
    container_name: inkshelf
    restart: unless-stopped
    init: true
    labels:
      com.centurylinklabs.watchtower.enable: "true"
    ports:
      - "14777:14777"
    environment:
      TZ: Asia/Shanghai
      COMICS_DIR: /comics
      DATA_DIR: /data
      AUTO_SCAN_INTERVAL: "60"
      INKSHELF_UPDATE_TRIGGER_URL: http://watchtower:8080/v1/update
      WATCHTOWER_HTTP_API_TOKEN: inkshelf-watchtower-token
    volumes:
      # ⬇️ 只改这一行冒号左边的路径，换成你飞牛上真实的漫画文件夹路径
      - /vol2/1000/Comics:/comics:rw
      - inkshelf_data:/data
    security_opt:
      - no-new-privileges:true

  # 可选：自动更新服务（每小时检查一次新版本并自动更新 InkShelf）
  watchtower:
    image: containrrr/watchtower:1.7.1
    container_name: inkshelf-watchtower
    restart: unless-stopped
    environment:
      TZ: Asia/Shanghai
      WATCHTOWER_LABEL_ENABLE: "true"
      WATCHTOWER_CLEANUP: "true"
      WATCHTOWER_POLL_INTERVAL: "3600"
      WATCHTOWER_HTTP_API_UPDATE: "true"
      WATCHTOWER_HTTP_API_PERIODIC_POLLS: "true"
      WATCHTOWER_HTTP_API_TOKEN: inkshelf-watchtower-token
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    security_opt:
      - no-new-privileges:true

volumes:
  inkshelf_data:
```

3. **重点**：把 `/vol2/1000/Comics` 改成你在飞牛文件管理中真实的漫画目录路径（可在文件管理中右键文件夹 → 复制原始路径）。
4. 勾选「创建项目后立即启动」，点击 **确定**，等待镜像拉取完成即可！

---

#### 方式 B：SSH / Docker Compose 命令行部署

```bash
# 1. 拉取项目配置
git clone https://github.com/chengfa2333/inkshelf.git
cd inkshelf

# 2. 复制环境变量模板并修改漫画目录路径
cp .env.example .env
nano .env   # 将 COMICS_PATH 修改为你的真实漫画目录

# 3. 启动服务（自动拉取 amd64/arm64 镜像并启动 Watchtower）
docker compose up -d
```

> 如希望在本地从源码自行构建镜像，可执行：`docker compose -f compose.build.yaml up -d --build`

---

#### 方式 C：本地直接运行（Node.js 20+）

适合电脑本地体验或二次开发，无需安装任何 npm 依赖：

```bash
git clone https://github.com/chengfa2333/inkshelf.git
cd inkshelf

# Linux / macOS
COMICS_DIR=./comics DATA_DIR=./data npm start

# Windows PowerShell
$env:COMICS_DIR=".\comics"; $env:DATA_DIR=".\data"; npm start
```

---

### 第三步：首次访问与初始化

1. 在浏览器打开：`http://你的NAS或设备IP:14777`
2. **创建管理员账号**：首次访问会进入初始化界面，设置管理员用户名与密码（至少 8 位）即可登录。
3. **开始阅读**：应用启动时会自动扫描漫画目录；后续新增漫画后，点击页面右上角 **「扫描」** 按钮（或等待默认 60 秒自动扫描）即可立刻显示，**无需重启容器**。

---

## ⚙️ 环境变量说明

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `INKSHELF_PORT` | `14777` | 对外访问端口（如果 14777 被占用，修改此值即可） |
| `COMICS_PATH` | — | **必填**，宿主机漫画目录的真实路径 |
| `AUTO_SCAN_INTERVAL` | `60` | 服务端自动扫描漫画目录的间隔（秒），设为 `0` 关闭 |
| `INKSHELF_ZIP_CONCURRENCY` | `2` | 同时解压 ZIP/CBZ 图片的最大并发数，低配 NAS 建议保持 `2` |
| `WATCHTOWER_POLL_INTERVAL` | `3600` | Watchtower 检查镜像更新的间隔（秒），默认每小时检查一次 |
| `APP_PASSWORD` | 留空 | **建议留空**以启用内置多账号与用户组；仅在需要旧版 HTTP Basic 认证时填写 |
| `APP_USER` | `admin` | 仅在填写 `APP_PASSWORD` 启用 Basic 兼容模式时作为用户名 |
| `TZ` | `Asia/Shanghai` | 容器时区 |

---

## 💡 日常使用指南

### 快捷键速查

| 按键 | 功能 |
| --- | --- |
| `/` | 聚焦顶部搜索框 |
| `←` / `→` | 上一页 / 下一页（自动适配右开或左开方向） |
| `Space` / `Shift + Space` | 下一页 / 上一页 |
| `F` | 切换全屏阅读 |
| `T` | 打开 / 关闭右侧页面列表 |
| `M` | 快速切换阅读模式（单页 / 双页 / 纵向 / 横向） |
| `Esc` | 关闭弹窗或退出阅读器返回书架 |

### 自动更新与手动更新

每次代码合入 `main` 分支后，GitHub Actions 会自动运行测试并构建 `linux/amd64` 和 `linux/arm64` 多架构镜像，推送至 `ghcr.io/chengfa2333/inkshelf:latest`。

- **查看与一键更新**：打开左侧菜单底部可看到当前版本号，点击 **「检查更新」** 检测新版本；发现新版本后，管理员可直接点击 **「立即更新」**，通过内网 Watchtower HTTP API 自动拉取最新镜像并重启容器，重启完成后页面自动刷新（也可访问 `/api/health` 查看版本）。
- **自动更新**：使用默认 `compose.yaml` 部署时，Watchtower 会自动检测新镜像并重启容器，**不会丢失任何账号、阅读进度与设置**。
- **手动立即更新**：
  ```bash
  docker compose pull && docker compose up -d
  ```

### 使用 `ComicInfo.md` 管理元数据

在任意漫画系列目录（或章节 `.cbz` 压缩包内）放置 `ComicInfo.md` 或 `metadata.md`，扫描后会自动导入元数据：

```markdown
---
title: 星海巡航记
originalTitle: Starlight Voyage
sortTitle: xinghaixunhangji
author: 星野遥
circle: 银河制作委员会
originalWork: 原作名称（仅同人志显示）
type: manga
ageRating: all
tags: [科幻, 冒险, 治愈]
description: 少年驾驶古董飞艇穿越星云群岛的治愈冒险物语。
---
```

- 也支持直接写中文键名（如 `作者：`、`社团：`、`原作：`、`标签：`、`类型：`、`年龄分级：`、`简介：`）。
- `type` 可选值：`manga`（日漫）、`manhua`（国漫）、`manhwa`（韩漫）、`comic`（欧美漫画）、`webtoon`（条漫）、`doujinshi`（同人志）、`artbook`（画集）、`novel`（轻小说）、`other`（其他）。
- `ageRating` 可选值：`all`（全年龄）、`teen`（青少年）、`mature`（成熟内容）、`explicit`（成人内容）、`unknown`（未分级）。
- 在网页端手动修改的字段优先级高于 Markdown，且会自动同步写回系列目录的 `ComicInfo.md`。

### 数据备份与安全说明

- **不会破坏原文件**：虽然漫画目录以 `:rw` 挂载，但应用仅在你编辑系列元数据时更新 `ComicInfo.md` / `metadata.md`，**绝不会修改、移动或删除你的漫画图片和压缩包**。
- **备份范围**：账号（`auth.json`）、阅读进度与历史（`reading-state.json`）、元数据（`metadata.json`）、自定义书架（`shelves.json`）及上传封面（`covers/`）均保存在 Docker 数据卷 `inkshelf_data` 中。定期备份该数据卷即可完整迁移。
- **公网访问建议**：如需外网访问，请优先使用 **Tailscale / WireGuard / VPN**，或通过 **HTTPS 反向代理** 暴露，切勿直接将 HTTP 端口裸露到公网。

---

## 📄 支持格式

| 格式 | 支持情况 | 备注 |
| --- | --- | --- |
| 图片文件夹 | ✅ 支持 | 支持 JPG / PNG / WEBP / GIF / AVIF / SVG |
| `.cbz` / `.zip` | ✅ 支持 | 流式解压，单页解压上限 100 MB，建议 UTF-8 文件名 |
| `.cbr` / `.rar` / `.7z` | ❌ 暂不支持 | 建议转换为 `.cbz` 或解压为文件夹 |
| ZIP64 超大压缩包 | ❌ 暂不支持 | 中央目录上限 64 MB，单包最多 65,534 个条目 |

---

## ❓ 常见问题

**Q：容器启动了，但打开书架是空的？**  
A：请检查两点：① `COMICS_PATH` 是否填成了宿主机上的**真实绝对路径**；② Docker 是否有该目录的读取权限。确认后点击右上角「扫描」即可。

**Q：能看到书架，但部分封面或页面打不开 / 显示错误卡片？**  
A：通常是压缩包损坏、加密或实际格式为 RAR/7Z 改后缀。重新打包为标准 ZIP/CBZ 即可恢复。

**Q：14777 端口已被占用怎么办？**  
A：把 `compose.yaml` 中的 `"14777:14777"` 改成 `"8090:14777"`（或在 `.env` 中设置 `INKSHELF_PORT=8090`），然后重新执行 `docker compose up -d`。

**Q：如何参与开发或运行测试？**  
A：项目要求 Node.js ≥ 20，克隆仓库后直接运行 `npm test` 即可执行全部 39 项单元测试。

---

## 📝 更新日志

### v2.22.2（最新）
- **修复封面顶部半透明遮罩**：重置 `.cover-frame::after` 继承自旧样式的 `height: 34%` 与渐变背景，让所有漫画封面恢复清晰通透显示。

### v2.22.1
- **修复侧栏展开遮挡/错位问题**：为 `.main-content` 固定网格列（`grid-column: 2`），修复展开悬浮侧边栏时右侧书架被挤入第一列导致大面积黑屏的问题，并补齐展开抽屉的全视口高度。

### v2.22.0
- **应用内一键更新**：在侧边栏「检查更新」基础上新增管理员 **「立即更新」** 功能，通过 `POST /api/update/apply` 安全调用内网 Watchtower HTTP API 立即拉取最新镜像并重启服务，重启完成后前端自动检测恢复并刷新页面。

### v2.21.1
- **左侧栏零重排丝滑抽屉**：移除桌面端侧边栏展开/收起时的 `grid-template-columns` 挤压动画，改为纯 GPU 合成层悬浮毛玻璃抽屉进出过渡；右侧漫画封面墙不再发生列数跳变、缩放抖动或整页重排。

### v2.21.0
- **低功耗 NAS / N100 虚拟机深度性能优化**：
  - 服务端新增 **Gzip 实时压缩**（JSON 与静态资源传输体积降低 75%+）、**合法 ETag 与 `304` 协商缓存**，以及 **CBZ/ZIP 封面磁盘缓存**（二次打开书架零解压、零网络盘寻道）。
  - 后台扫描新增 **文件夹元数据缓存** 与 **压缩包内置 Markdown 缓存**（缓存上限提至 2000），大幅降低 60 秒自动扫描对虚拟机 CPU 和磁盘 I/O 的占用；默认 ZIP 并发解压槽位提升至 4。
  - 前端移除数百个卡片上的 `backdrop-filter` 与 `background-attachment: fixed` 合成瓶颈，加入 `content-visibility: auto` 离屏跳过渲染、分块渐进渲染、搜索防抖与阅读器离线程 `img.decode()` 预解码。

### v2.20.0
- **现代化视觉统一**：新增黑曜石毛玻璃设计语言，统一书架页、详情页与阅读器的视觉层次与主题适配。
- **60fps 流畅动效升级**：全部动效迁移至纯 GPU 加速（`transform` + `opacity`），新增卡片交错入场、封面渐显、方向感知翻页过渡、进度条实时填充与收藏弹性反馈。

### v2.19.0
- 元数据新增独立「社团」字段，与「作者 / 画师」分离展示与检索，同步支持 `ComicInfo.md` 与 Mihon 扩展映射。

<details>
<summary>查看更早版本记录（v2.9 – v2.18.2）</summary>

- **v2.18.2**：原生 CSS `zoom` 缩放优化、放大状态禁用边缘误触翻页、退出阅读器局部刷新进度。
- **v2.18.1**：连续阅读可视区懒加载、布局计算合并至每帧、降低低配设备合成开销。
- **v2.18**：系列详情页支持显示全部外网来源链接并独立跳转。
- **v2.17**：同人志类型新增「原作」字段，支持搜索与 `ComicInfo.md` 同步。
- **v2.16**：侧边栏新增真实版本显示与一键「检查更新」功能。
- **v2.15**：ZIP 漫画改为流式解压并校验 CRC32，前后端进一步模块化拆分。
- **v2.14**：所有状态与元数据文件改为异步原子写入，彻底消除写盘阻塞。
- **v2.13**：文件夹图片流式发送、ZIP 解压并发控制、LRU 缓存与 `._*` 文件过滤。
- **v2.12**：新增「排序标题」字段，可独立控制书架排序而不改动显示标题。
- **v2.11**：系列来源升级为可点击外链，新增按名称与按作者排序。
- **v2.10**：接入 GitHub Actions 多架构 Docker 构建与 Watchtower 自动更新。
- **v2.9**：登录失败限速防爆破、异步 `scrypt` 密码哈希与 ZIP 解压炸弹防护。

</details>
