# ClassFlow · 课表

一款面向中国高校学生的 Android 课表管理工具：从教务系统 / HTML / CSV 导入课表，桌面小组件与锁屏通知看下节课，内置一个跑在自己电脑上的 AI 课程助理。

界面是「胶囊 + 液态玻璃」风格，内置 12 套主题（7 深色 + 5 浅色，全部低饱和）。

---

## 预览图

| 周课表页面<br>（竖轴显示上下课时间） | 今日日程 | AI 课程助理 |
| :---: | :---: | :---: |
| <img src="docs/preview/timetable.png" width="240" /> | <img src="docs/preview/today.png" width="240" /> | <img src="docs/preview/ai.png" width="240" /> |

| 界面主题（12 套） | 下节课常驻通知 |
| :---: | :---: |
| <img src="docs/preview/themes.png" width="240" /> | 锁屏可见，正在上课 / 3 小时内倒计时 / 明日首节 |

---

## 项目定位

ClassFlow 是一个**自用**的课表 App，不是通用教务平台：

- 只做 Android（iOS 壳在仓库里但没启用原生扩展，用不上）
- 数据全部存在本机 IndexedDB，不登录、不上传
- 教务导入靠「适配脚本 + CSS 选择器」识别页面，新学校需要自己写适配
- AI 部分把模型跑在自己电脑上，App 只做「算数」和「说话」的拼接

所以它的定位是：**一个人用起来舒服的课表**，而不是覆盖所有学校的教务客户端。

---

## 关于项目版本

> ⚠️ **Warning**
>
> 从 1.0.0 起本项目基于 **Capacitor 6**（WebView 容器 + 原生插件），前端在 `www/`，原生在 `android/`。
>
> - **Android**：支持 **Android 7.0（API 24）及以上**，主支维护
> - **iOS**：`ios/` 只是 Capacitor 生成的壳，未接入原生插件（日程同步、小组件在 iOS 上不可用），未编译发布
> - **桌面端**：无

---

## 功能介绍

### 主页面

- **课表**
  - 周视图，左右滑动切周次，点顶部周次标题弹出底部选择器快速跳转（标记当前周）
  - 左侧竖轴显示每一节的**上课与下课时间**
  - 单双周 / 指定周次 / 连堂课 / 非本周课程淡显
  - 自定义课程块颜色、圆角、间距、透明度
- **今日**
  - 当天的课程时间轴，标出「正在上课 / 今日已结束」
  - 明日课程预告，点「详情」看教室与教师
- **导入**
  - 教务系统 / HTML 文件 / CSV 表格三条通道
- **设置（我的）**
  - 主题、护耳提醒（无）、提醒时间、AI 配置、数据导入导出

### 主题适配

- 12 套主题：焦糖琥珀 / 午夜星蓝 / 苔藓暗绿 / 落日微醺 / 苍苔灰绿 / 陶土灰棕 / 青灰雾蓝（深色）+ 极简霜白 / 雾霭晴蓝 / 青岚薄荷 / 柔雾樱粉 / 燕麦暖砂（浅色）
- 全部走 CSS 变量，切换即时生效并持久化
- 状态栏 / 导航栏 / 底部液态 dock 的颜色跟随主题自动反色
- 桌面小组件同样跟随深色/浅色

### 课表配置

- 节次时间表可自定义（每节课的起止时间），改完课表与竖轴同步更新
- 一周起始日可选周一 / 周日
- 学期开始日决定「第几周」的计算

### 小组件

- **今日课表**（4×2）：当天全部课程
- **下节课**（2×2）：最近一节课 + 倒计时
- 小组件点击进入对应页面；课表变动时自动刷新

### 课程管理

- 全局课程列表：所有课程一眼看全，支持搜索、快速修改
- 课程详情：教室、教师、周次、备注、来源

### 导入与导出

- **教务系统导入**：内置浏览器登录教务，登录后一键抓取当前页课表（适配正方、强智、URP 及自定义选择器）
- **HTML 导入**：选择浏览器保存的 `.html`，自动识别表格结构、课程名、周次、节次
- **CSV 导入**：自动识别 UTF-8 / Excel GBK 编码，兼容中英文表头，带示例与模板下载
- **导出**：JSON 备份（可回导）、CSV 表格、ICS 日历（可导入 Apple / Google 日历）

### 提醒与锁屏通知

- **课前提醒**：精确闹钟，可设提前 5/10/15/30 分钟
- **下节课常驻通知**（锁屏可见）：
  - 正在上课 → 「正在上课 · 课程名」
  - 3 小时内 → 「课程名 · 教室」+ 自动倒计时
  - 今天没课但有明日首节 → 「明天 HH:MM · 课程名」
  - 今明都没课 → 自动消失
  - 静音、不可滑动清除、点按进入 App

### AI 课程助理

右下角 **AI** 悬浮按钮，可以问：

- 「今天几节课？」「明天几点开始？」
- 「这周哪天空？」「课前提醒怎么改？」

实现方式是 **算数与说话分离**：

1. 前端用规则路由识别意图，从本地课表聚合出事实 JSON（科目、时间、教室、空闲日…），**先给一条 0 延迟的模板答案**
2. 再把这份事实交给模型，流式补充 2–3 条建议

好处是断网、电脑关机时模板答案照常可用，只是没有 AI 建议；模型只看到聚合事实，不会自己编数字。

**AI 需要先配置才能用**，两条路选一条：

| 方式 | 需要什么 | 适合 |
| --- | --- | --- |
| **本地模型** | 一台跑着 Ollama 的电脑（推荐 `qwen3.5:9b`），以及一个能从手机访问到它的地址（局域网 / Tailscale / 反代 HTTPS） | 数据不出内网、免费、断网也能用同一套模板答案 |
| **云端 API** | 你自己的 API Key（OpenAI 兼容接口，例如 DeepSeek `https://api.deepseek.com` + `deepseek-chat`） | 不想开电脑、在外面也想用 |

两种都填在 **AI 面板 → ⚙ 设置** 里：切到「本地 Ollama」或「云端 API」，填地址与模型名，云端再把 Key 粘进去点「保存 Key」（Key 用 AndroidKeyStore 加密存在本机，网页侧永远只看到掩码）。没配置时 AI 面板会提示，但**模板答案仍然可用**。

---

## 下载安装

到 [Releases](../../releases/latest) 下载：

| 文件 | 说明 |
| --- | --- |
| `ClassFlow-<版本>.apk` | **正式版**，release keystore 签名，直接安装 |
| `ClassFlow-<版本>-debug.apk` | 调试版，体积略大，用于测试新功能；与正式版签名不同，二者不可覆盖安装 |

- 最低系统：Android 7.0（API 24）
- 目标系统：Android 14（API 34）
- 包名：`com.classflow.app`

> 正式版与调试版签名不同，切换前请先在「设置 → 导出 JSON 备份」，否则卸载会丢数据。

---

## 技术栈

- **Capacitor 6**（WebView 容器）+ 原生 Android 插件
- 前端：原生 HTML / CSS / JS 单页（`www/`），无框架、无构建步骤；主题用 CSS 变量
- 原生插件：
  - `EduPortalPlugin` —— 教务系统抓取
  - `ScheduleSyncPlugin` —— 课表同步到系统
  - `AiChatPlugin` —— 用 `HttpURLConnection` 发 NDJSON 流（绕开 WebView 的 CORS）
  - `ClassWidgetTodayProvider` / `ClassWidgetNextProvider` —— 桌面小组件
  - `ClassReminderReceiver` / `NextClassNotifier` —— 课前提醒与常驻通知

## 项目结构

```
ClassFlowApp/
├─ www/                     # 前端源码（唯一要改的地方）
│  ├─ index.html            # 单页：课表、今日、导入、设置、AI 面板
│  ├─ css/app.css           # 主题变量 + 组件样式
│  └─ js/{app,parsers,schools,ai}.js
├─ android/                 # Capacitor Android 壳 + 原生插件
│  └─ app/src/main/java/com/classflow/app/
├─ ios/                     # Capacitor iOS 壳（未启用原生扩展）
├─ docs/preview/            # README 用的预览图
├─ .github/workflows/       # iOS 构建流水线（手动触发）
└─ capacitor.config.json
```

## 本地构建

前置：Node 20+、JDK 21、Android SDK（`ANDROID_HOME`）。

```bash
npm install
npx cap copy android          # 把 www/ 同步进 android/app/src/main/assets/public

cd android
./gradlew assembleRelease     # 产物：app/build/outputs/apk/release/app-release.apk
```

版本号支持命令行覆盖：

```bash
./gradlew assembleRelease -PversionCode=11 -PversionName=1.2.1
```

### 签名

`signingConfigs.release` 依次读：

1. 环境变量 `SIGNING_STORE_FILE / SIGNING_STORE_PASSWORD / SIGNING_KEY_ALIAS / SIGNING_KEY_PASSWORD`
2. 仓库根的 `keystore.properties`（**不入库**，格式见 `keystore.properties.example`）

CI（`.github/workflows/android-release.yml`）用仓库 Secrets 里的 keystore base64 + 四条口令，手动触发后自动构建并按需挂 Release。

### AI 入口

App 默认地址是我自己服务器的入口。要换成你自己的：

**AI 面板 → ⚙ → 引擎**

- 本地：填 `https://<host>:<port>/t/<token>`（或局域网 `http://<内网IP>:11434`），模型名 `qwen3.5:9b`，点「测试连接」通过后保存
- 云端：接口地址填到 `/v1` 之前（如 `https://api.deepseek.com`），模型名 `deepseek-chat`，粘 API Key → 「保存 Key」→「测试连接」

自签证书需要把 CA 放进 `android/app/src/main/res/raw/`（示例 `classflow_ca.crt`），并在 `res/xml/network_security_config.xml` 里声明信任。

---

## 隐私

- 课表数据、AI 配置全部存本机（IndexedDB / SharedPreferences / AndroidKeyStore）
- 唯一的外部请求是你在设置里填的 AI 入口，且只发送聚合事实（不发送原始记录）
- 无统计 SDK、无崩溃上报、无账号体系

---

## 版本记录

| 版本 | 变更 |
| --- | --- |
| 1.3.1 | 小组件四套配色（玻璃 / 浅色 / 莫兰迪 / 深色），设置页可切换 |
| 1.3.0 | 小组件界面重做：按高度自适应显示更多节次（最多 8 行）+ 「还有 N 节」提示 + 正在上的课加 ▶；组件默认 4×3、可自由拉伸 |
| 1.2.9 | 今日页「加课」按钮对齐修正；锁屏常驻通知不再隐藏远期课程；设置页新增「后台保活 · 忽略电池优化」 |
| 1.2.8 | 默认 Ollama 地址改为占位符，首次使用需在设置里填自己的地址；公开仓库首个可安装版本 |
| 1.2.1 | AI 支持云端引擎（BYOK，自填 API Key，AndroidKeyStore 加密存储）；本地/云端一键切换 |
| 1.2.0 | 左侧竖轴显示上下课时间；课程卡片去掉时间；AI 面板按 App 风格重做 |
| 1.1.1 | AI 入口改为 `AI` 标识；课表卡片显示真实起止时间 |
| 1.1.0 | 新增 AI 课程助理（本地 Ollama 流式问答 + 模板答案兜底） |
| 1.0.6 | 锁屏可见的「下节课」常驻通知 |
| 1.0.5 | 全新图标；课表交互与解析改进；桌面小组件增强 |
| 1.0.4 | 课表交互细节优化 |
| 1.0.3 | 修复若干解析与显示问题 |
| 1.0.2 | CSV / HTML 导入稳定性 |
| 1.0.1 | 首个可用版本 |

---

## 说明

个人自用项目，只保证自己机型和 Android 14 上能用。问题欢迎提 Issue，但别指望我修得快 :)

## 许可证

[MIT](LICENSE) © 2026 Mr-Forrgetable
---

## 备案信息

[鄂ICP备2026072733号](https://beian.miit.gov.cn/)
