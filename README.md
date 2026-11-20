# KV-IOT Web

Vue 3 + TypeScript + Vite 管理端，用于管理产品、物模型、协议版本、点位绑定、通道、设备、运行状态、时序、指令、事件和系统权限。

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
