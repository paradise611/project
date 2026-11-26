# 灵犀 · 会办事的手机助手

> 不只是聊天。一句话点外卖、打电话、发短信、设提醒、打车导航——**先理解，再执行，最后把结果告诉你**。

灵犀是一套完整的手机智能助手工程：**中文意图理解引擎 + 多轮对话状态机 + 风险分级工具执行 + 外卖沙箱平台 + 可安装的 PWA + Expo 原生端 + FastAPI 服务端**。它面向所有智能手机用户，适老/大字模式只是可选能力，不再是项目边界。

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2054-000020)](https://expo.dev/)
[![Tests](https://img.shields.io/badge/tests-62%20passed-16a34a)](#测试)

![灵犀首页](docs/screenshot-home.png)

## 运行方式（Windows，老师/同学）

项目已经包含构建好的前端 `web/dist`，运行时只需要 **Python 3.10+**，不需要 Node.js。

1. 下载项目：打开 https://github.com/paradise611/project ，点 **Code → Download ZIP**；
2. 解压后进入目录，右键 `run.ps1` → **使用 PowerShell 运行**；
3. 首次会自动安装后端依赖（需要联网，约 1—2 分钟）；
4. 看到 `Uvicorn running on http://127.0.0.1:8000` 后，浏览器打开 **http://127.0.0.1:8000**。

如果提示“禁止运行脚本”，在项目目录打开 PowerShell 执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

macOS / Linux：

```bash
chmod +x run.sh
./run.sh
```

默认 `server/.env` 没有 DeepSeek Key，也没有访问密码；提醒、天气、外卖、电话、短信、导航等规则功能可用。  
AI 问答/翻译需要在 `server/.env` 中填写 `LLM_API_KEY`，保存后重新运行。

## 一句话能做什么

| 你说 | 灵犀做什么 |
|---|---|
| “帮我点一份牛肉面，送到公司” | 解析餐品/数量/地址 → 选商家 → 逐项算价 → **确认卡片** → 沙箱下单 → 配送状态可追踪 |
| “给妈妈发短信说我晚点到” | 解析联系人 + 正文 → 复述收件人/内容 → 确认后打开系统短信 |
| “给妈妈打个电话” | 匹配通讯录 → 确认号码 → 打开拨号盘，最后一步由你拨出 |
| “明天下午三点提醒我开会” | 口语时间解析 → 直接创建提醒 → 支持撤销、系统通知 |
| “点个汉堡” | 不猜具体款，列出“香辣鸡腿堡/双层牛肉堡”让你选 |
| “点一份牛肉面和一杯奶茶” | 发现跨商家，主动说明“一次只能选一家”并让你选 |
| “打车去首都机场 / 导航去公司” | 复述目的地 → 确认后打开地图/打车 App，不在应用内代扣款 |
| “明天天气怎么样” | 优先查询 Open-Meteo 实时天气，网络失败才回退到带来源标记的演示数据 |
| “帮我转账一千块” | **策略层拦截**，不调用任何工具，并给出安全替代建议 |
| “救命，我胸口疼” | 立即给出 120/110 与紧急联系人拨号入口，明确“不能替代急救” |

## 界面

| 桌面端：对话 + 意图面板 | 下单确认 |
|---|---|
| <img src="docs/screenshot-home.png" width="680" /> | <img src="docs/screenshot-order.png" width="680" /> |

| 订单追踪 | 手机端（390px 真机视口） |
|---|---|
| <img src="docs/screenshot-orders.png" width="680" /> | <img src="docs/screenshot-mobile.png" width="260" /> |

右侧“意图理解”面板会实时展示：命中的意图、置信度、槽位、缺失参数、风险级别、理解轨迹和原始 JSON。这既是调试工具，也是答辩时最直观的“意图理解不是黑盒”的证据。

## 核心设计

```text
语音 / 文字
   ↓
前端（PWA / Expo）—— 语音识别、TTS、确认交互、深链、通知
   ↓  POST /api/chat
归一化 → 意图识别（23 类） → 槽位抽取 → 联系人/地址/时间解析
   ↓
对话状态机：collect（缺什么问什么） / confirm（能做什么先给你看）
   ↓
风险策略：auto 直接执行 · confirm 必须确认 · blocked 直接拒绝
   ↓
工具白名单：reminder.create / food.order / device.call / device.sms / info.weather …
   ↓
SQLite（会话、订单、提醒、联系人、地址、审计）+ 沙箱外卖平台
   ↓
结构化 JSON + 卡片 → 前端渲染 → 语音播报 / 打开系统应用
```

四条硬规则：

1. **模型不直接执行代码。** 规则引擎永远可用；配置大模型后，它只负责把低置信度口语“改写”成标准指令，执行仍走白名单工具。
2. **对外动作必须确认。** 电话、短信、下单、打车、导航先展示可核对的预览。
3. **不确定就追问。** 缺时间/联系人/地址/餐品时一次只问一个关键问题，并给出可点选项。
4. **拒绝要有理由。** 转账、账户凭据、医疗诊断、侵犯隐私等请求由策略层拦截并给出替代路径。

## 开发环境

### 环境

- Python 3.10+（本项目在 3.13 验证）
- Node.js 20+、pnpm 9+（本项目在 Node 22 / pnpm 11 验证）

### 安装与启动

```powershell
# 1. 后端依赖
python -m pip install -r server/requirements.txt

# 2. 构建 PWA
cd web
pnpm install
pnpm build
cd ..

# 3. 启动（同时托管 API 与前端）
.\start.ps1
```

或手动：

```powershell
python -m uvicorn app.main:app --app-dir server --host 0.0.0.0 --port 8000
```

打开 **http://127.0.0.1:8000** 。手机与电脑同一 Wi-Fi 时，打开 `http://<电脑局域网IP>:8000`，Chrome/Edge 菜单选择“安装应用”即可像原生 App 一样使用。

> 本机已经生成 `server/.deps` 本地依赖目录，`start.ps1` 会自动识别；普通环境按上面的 `pip install` 即可。

### 测试

```powershell
cd server
python -m pytest -q
# 62 passed
```

覆盖时间解析、23 类意图、槽位、复合句、多轮补全、商家冲突、价格计算、订单状态机、电话/短信确认、策略拦截、紧急求助等。

## 目录结构

```text
.
├─ server/                 FastAPI 服务端
│  ├─ app/
│  │  ├─ nlu/              归一化、意图、槽位、时间、联系人、LLM 适配
│  │  ├─ dialogue/         多轮状态机、确认策略、工具执行
│  │  ├─ tools/            外卖沙箱平台（商家/菜单/算价/配送）
│  │  ├─ store.py          SQLite 持久层
│  │  └─ main.py           API + 静态站点托管
│  ├─ tests/               62 项 pytest
│  └─ data/                运行时数据库（首次启动自动创建）
├─ web/                    PWA（React 19 + Vite 7 + TypeScript）
│  ├─ src/App.tsx          对话、语音、确认、面板
│  ├─ src/Cards.tsx        订单/短信/天气/提醒等卡片
│  ├─ src/Inspector.tsx    意图理解调试面板
│  └─ public/              manifest、Service Worker、图标
├─ mobile/                 Expo 原生端（Android/iOS）
├─ docs/                   架构、安装、API、演示脚本、依赖清单
├─ tools/                  图标生成、CDP 截图脚本
├─ legacy/web-demo/        早期浏览器演示（仅作参考）
└─ start.ps1 / start.sh    一键启动
```

## 已实现能力

| 模块 | 能力 | 状态 |
|---|---|---|
| 意图理解 | 23 类意图、中文数字/时间、联系人别名、地址标签、口语纠正 | ✅ |
| 多轮对话 | 缺槽追问、选项、确认/取消、修改订单、句内指代、复合任务 | ✅ |
| 点外卖 | 沙箱全链路 + 美团/淘宝闪购/饿了么深链交接 | ✅ 沙箱/深链 |
| 通讯 | 打电话、发短信、联系人/号码解析、确认后调用系统 | ✅ |
| 提醒 | 创建/查看/取消、系统通知、撤销 | ✅ |
| 出行 | 导航、打车、目的地复述、地图深链 | ✅ |
| 生活 | 实时天气（Open-Meteo）、日期时间、倒计时、日程、音乐、打开应用 | ✅ |
| 工具 | 备忘、翻译、搜索、设备状态 | ✅ |
| 安全 | 三级风险策略、白名单、审计、紧急入口 | ✅ |
| 大模型 | DeepSeek 开放式问答、翻译、低置信度意图路由 | ✅ 已接通（需 Key） |
| 双端 | PWA（可安装）+ Expo 原生（拨号/短信/通知/原生语音） | ✅ |

## 大模型：DeepSeek 已接通

项目已接入 DeepSeek/OpenAI 兼容接口，做三件互相隔离的事：

1. **开放式问答**：解释概念、写作建议、生活常识；
2. **翻译**：内置短语库未命中时由模型翻译；
3. **意图路由**：低置信度口语改写成标准指令，再由规则引擎解析。

模型没有工具执行权限；电话、短信、下单、打车仍然经过白名单与确认策略。

配置放在 `server/.env`（已加入 `.gitignore`，不会提交）：

```text
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat
LLM_MODE=fallback
LLM_TIMEOUT=20
```

也可以继续用环境变量覆盖；`.env.example` 是模板。配置后 `/api/health` 的 `llm.active` 为 `true`。

## 原生 Android / iOS

```powershell
cd mobile
npm install
npx expo prebuild
npx expo run:android     # 需要 JDK 17 + Android Studio/SDK
```

原生端已支持：原生语音识别、TTS、`tel:`/`sms:`、系统通知、服务端地址配置、订单/提醒/我的三个面板。

> 当前开发机未安装 Android SDK/JDK，因此没有在这里产出 APK；PWA 可立即安装到手机。打包 APK 的完整步骤见 [安装运行指南](docs/安装运行指南.md)。

## 诚实的边界

- **外卖是沙箱平台**：商家、菜单、价格、骑手均为演示数据，支付为模拟，不产生真实扣款。真实 API 下单需要美团/淘宝闪购的商户/ISV 授权；当前提供“带搜索词打开平台”的深链交接，详见 [平台接入说明](docs/平台接入说明.md)。
- **天气**：优先调用 Open-Meteo 实时预报；网络不可用时回退到带“演示数据”标记的卡片，不冒充实时数据。
- **电话/短信不代发**：只打开系统应用，最后一步由用户确认。
- **单用户演示**：暂无账号体系、生产级鉴权和 HTTPS；不要直接部署公网。
- **LLM 需要 Key**：Key 只放服务端 `.env`，不写入前端或仓库；没有 Key 时规则引擎独立工作。
- 不提供医疗诊断、转账、代付、破解他人账号等能力。

## 文档

- [中期报告书（Word）](docs/中期报告书_灵犀手机助手.docx) —— 已按一年期、约 2000 元预算填写五个部分
- [中期报告书（Markdown）](docs/中期报告书_灵犀手机助手.md) —— 便于复制到学校模板
- [架构设计](docs/架构设计.md) —— NLU 流水线、状态机、策略、数据模型
- [安装运行指南](docs/安装运行指南.md) —— Windows/macOS、手机访问、APK 打包、排错
- [公网部署指南](docs/公网部署指南.md) —— Cloudflare Tunnel（最快）、云服务器 + HTTPS、Docker、访问密码
- [API 文档](docs/API.md) —— 接口、请求/响应、卡片协议
- [平台接入说明](docs/平台接入说明.md) —— 美团/淘宝闪购深链现状、API 所需资质与材料
- [演示脚本](docs/演示脚本.md) —— 2 分钟/10 分钟答辩演示流程
- [依赖与安装包清单](docs/依赖与安装包清单.md) —— 需要装什么、版本、用途
- [答辩要点](docs/答辩要点.md) —— 创新点、指标、可能被问到的问题
- 原始申请材料 —— 仅本地保留（含个人信息，未上传仓库），仅供参考
