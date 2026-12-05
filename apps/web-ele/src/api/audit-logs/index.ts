import { requestClient } from '#/api/request';

/** 後台操作紀錄一筆（GET /v2/audit-logs） */
export interface AuditLogEntry {
  action: string;
  actorType: 'partner' | 'staff' | 'system';
  /** ISO 時間 */
  at: null | string;
  /** 請求內容摘要（電話已遮罩、機密欄位已遮蔽）；太大時是截短的字串 */
  detail: null | Record<string, unknown> | string;
  email: null | string;
  hotelId: null | string;
  httpStatus: null | number;
  id: string;
  ip: string;
  message: null | string;
  method: string;
  name: null | string;
  path: string;
  /** 對象是專案、或請求帶 planId 時補上的專案名稱 */
  planName: null | string;
  /** 回應裡的編號（例如代訂產生的訂單編號） */
  result: null | Record<string, number | string>;
  rule: null | string;
  success: boolean;
  target: string;
  targetId: null | string;
  uid: null | string;
  userAgent: string;
}

export interface AuditLogsParams {
  /** superAdmin 才有效：看全部旅館 */
  allHotels?: '1';
  /** YYYY-MM-DD（台灣日期） */
  from: string;
  /** YYYY-MM-DD（台灣日期，含當天） */
  to: string;
}

export interface AuditLogsResult {
  items: AuditLogEntry[];
  /** 超過 1000 筆只回最新 1000 筆 */
  truncated: boolean;
}

export const auditLogsApi = {
  /** GET /v2/audit-logs（hotelId 由 request interceptor 自動帶） */
  list(params: AuditLogsParams) {
    return requestClient.get<AuditLogsResult>('/audit-logs', { params });
  },
};
