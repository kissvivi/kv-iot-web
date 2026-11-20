// 设备参数接口
export interface IDeviceApiParams {
  ID?: number;
  name: string;
  device_no: string;
  desc: string;
  last_time?: string;
  sub_device?: boolean;
}

// API响应接口
export interface ResType<T> {
  code: number;
  data?: T;
  msg?: string;
}