# KV-IOT Web

Vue 3 + TypeScript + Vite 管理端，用于管理产品、物模型、协议版本、点位绑定、通道、设备、运行状态、时序、指令、事件和系统权限。

## 系统预览

### 运行概览

<p align="center">
  <a href="docs/images/system-overview.png">
    <img src="docs/images/system-overview.png" alt="KV-IOT 运行概览" width="100%" />
  </a>
</p>

运行概览集中展示产品、设备、通道、在线率和待关注事件，并可直接进入异常设备、通道状态和事件中心。

### 设备与移动端

<p align="center">
  <a href="docs/images/device-mobile-access.png">
    <img src="docs/images/device-mobile-access.png" alt="KV-IOT 设备详情与移动端访问" width="100%" />
  </a>
</p>

设备详情页用于查看属性、点位、最近采样和指令记录。移动端访问入口会生成二维码和访问链接，方便手机查看同一设备的最新状态并执行可用动作。

### 数字孪生：2D / 3D 场景布局

<p align="center">
  <a href="docs/images/digital-twin-2d-3d-layout.png">
    <img src="docs/images/digital-twin-2d-3d-layout.png" alt="KV-IOT 数字孪生 2D/3D 场景布局与路线网络" width="100%" />
  </a>
</p>

工厂场景编辑器默认采用 2D/3D 分屏：左侧 2D 平面图负责精确布局，右侧 Three.js 视口实时显示同一份场景。支持设备拖动、500 mm 吸附、路线绘制、路径点拖动、方向/速度/宽度编辑，以及线形、网格、U 形和单元环形自动布局。

### PWM 物理世界模型与 AI 建模

<p align="center">
  <a href="docs/images/digital-twin-pwm-modeler.png">
    <img src="docs/images/digital-twin-pwm-modeler.png" alt="KV-IOT PWM 物理世界模型工作台" width="100%" />
  </a>
</p>

模型工作台支持 JSONC 编写、PWM Schema/语义/几何编译、Three.js 实时预览和自定义模型列表。AI 可复用目录模板，也可按自然语言生成程序化设备；编译通过后自动持久化到模型库，并同步到场景资产库。

## 系统介绍

KV-IOT Web 是 KV-IOT 云边一体化物联网平台的前端交互层，使用 Vue 3、TypeScript 和 Vite 构建，与认证服务、设备管理服务和数据中心服务协同工作。

- **桌面管理端**：完成产品、物模型、协议版本、点位绑定、通道、设备、运行监控和系统权限管理。
- **设备移动端**：面向现场查看和操作，展示设备状态、最近采样以及可执行动作。
- **物理世界模型**：PWM-Lang 描述设备形态、尺寸、参数、接口、端口、部件、几何和动态能力。
- **数字孪生场景**：2D 主布局画布与 Three.js 3D 视口实时联动，支持工厂设备、区域和路线网络。
- **AI 建模助手**：在现有配置助手内生成/修改 PWM 模型与工厂布局，过程步骤、思考记录和结果自动持久化。
- **运行闭环**：从配置设备接入参数，到查看通道健康、实时状态、历史时序、指令结果和事件，都可以在同一套界面中完成。
- **后端服务**：后端项目地址为 [kissvivi/kv-iot](https://github.com/kissvivi/kv-iot)。

## Agent 助手与数字孪生能力

现有配置助手已同时接入设备配置草案和 PWM 数字孪生建模：

- **页面上下文**：模型工作台和场景工作台使用独立持久化会话，刷新后恢复对话、思考记录和最后一份有效文档。
- **过程反馈**：展示模型读取、意图解析、平台构造、编译和修复步骤。
- **PWM 模型生成**：模板匹配、目录外设备程序化生成、基于当前模型的“光滑处理/add/delete”等增量修改。
- **场景生成**：输出设备、布局策略和路线网络，支持 U 形/网格等布局及 AGV、叉车、物流、人员、管线路线。
- **模型持久化与同步**：AI 生成的模型编译通过后自动加入模型列表，并同步出现在场景资产库。
- **安全边界**：不执行任意脚本，写操作和模型配置继承当前账号权限。

完整设计见后端仓库的 [物理世界模型与数字孪生设计](https://github.com/kissvivi/kv-iot/blob/feature/physical-world-model-digital-twin/docs/physical-world-model-digital-twin-design.md)。

## 开发

```bash
npm install
copy .env.example .env
npm run dev
```

默认访问 `http://localhost:5173`。

开发代理配置位于 `.env.example`：

| 变量 | 默认值 | 用途 |
|---|---|---|
| `VITE_AUTH_PROXY_TARGET` | `http://localhost:8101` | 认证与系统管理 |
| `VITE_DEVICE_PROXY_TARGET` | `http://localhost:8100` | 产品、设备、通道 |
| `VITE_RUNTIME_PROXY_TARGET` | `http://localhost:8102` | 状态、时序、指令、事件 |

移动端二维码联调时，可通过 `VITE_MOBILE_PUBLIC_BASE_URL` 指定手机可访问的局域网地址。

## 构建检查

```bash
npm run build
```

构建包含 `vue-tsc` 类型检查。

## 页面结构

- 运行概览
- 产品中心与产品详情
- 通道中心与通道详情
- 设备管理与设备连接
- 实时状态、时序分析、指令记录、事件中心
- 工厂场景建模（2D/3D 联动布局、路线网络、自动布局）
- PWM 物理世界模型工作台（JSONC、程序化模型、AI 建模、模型列表）
- Agent 配置与建模助手
- 用户、角色权限、模块资源

## UI 约定

- 主色：绿色，用于品牌、主操作和导航选中。
- 背景：浅冷灰蓝，内容表面为白色。
- 页面标题 20px/600，区域标题 15px/600。
- 内容圆角不超过 8px。
- 页面边距 24px，窄屏 16px。
- 详情优先使用右侧抽屉，手机端不超过 `96vw`。
- 列表保留一个主查看入口，其余操作进入“更多”菜单。

完整评审结论和视觉规范见 `docs/frontend-ui-review-2026-11-20.md`。

## 致谢

感谢 Codex 与 ChatGPT 在代码分析、功能实现、问题排查、文档撰写和界面完善过程中提供的支持。
