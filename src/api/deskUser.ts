import { IDeskUser } from '@/types/IUser';
import request from '@/utils/request';

export function fetchFindReceiverByUuid(uuid) {
  return request.get(`/desk_user/find_receiver_by_uuid`, { params: { uuid } });
}

export function fetchDeskUserLogin(data: IDeskUser) {
  return request.post<IDeskUser>(`/desk_user/login`, data);
}

export function fetchDeskUserLinkVerify(data: IDeskUser) {
  return request.post(`/desk_user/link_verify`, data);
}

export interface DeskUserIdentityPayload {
  installationId?: string;
  uuid?: string;
  hostToken?: string;
  password?: string;
}

export interface DeskUserIdentity extends IDeskUser {
  hostToken?: string;
  owner_id?: number | null;
  device_name?: string;
  platform?: string;
  app_version?: string;
}

export function fetchDeskUserCreate(data: DeskUserIdentityPayload = {}) {
  return request.post<DeskUserIdentity>(`/desk_user/create`, data);
}

export function fetchDeskUserUpdateByUuid(data: IDeskUser) {
  return request.put<IDeskUser>(`/desk_user/update_by_uuid`, data);
}
