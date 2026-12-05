import type { AuditLogEntry } from '#/api/audit-logs';

/** 把瀏覽器 User-Agent 縮成「Windows · Chrome」這種好認的字 */
export function shortDevice(ua: string): string {
  if (!ua) return '—';
  let os = '其他';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';
  let browser = '';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/LINE\//.test(ua)) browser = 'LINE';
  else if (/Chrome\//.test(ua) || /CriOS\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua) || /FxiOS\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  return browser ? `${os} · ${browser}` : os;
}

/** 帳號顯示：名稱（email）；系統／合作夥伴顯示名稱 */
export function actorLabel(
  row: Pick<AuditLogEntry, 'email' | 'name' | 'uid'>,
): string {
  if (row.name && row.email) return `${row.name}（${row.email}）`;
  return row.name || row.email || row.uid || '—';
}

/** 對象：類型 + 名稱或編號 */
export function targetLabel(
  row: Pick<AuditLogEntry, 'planName' | 'result' | 'target' | 'targetId'>,
): string {
  const parts: string[] = [];
  if (row.target) parts.push(row.target);
  if (row.planName) parts.push(row.planName);
  else if (row.targetId) parts.push(row.targetId);
  const resultNo =
    row.result?.qkNumber ?? row.result?.orderNumber ?? row.result?.id;
  if (resultNo !== undefined && resultNo !== null && !row.targetId) {
    parts.push(`#${resultNo}`);
  }
  return parts.join(' ') || '—';
}

const FIELD_LABELS: Record<string, string> = {
  checkInDate: '入住日',
  checkInTime: '入住時間',
  disable: '停售',
  archived: '封存',
  enabled: '啟用',
  guestPhone: '客人電話',
  name: '名稱',
  phone: '電話',
  planId: '專案',
  price: '價格',
  rule: '角色',
  status: '狀態',
};

function valueText(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? '是' : '否';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  return JSON.stringify(v);
}

/** 請求內容摘要：每個欄位一行「欄位：值」，最多 maxLines 行 */
export function detailLines(
  detail: AuditLogEntry['detail'],
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  if (detail === null || detail === undefined) return [];
  if (typeof detail === 'string') return [detail];
  const lines = Object.entries(detail).map(
    ([k, v]) =>
      `${FIELD_LABELS[k] ? `${FIELD_LABELS[k]}（${k}）` : k}：${valueText(v)}`,
  );
  if (lines.length > maxLines) {
    return [...lines.slice(0, maxLines), `…還有 ${lines.length - maxLines} 項`];
  }
  return lines;
}

/** 關鍵字比對：帳號、動作、對象、內容、IP 都搜 */
export function matchesKeyword(row: AuditLogEntry, keyword: string): boolean {
  const k = keyword.trim().toLowerCase();
  if (!k) return true;
  const hay = [
    actorLabel(row),
    row.action,
    targetLabel(row),
    row.targetId ?? '',
    row.ip,
    row.message ?? '',
    typeof row.detail === 'string'
      ? row.detail
      : JSON.stringify(row.detail ?? ''),
    JSON.stringify(row.result ?? ''),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(k);
}
