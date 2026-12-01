/**
 * Phân tích chuỗi ngày giờ phổ biến trên các trang báo & cơ quan nhà nước Việt Nam sang đối tượng Date.
 * Hỗ trợ:
 *  - ISO-8601 (2026-10-15T08:30:00Z, 2026-10-15T08:30:00+07:00)
 *  - DD/MM/YYYY HH:mm(:ss)? hoặc DD-MM-YYYY HH:mm(:ss)?
 *  - HH:mm DD/MM/YYYY hoặc HH:mm - DD/MM/YYYY
 *  - DD/MM/YYYY hoặc DD-MM-YYYY
 */
export function parseVietnameseDate(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;

  // 1. Định dạng ISO-8601 (ưu tiên khi có năm 4 chữ số ở đầu)
  if (/^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(cleaned)) {
    const normalized = cleaned.includes('T') || cleaned.endsWith('Z')
      ? cleaned
      : cleaned.includes(' ')
      ? `${cleaned.replace(' ', 'T')}+07:00`
      : `${cleaned}T00:00:00+07:00`;
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // 2. DD/MM/YYYY HH:mm(:ss)? hoặc DD-MM-YYYY HH:mm(:ss)?
  const dmyTimeMatch = cleaned.match(
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\s,\-]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  // 3. HH:mm(:ss)? DD/MM/YYYY
  const timeDmyMatch = cleaned.match(
    /(\d{1,2}):(\d{2})(?::(\d{2}))?[\s,\-|]+(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/
  );

  let day: number;
  let month: number;
  let year: number;
  let hour = 0;
  let minute = 0;
  let second = 0;

  if (timeDmyMatch) {
    hour = Number.parseInt(timeDmyMatch[1], 10);
    minute = Number.parseInt(timeDmyMatch[2], 10);
    second = timeDmyMatch[3] ? Number.parseInt(timeDmyMatch[3], 10) : 0;
    day = Number.parseInt(timeDmyMatch[4], 10);
    month = Number.parseInt(timeDmyMatch[5], 10);
    year = Number.parseInt(timeDmyMatch[6], 10);
  } else if (dmyTimeMatch) {
    day = Number.parseInt(dmyTimeMatch[1], 10);
    month = Number.parseInt(dmyTimeMatch[2], 10);
    year = Number.parseInt(dmyTimeMatch[3], 10);
    hour = dmyTimeMatch[4] ? Number.parseInt(dmyTimeMatch[4], 10) : 0;
    minute = dmyTimeMatch[5] ? Number.parseInt(dmyTimeMatch[5], 10) : 0;
    second = dmyTimeMatch[6] ? Number.parseInt(dmyTimeMatch[6], 10) : 0;
  } else {
    return null;
  }

  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const isoString = `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}+07:00`;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  // Kiểm tra tránh ngày không tồn tại như 31/02
  const checkDate = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() + 1 !== month ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}
