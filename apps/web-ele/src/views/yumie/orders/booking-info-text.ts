import type { CreateAdminOrderResult } from '#/api/orders';
import type { HotelMeta } from '#/store/hotel';

const MINUTE = 60 * 1000;
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 換算成台灣時間的日期、星期、時刻 */
function taipeiParts(ms: number) {
  // 台灣沒有夏令時間，固定 +8；平移後用 UTC getter 讀，不受電腦時區影響。
  const d = new Date(ms + 8 * 60 * MINUTE);
  const iso = d.toISOString();
  return {
    date: iso.slice(0, 10).replaceAll('-', '/'),
    time: iso.slice(11, 16),
    weekday: WEEKDAYS[d.getUTCDay()],
  };
}

function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} 小時` : '', rest ? `${rest} 分鐘` : '']
    .filter(Boolean)
    .join(' ');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * 代客預約成功後，客服貼給客人的統一訂房資訊。
 * 沒有資料的欄位整行不寫。最後一段用旅館設定的「預訂完成頁尾」，
 * 跟客人自己在 Yumie 訂房看到的一樣；「核銷碼」也沿用客人網站的叫法。
 */
export function bookingInfoText(
  order: CreateAdminOrderResult,
  hotel?: HotelMeta | null,
): string {
  // 旅館名稱常帶網頁標題用的尾巴，例如「浮逸飯店永和館 | 休息預約」
  const hotelName = text(hotel?.hotelName).split(/[|｜]/)[0]?.trim();
  const lines = ['【休息預約成功】'];
  const add = (label: string, value?: null | number | string) => {
    if (value !== undefined && value !== null && value !== '') {
      lines.push(`${label}：${value}`);
    }
  };

  add('旅館', hotelName);
  const start = Date.parse(order.checkinDatetime ?? '');
  const minutes = Number(order.reservedMinutes) || 0;
  if (!Number.isNaN(start)) {
    const from = taipeiParts(start);
    add('日期', `${from.date}（${from.weekday}）`);
    if (minutes > 0) {
      const to = taipeiParts(start + minutes * MINUTE);
      const nextDay = to.date === from.date ? '' : '隔天 ';
      add(
        '時間',
        `${from.time}～${nextDay}${to.time}（${durationText(minutes)}）`,
      );
    } else {
      add('時間', from.time);
    }
  }
  const bonus = order.membershipBenefit;
  if (bonus?.applied && bonus.freeRestMinutes) {
    add('會員優惠', `已加送 ${durationText(bonus.freeRestMinutes)}`);
  }
  add('方案', order.plan_name);
  const price = Number(order.price);
  if (price > 0) add('金額', `NT$ ${price.toLocaleString('en-US')}`);
  add('預約號碼', order.qkNumber);
  add('核銷碼', order.verifyNumber);

  const contact = [
    ['地址', text(hotel?.hotelAddress)],
    ['電話', text(hotel?.hotelPhone)],
  ].filter(([, value]) => value);
  if (contact.length > 0) {
    lines.push('', ...contact.map(([label, value]) => `${label}：${value}`));
  }
  const notice = text(hotel?.confirmScreenFooterMessage);
  if (notice) lines.push('', notice);
  return lines.join('\n');
}
