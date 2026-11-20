import http from '../http';
import { IDeviceConnApi, IDeviceConnApiParams, ResType } from '../../views/device/conn/types';

const deviceConnApi: IDeviceConnApi = {
  // 根据设备编号获取连接信息
  async getDeviceConn(params: IDeviceConnApiParams): Promise<ResType<any>> {
    console.log('调用获取设备连接信息API，参数:', params);
    const response = await http.get('/device/conn', { params });
    return response as unknown as ResType<any>;
  },

  // 获取在线设备列表
  async getOnlineDevices(): Promise<ResType<any>> {
    console.log('调用获取在线设备列表API');
    const response = await http.get('/device/conn/online');
    return response as unknown as ResType<any>;
  },

  // 获取所有设备连接信息
  async getAllDevicesConn(): Promise<ResType<any>> {
    console.log('调用获取所有设备连接信息API');
    const response = await http.get('/device/conn/all');
    return response as unknown as ResType<any>;
  },

  // 根据产品标识获取设备连接信息
  async getProductDevicesConn(params: IDeviceConnApiParams): Promise<ResType<any>> {
    console.log('调用根据产品标识获取设备连接信息API，参数:', params);
    const response = await http.get('/device/conn/product', { params });
    return response as unknown as ResType<any>;
  },

  // 断开设备连接
  async disconnectDevice(params: IDeviceConnApiParams): Promise<ResType<any>> {
    console.log('调用断开设备连接API，参数:', params);
    const response = await http.delete('/device/conn', { params });
    return response as unknown as ResType<any>;
  }
};

export default deviceConnApi;