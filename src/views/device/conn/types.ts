// 设备连接信息接口
export interface IDeviceConn {
  device_id: number;         // 设备ID
  device_no: string;         // 设备编号
  product_id: number;        // 产品ID
  product_key: string;       // 产品标识
  conn_id: string;           // 连接ID
  client_id: string;         // 客户端ID
  conn_type: string;         // 连接类型(mqtt/http/tcp)
  ip: string;                // 设备IP
  port: string;              // 设备端口
  status: number;            // 连接状态(0:断开,1:连接)
  last_heartbeat: string;    // 最后心跳时间
  conn_time: string;         // 连接时间
  disconn_time: string;      // 断开时间
  channel_id: string;        // 通讯通道ID
  created_at?: string;       // 创建时间
  updated_at?: string;       // 更新时间
}

// 响应类型
export interface ResType<T> {
  code: number;
  data: T;
  msg: string;
}

// 设备连接API参数接口
export interface IDeviceConnApiParams {
  device_no?: string;
  product_key?: string;
}

// 设备连接API接口
export interface IDeviceConnApi {
  getDeviceConn(params: { device_no: string }): Promise<ResType<IDeviceConn>>;
  getOnlineDevices(): Promise<ResType<IDeviceConn[]>>;
  getAllDevicesConn(): Promise<ResType<IDeviceConn[]>>;
  getProductDevicesConn(params: { product_key: string }): Promise<ResType<IDeviceConn[]>>;
  disconnectDevice(params: { device_no: string }): Promise<ResType<unknown>>;
}