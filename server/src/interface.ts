export interface IDeskConfig {
  id?: number;
  type?: number;
  field_a?: string;
  field_b?: string;
  field_c?: string;
  field_d?: string;
  field_e?: string;
  field_f?: string;
  field_g?: string;
  remark?: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string;
}

export enum DeskConfigEnum {
  versionConfig,
}

export interface IDeskVersion {
  id?: number;
  force?: number;
  version?: string;
  show_version?: string;
  update_content?: string;
  update_date?: string;
  disable?: number;
  disable_msg?: string;
  download_macos_dmg?: string;
  download_windows_64_exe?: string;
  download_windows_32_exe?: string;
  download_windows_arm_exe?: string;
  download_linux_64_deb?: string;
  download_linux_64_tar?: string;
  download_linux_arm_deb?: string;
  download_linux_arm_tar?: string;
  remark?: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string;
}

export type IListBase = {
  nowPage?: number | string;
  pageSize?: number | string;
  orderBy?: string;
  orderName?: string;
  keyWord?: string;
  rangTimeType?: 'created_at' | 'updated_at' | 'deleted_at';
  rangTimeStart?: number | string;
  rangTimeEnd?: number | string;
};

export type IList<T> = IListBase & T;

export interface IRedisVal<T> {
  created_at: number;
  expired_at: number;
  format_created_at: string;
  format_expired_at: string;
  client_ip: string;
  value: T;
}
