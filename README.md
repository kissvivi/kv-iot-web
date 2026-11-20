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

## 系统介绍

KV-IOT Web 是 KV-IOT 云边一体化物联网平台的前端交互层，使用 Vue 3、TypeScript 和 Vite 构建，与认证服务、设备管理服务和数据中心服务协同工作。

- **桌面管理端**：完成产品、物模型、协议版本、点位绑定、通道、设备、运行监控和系统权限管理。
- **设备移动端**：面向现场查看和操作，展示设备状态、最近采样以及可执行动作。
- **运行闭环**：从配置设备接入参数，到查看通道健康、实时状态、历史时序、指令结果和事件，都可以在同一套界面中完成。
- **后端服务**：后端项目地址为 [kissvivi/kv-iot](https://github.com/kissvivi/kv-iot)。

## Agent 助手规划

前端将增加受控的Agent操作入口，让助手可以理解当前页面并协助用户完成设备接入和调试，而不是直接操作未经授权的页面内容。

- **页面上下文**：读取当前路由、实体、表单状态和校验结果。
- **结构化动作**：暴露导航、填写、选择、提交、确认和结果校验等白名单动作。
- **过程反馈**：展示任务步骤、当前操作目标、执行结果和失败原因。
- **设备接入**：引导完成产品、协议版本、点位绑定、通道、设备和首次采样。
- **调试辅助**：执行通道测试、状态读取、指令回读和异常定位。
- **安全边界**：不执行任意脚本，写操作需要用户确认，并继承当前账号权限。

完整阶段路线见后端仓库的 [README](https://github.com/kissvivi/kv-iot#readme)。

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
