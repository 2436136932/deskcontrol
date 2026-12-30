import os from 'os';
import { Op } from 'sequelize';

import { IListBase } from '../interface';

export function compareVersions(version1: string, version2: string) {
  const v1Parts = version1.split('.').map(Number);
  const v2Parts = version2.split('.').map(Number);
  for (let i = 0; i < Math.max(v1Parts.length, v2Parts.length); i += 1) {
    const v1Part = v1Parts[i] || 0;
    const v2Part = v2Parts[i] || 0;
    if (v1Part > v2Part) return 1;
    if (v1Part < v2Part) return 2;
  }
  return 0;
}

export function handleKeyWord({ keyWord, arr }: { keyWord?: string; arr?: string[] }) {
  if (keyWord && arr?.length) {
    return arr.map((item) => ({ [item]: { [Op.like]: `%${keyWord}%` } }));
  }
  return undefined;
}

export function handleRangTime({ rangTimeType, rangTimeStart, rangTimeEnd }: IListBase) {
  if (rangTimeType && rangTimeStart && rangTimeEnd) {
    return { [Op.gt]: new Date(+rangTimeStart), [Op.lt]: new Date(+rangTimeEnd) };
  }
  return undefined;
}

export function handlePage({ nowPage, pageSize }: IListBase) {
  let offset: number | undefined;
  let limit: number | undefined;
  if (nowPage && pageSize) {
    offset = (+nowPage - 1) * +pageSize;
    limit = +pageSize;
  }
  return { offset, limit };
}

export function handleOrder({ orderName, orderBy }: IListBase) {
  const res: any[] = [];
  if (orderName && orderBy) {
    const names = orderName.split(',');
    const by = orderBy.split(',');
    names.forEach((item, index) => res.push([item, by[index]]));
  }
  return res;
}

export function handlePaging<T>(result: any, nowPage?: number | string, pageSize?: number | string) {
  const obj: { nowPage: number; pageSize: number; hasMore: boolean; total: number; rows: T[] } = {
    nowPage: nowPage ? +nowPage : 1,
    pageSize: pageSize ? +pageSize : result.count,
    hasMore: false,
    total: result.count,
    rows: result.rows,
  };
  obj.hasMore = obj.nowPage * obj.pageSize - result.count < 0;
  return obj;
}

export function strSlice(str: string, length: number) {
  try {
    return String(str || '').slice(0, length);
  } catch {
    return '';
  }
}

export function getIpAddress() {
  const interfaces = os.networkInterfaces();
  const res: string[] = [];
  Object.values(interfaces).forEach((iface) => {
    (iface || []).forEach((item) => {
      if (item.family === 'IPv4') res.push(item.address);
    });
  });
  return res;
}

export function deleteUseLessObjectKey(obj: Record<string, any>) {
  return Object.fromEntries(
    Object.entries(obj || {}).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
}

export function filterObj(obj: Record<string, any>, keys: string[]) {
  return Object.fromEntries(Object.entries(obj || {}).filter(([key]) => !keys.includes(key)));
}
