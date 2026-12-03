import nodemailer from 'nodemailer';
import { AlertCondition, AssetType, PriceUnit } from '@goldpulse/types';
import { getShortUnitLabel } from './formatters';

export interface SendAlertEmailParams {
  email: string;
  name?: string | null;
  symbol: string;
  symbolName?: string;
  assetType?: AssetType;
  unit?: PriceUnit;
  condition: AlertCondition;
  targetPrice: number;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  currentPrice: number;
  triggeredAt?: Date;
}

function formatEmailNumber(value: number, unit: PriceUnit): string {
  if (unit === 'VND_PER_KG') {
    return Math.round(value).toLocaleString('vi-VN');
  }
  return value.toLocaleString('vi-VN');
}

export interface EmailDispatchResult {
  success: boolean;
  messageId: string;
  recipient: string;
  simulated: boolean;
  error?: string;
}

export interface MailTransporterLike {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    html: string;
  }): Promise<{ messageId?: string }>;
}

/**
 * Escape các ký tự đặc biệt HTML để phòng chống HTML/XSS injection trong email
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Tạo nội dung HTML cho email cảnh báo giá vàng theo phong cách Fintech Minimalist
 */
export function generateAlertEmailHtml(params: SendAlertEmailParams): string {
  const isUpward = params.condition === 'ABOVE' || params.condition === 'PERCENT_UP';
  const isPercent = params.condition === 'PERCENT_UP' || params.condition === 'PERCENT_DOWN';
  const conditionText =
    params.condition === 'ABOVE'
      ? 'Vượt trên ngưỡng'
      : params.condition === 'BELOW'
      ? 'Rơi xuống dưới ngưỡng'
      : params.condition === 'PERCENT_UP'
      ? `Tăng vượt +${params.percentThreshold ?? 0}%`
      : `Giảm vượt -${params.percentThreshold ?? 0}%`;
  const badgeBg = isUpward ? '#ecfdf5' : '#fef2f2';
  const badgeBorder = isUpward ? '#a7f3d0' : '#fecaca';
  const badgeColor = isUpward ? '#065f46' : '#991b1b';
  const safeRecipient = escapeHtml(params.name || params.email);
  const safeProduct = escapeHtml(params.symbolName || params.symbol);
  const appUrl = escapeHtml(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000');
  const dateFormatted = (params.triggeredAt || new Date()).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const unit: PriceUnit = params.unit ?? 'MILLION_VND_PER_TAEL';
  const unitText = getShortUnitLabel(unit, 'vi');
  const isCoffee = params.assetType === 'COFFEE' || unit === 'VND_PER_KG' || unit === 'USD_PER_TON' || unit === 'USC_PER_LB';
  const targetDisplay = isPercent
    ? `${params.condition === 'PERCENT_UP' ? '+' : '-'}${params.percentThreshold ?? 0}% (từ mốc ${formatEmailNumber(
        params.baselinePrice ?? params.targetPrice,
        unit
      )} ${unit === 'MILLION_VND_PER_TAEL' ? 'tr' : unitText})`
    : `${formatEmailNumber(params.targetPrice, unit)} ${unitText}`;
  const currentDisplay = `${formatEmailNumber(params.currentPrice, unit)} ${unitText}`;
  const dashboardPath = isCoffee ? `${appUrl}/coffee` : appUrl;
  const conditionSymbolLabel =
    params.condition === 'ABOVE'
      ? '≥ (Lớn hơn hoặc bằng)'
      : params.condition === 'BELOW'
      ? '≤ (Nhỏ hơn hoặc bằng)'
      : params.condition === 'PERCENT_UP'
      ? '↑ Biến động tăng theo %'
      : '↓ Biến động giảm theo %';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GoldPulse Price Alert</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #0f172a; padding: 24px; text-align: center; }
    .logo { color: #f59e0b; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; text-decoration: none; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 16px; font-weight: 500; color: #334155; margin-bottom: 20px; }
    .alert-banner { display: inline-block; padding: 6px 14px; border-radius: 9999px; font-size: 13px; font-weight: 600; background-color: ${badgeBg}; border: 1px solid ${badgeBorder}; color: ${badgeColor}; margin-bottom: 24px; }
    .price-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin-bottom: 24px; }
    .price-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
    .price-row:last-child { border-bottom: none; }
    .label { color: #64748b; font-size: 14px; }
    .value { font-family: 'JetBrains Mono', Consolas, monospace; font-size: 16px; font-weight: 700; color: #0f172a; }
    .highlight-price { font-size: 20px; color: ${isUpward ? '#059669' : '#dc2626'}; }
    .note { font-size: 13px; color: #64748b; line-height: 1.6; margin-bottom: 24px; }
    .btn { display: inline-block; width: 100%; text-align: center; background-color: #f59e0b; color: #000000; font-weight: 700; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-size: 14px; box-sizing: border-box; }
    .footer { background: #f1f5f9; padding: 18px 24px; text-align: center; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">⚡ GOLDPULSE INTELLIGENCE</div>
    </div>
    <div class="content">
      <div class="greeting">Xin chào <strong>${safeRecipient}</strong>,</div>
      <div class="alert-banner">
        ⚠️ CẢNH BÁO GIÁ: ${conditionText.toUpperCase()}
      </div>
      <p style="margin-top: 0; color: #334155; font-size: 14px; line-height: 1.5;">
        Mã sản phẩm <strong>${safeProduct}</strong> vừa đạt điều kiện cảnh báo giá của bạn vào lúc <strong>${dateFormatted}</strong>.
      </p>

      <div class="price-box">
        <div class="price-row">
          <span class="label">Sản phẩm theo dõi:</span>
          <span class="value">${safeProduct}</span>
        </div>
        <div class="price-row">
          <span class="label">Mức giá mục tiêu bạn đặt:</span>
          <span class="value">${targetDisplay}</span>
        </div>
        <div class="price-row">
          <span class="label">Điều kiện kích hoạt:</span>
          <span class="value">${conditionSymbolLabel}</span>
        </div>
        <div class="price-row">
          <span class="label">Giá thị trường hiện tại:</span>
          <span class="value highlight-price">${currentDisplay}</span>
        </div>
      </div>

      <p class="note">
        💡 <em>Mẹo:</em> Bạn có thể truy cập dashboard GoldPulse để xem biểu đồ dự báo xu hướng trí tuệ nhân tạo và các phân tích kỹ thuật chuyên sâu trước khi đưa ra quyết định giao dịch.
      </p>

      <a href="${dashboardPath}" class="btn">Xem Chi Tiết Biểu Đồ & Thị Trường</a>
    </div>
    <div class="footer">
      GoldPulse Vietnam Financial Intelligence Platform &bull; Hệ thống thông báo tự động.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Gửi email cảnh báo giá
 * Tự động chuyển đổi giữa SMTP thực tế qua Nodemailer (nếu cấu hình) và Simulation Logger (môi trường dev/test)
 */
export async function sendPriceAlertEmail(
  params: SendAlertEmailParams,
  customTransporter?: MailTransporterLike
): Promise<EmailDispatchResult> {
  const html = generateAlertEmailHtml(params);
  const fallbackMessageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const unit: PriceUnit = params.unit ?? 'MILLION_VND_PER_TAEL';
  const unitText = getShortUnitLabel(unit, 'vi');
  const conditionLabel =
    params.condition === 'ABOVE'
      ? `vượt trên ${formatEmailNumber(params.targetPrice, unit)} ${unitText}`
      : params.condition === 'BELOW'
      ? `rơi dưới ${formatEmailNumber(params.targetPrice, unit)} ${unitText}`
      : params.condition === 'PERCENT_UP'
      ? `tăng vượt +${params.percentThreshold ?? 0}%`
      : `giảm vượt -${params.percentThreshold ?? 0}%`;
  const subject = `[GoldPulse] Cảnh báo giá ${params.symbolName || params.symbol} ${conditionLabel}`;

  // Kiểm tra nếu có cấu hình SMTP thực tế hoặc transporter được inject
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (customTransporter || (smtpHost && smtpUser && smtpPass)) {
    try {
      const smtpPort = Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587;
      const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
      const fromAddress = process.env.SMTP_FROM?.trim() || `GoldPulse Alerts <${smtpUser || 'alerts@goldpulse.vn'}>`;

      const transporter: MailTransporterLike =
        customTransporter ||
        nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpSecure,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

      const info = await transporter.sendMail({
        from: fromAddress,
        to: params.email,
        subject,
        html,
      });

      return {
        success: true,
        messageId: info.messageId || fallbackMessageId,
        recipient: params.email,
        simulated: false,
      };
    } catch (err: unknown) {
      console.error(`[SMTP ERROR] Lỗi khi gửi email tới ${params.email}:`, err);
      return {
        success: false,
        messageId: fallbackMessageId,
        recipient: params.email,
        simulated: false,
        error: err instanceof Error ? err.message : 'Gửi email thất bại',
      };
    }
  }

  // Chế độ mô phỏng Fintech Email Dispatcher (khi chưa cấu hình SMTP)
  console.log(`[FINTECH EMAIL SIMULATOR] Đã gửi thông báo cảnh báo giá thành công tới ${params.email}:`);
  console.log(` -> Mã: ${params.symbol} | Mục tiêu: ${params.targetPrice} | Hiện tại: ${params.currentPrice} | ĐK: ${params.condition}`);

  return {
    success: true,
    messageId: fallbackMessageId,
    recipient: params.email,
    simulated: true,
  };
}

