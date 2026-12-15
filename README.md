# luci-theme-flclash & luci-app-flclash

### 暗色模式（R5C 实机）

![FlClash Dashboard Dark Preview](docs/preview-dark.png)

### 浅色模式（R5C 实机）

![FlClash Dashboard Light Preview](docs/preview-light.png)

面向 OpenWrt / ImmortalWrt 25.12（`ucode` LuCI）的现代主题与 Bento 实时网络面板套件：

- **视觉设计（参照 [FlClash](https://concord-net.github.io/FlClash/zh/)）**：
  - Material You 色阶表面分层（`--page` / `--card` / `--block` / `--inset`）+ Apple 风格顶部高光描边
  - 7 套 FlClash 动态 Seed 色板（Blue / Purple / Pink / Red / Orange / Yellow / Green），通过 `@property` 平滑过渡
  - 浅色 / 深色 / 跟随系统三态切换（`<meta name="color-scheme">` + 首屏防闪烁内联脚本 + 跨标签页同步）
  - 零外部 CDN 依赖，纯原生 JS/CSS + `ucode`
- **信息组织（参照 Vantage + Carbon）**：
  - **系统健康概览（首屏置顶）**：「一切正常 · 已运行 N 天」状态头、实时下载/上传大号测速、CPU/负载、内存、SoC 温度、连接追踪（Conntrack）、存储空间、在线终端
  - **快捷核心服务（2×2 卡片网格）**：UU 游戏加速器（置顶首位）、Nikki 代理服务（含 `Nikki UI ↗` 面板直达）、rtp2httpd 组播、Tailscale 组网
  - **实时吞吐趋势**：渐变面积折线图、峰值与累计流量统计
  - **网络拓扑路径 & 物理网口**：WAN → 软路由网关 → 有线/无线拓扑脉冲、2.5G 物理网口与系统详情
  - **在线终端列表**：接入方式筛选、关键字搜索、点击自定义设备别名、体验评分；支持 **总览 / 精简 / 专业** 预设与卡片显隐/排序自定义

## 目录结构

- `luci-theme-flclash/`：独立 LuCI 主题包（`ucode` 模板、`cascade.css`、`flclash-theme.js`、`menu-flclash.js`、`Makefile`）
- `luci-app-flclash/`：独立 LuCI 实时面板包（`dashboard.js`、`dashboard.css`、`rpcd` ucode 后端、ACL/Menu/UCI 配置、`Makefile`）
- `scripts/build-apk.sh`：OpenWrt 25.12 `apk mkpkg` 打包脚本
- `preview/index.html`：零构建本地交互预览页（直接加载真实主题 CSS 与 `dashboard.js`，配合 Mock UBUS 实时刷新）

## 本地预览

```sh
python3 -m http.server 18088 --bind 127.0.0.1
# 打开 http://127.0.0.1:18088/preview/
```

## 安装（OpenWrt / ImmortalWrt 25.12 APK）

从 [Releases](https://github.com/yanjinbin/luci-theme-flclash/releases) 下载 `luci-theme-flclash-*.apk` 和 `luci-app-flclash-*.apk`：

```sh
apk add --allow-untrusted luci-theme-flclash-*.apk luci-app-flclash-*.apk
```
