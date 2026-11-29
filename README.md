# ClassFlow · 课表

一个自用的 Android 课表 App：从教务系统/HTML/CSV 导入课表，桌面小组件与锁屏通知看下节课，内置一个跑在自己电脑上的 AI 课程助理。

界面是「胶囊 + 液态玻璃」风格，深色/浅色共 12 套主题（其中 5 套低饱和浅色）。

---

## 下载安装

到 [Releases](../../releases/latest) 下载 APK：

| 文件 | 说明 |
| --- | --- |
| `ClassFlow-<版本>.apk` | **正式版**，用 release keystore 签名，直接安装即可 |
| `ClassFlow-<版本>-debug.apk` | 调试版，体积略大，用于测试新功能；与正式版签名不同，两者不能覆盖安装 |

- 最低系统：Android 7.0（API 24）
- 目标系统：Android 14（API 34）
- 包名：`com.classflow.app`

> 正式版与调试版签名不同，切换安装时需要先卸载另一个版本（数据会丢，请先「设置 → 导出 JSON 备份」）。

---

## 功能

### 课表

- 周视图课表，支持单双周、指定周次、连堂课、非本周课程淡显
- 左侧竖轴显示每一节的**上课与下课时间**
- 三种导入方式：
  - **教务系统**：内置浏览器登录（适配正方、强智、URP 等），登录后一键提取当前页课表
  - **HTML**：选择浏览器保存的 `.html` 课表文件，自动识别表格与周次
  - **CSV**：自动识别 UTF-8 / Excel GBK 编码，支持中英文表头，带示例与模板下载
- 导出：CSV 表格、JSON 备份、ICS 日历（可用于 Apple / Google 日历）

### 提醒与桌面

- 课前提醒（可设提前分钟数，走精确闹钟）
- **下节课常驻通知**：锁屏可见，正在上课 / 3 小时内倒计时（自动计时）/ 明天首节 / 今明无课自动消失
- 两个桌面小组件：**今日课表**、**下节课**

### AI 课程助理

右下角 **AI** 悬浮按钮，可以问：

- 「今天几节课？」「明天几点开始？」
- 「这周哪天空？」「课前提醒怎么改？」

实现方式是**前端算数 + 本地模型说话**：

1. 前端用规则路由识别意图，从本地课表聚合出事实 JSON（科目、时间、教室、空闲日…），先给一条 0 延迟的模板答案；
2. 再把这份事实交给模型，流式补充 2–3 条建议。

所以断网/电脑关机时，模板答案照样能用，只是没有「AI 建议」。

默认接本机 Ollama（`qwen3.5:9b`），通过 `https://<你的服务器>/t/<token>` 这条 HTTPS 入口访问；也支持切到云端 API（DeepSeek 等，BYOK，key 用 AndroidKeyStore 加密存本地）。

---

## 技术栈

- **Capacitor 6**（WebView 容器）+ 原生 Android 插件
- 前端：原生 HTML/CSS/JS 单页（`www/`），无框架、无构建步骤；主题用 CSS 变量
- 原生：
  - `EduPortalPlugin`：教务系统抓取
  - `ScheduleSyncPlugin`：课表同步到系统/小组件
  - `AiChatPlugin`：用 `HttpURLConnection` 发 NDJSON 流（避开 WebView 的 CORS）
  - `ClassWidgetTodayProvider` / `ClassWidgetNextProvider`：桌面小组件
  - `ClassReminderReceiver` / `NextClassNotifier`：课前提醒与常驻通知
- 数据全部存在本机 IndexedDB，不上传

---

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
├─ .github/workflows/       # Android / iOS 构建流水线
└─ capacitor.config.json
```

---

## 本地构建

前置：Node 20+、JDK 21、Android SDK（`ANDROID_HOME` 指向 SDK 目录）。

```bash
npm install
npx cap copy android          # 把 www/ 同步进 android/app/src/main/assets/public

cd android
./gradlew assembleRelease     # 产物：app/build/outputs/apk/release/app-release.apk
```

版本号：`android/app/build.gradle` 支持命令行覆盖（默认值写在文件里）：

```bash
./gradlew assembleRelease -PversionCode=11 -PversionName=1.2.1
```

### 签名

`android/app/build.gradle` 的 `signingConfigs.release` 依次读：

1. 环境变量 `SIGNING_STORE_FILE / SIGNING_STORE_PASSWORD / SIGNING_KEY_ALIAS / SIGNING_KEY_PASSWORD`
2. 仓库根的 `keystore.properties`（**不入库**，格式见 `keystore.properties.example`）

CI（`.github/workflows/android-release.yml`）用的是仓库 Secrets 里的 keystore base64 + 四条口令，手动触发后会自动构建并挂到 Release。

---

## AI 入口说明

App 默认的 Ollama 地址写的是我自己服务器的 HTTPS 入口；要换成你自己的：

**设置 → AI 聆听助手 → Ollama 服务地址**，填 `https://<host>:<port>/t/<token>`，点「连通性测试」通过后保存。

如果是自签证书，需要把 CA 放进 App 的 `res/raw/` 并在 `res/xml/network_security_config.xml` 里声明信任——仓库里已有一份示例（`classflow_ca.crt`），换证书时替换它即可。

---

## 版本记录

| 版本 | 变更 |
| --- | --- |
| 1.2.0 | 左侧竖轴显示上下课时间；课程卡片去掉时间；AI 面板按 App 风格重做（底部 sheet） |
| 1.1.1 | AI 入口改为 `AI` 标识；课表卡片显示真实起止时间 |
| 1.1.0 | 新增 AI 课程助理（本地 Ollama 流式问答 + 模板答案兜底） |
| 1.0.6 | 锁屏可见的「下节课」常驻通知（倒计时 / 明日首节 / 正在上课） |
| 1.0.5 | 全新图标；课表交互与解析改进；桌面小组件增强 |
| 1.0.4 | 课表交互细节优化 |
| 1.0.3 | 修复若干解析与显示问题 |
| 1.0.2 | CSV / HTML 导入稳定性 |
| 1.0.1 | 首个可用版本 |

---

## 说明

个人自用项目，只保证自己机型和 Android 14 上能用。问题欢迎提 Issue，但别指望我修得快 :)
