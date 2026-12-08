import nodemailer from 'nodemailer';
import { AlertCondition, AssetType, PriceUnit } from '@goldpulse/types';
import { getShortUnitLabel } from './formatters';
import type { DailyDigestPayload } from './telegram-service';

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

async function dispatchHtmlEmail(
  params: {
    to: string;
    subject: string;
    html: string;
    simulatorSummary: string;
  },
  customTransporter?: MailTransporterLike
): Promise<EmailDispatchResult> {
  const fallbackMessageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (customTransporter || (smtpHost && smtpUser && smtpPass)) {
    try {
      const smtpPort = Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587;
      const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
      const fromAddress =
        process.env.SMTP_FROM?.trim() || `GoldPulse <${smtpUser || 'no-reply@goldpulse.vn'}>`;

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
        to: params.to,
        subject: params.subject,
        html: params.html,
      });

      return {
        success: true,
        messageId: info.messageId || fallbackMessageId,
        recipient: params.to,
        simulated: false,
      };
    } catch (err: unknown) {
      console.error(`[SMTP ERROR] Lỗi khi gửi email tới ${params.to}:`, err);
      return {
        success: false,
        messageId: fallbackMessageId,
        recipient: params.to,
        simulated: false,
        error: err instanceof Error ? err.message : 'Gửi email thất bại',
      };
    }
  }

  console.log(`[FINTECH EMAIL SIMULATOR] ${params.simulatorSummary}`);
  return {
    success: true,
    messageId: fallbackMessageId,
    recipient: params.to,
    simulated: true,
  };
}

export interface SendPasswordResetEmailParams {
  email: string;
  name?: string | null;
  resetUrl: string;
  expiresInMinutes: number;
}

/**
 * Tạo nội dung HTML cho email đặt lại mật khẩu (dùng 1 lần, sống ngắn 15 phút)
 */
export function generatePasswordResetEmailHtml(params: SendPasswordResetEmailParams): string {
  const safeRecipient = escapeHtml(params.name || params.email);
  const safeResetUrl = escapeHtml(params.resetUrl);

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đặt lại mật khẩu GoldPulse</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
    .container { max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .header { background: #0f172a; padding: 22px; text-align: center; }
    .logo { color: #f59e0b; font-size: 20px; font-weight: 800; letter-spacing: -0.4px; }
    .content { padding: 28px; line-height: 1.6; font-size: 14px; color: #334155; }
    .btn { display: inline-block; width: 100%; text-align: center; background-color: #f59e0b; color: #0f172a; font-weight: 700; padding: 12px 20px; border-radius: 8px; text-decoration: none; margin: 20px 0; box-sizing: border-box; }
    .warn { background: #fef3c7; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 14px; font-size: 12px; color: #92400e; }
    .footer { background: #f1f5f9; padding: 16px 24px; text-align: center; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">🔐 GOLDPULSE SECURITY</div>
    </div>
    <div class="content">
      <p>Xin chào <strong>${safeRecipient}</strong>,</p>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản GoldPulse gắn với email này. Nhấn vào nút bên dưới để tạo mật khẩu mới:</p>
      <a href="${safeResetUrl}" class="btn">Đặt Lại Mật Khẩu Ngay</a>
      <div class="warn">
        ⏱️ Liên kết này chỉ sử dụng <strong>1 lần duy nhất</strong> và sẽ tự động hết hạn sau <strong>${params.expiresInMinutes} phút</strong>. Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email — tài khoản của bạn vẫn an toàn.
      </div>
      <p style="font-size: 12px; color: #64748b; margin-top: 16px; word-break: break-all;">
        Nếu nút không hoạt động, hãy dán đường dẫn sau vào trình duyệt:<br />
        ${safeResetUrl}
      </p>
    </div>
    <div class="footer">
      GoldPulse Vietnam Financial Intelligence Platform &bull; Bảo mật tài khoản tự động.
    </div>
  </div>
</body>
</html>`;
}

export async function sendPasswordResetEmail(
  params: SendPasswordResetEmailParams,
  customTransporter?: MailTransporterLike
): Promise<EmailDispatchResult> {
  const html = generatePasswordResetEmailHtml(params);
  return dispatchHtmlEmail(
    {
      to: params.email,
      subject: '[GoldPulse] Yêu cầu đặt lại mật khẩu tài khoản',
      html,
      simulatorSummary: `Đặt lại mật khẩu cho ${params.email} -> ${params.resetUrl} (hết hạn sau ${params.expiresInMinutes} phút)`,
    },
    customTransporter
  );
}

/**
 * Tạo nội dung HTML cho Bản tin giá thị trường hàng ngày (08:30 & 17:00)
 */
export function generateDailyDigestEmailHtml(params: {
  recipientName: string;
  digest: DailyDigestPayload;
}): string {
  const safeName = escapeHtml(params.recipientName);
  const appUrl = escapeHtml((process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, ''));
  const sessionTitle =
    params.digest.sessionLabel === 'MORNING'
      ? 'Bản tin thị trường đầu ngày (08:30)'
      : 'Tổng kết thị trường cuối ngày (17:00)';
  const timeStr = params.digest.generatedAt.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const renderRows = (rows: DailyDigestPayload['goldRows']) =>
    rows
      .map(
        (r) =>
          `<tr>
            <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#475569;font-size:13px;">${escapeHtml(r.label)}</td>
            <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-family:Consolas,monospace;font-weight:700;color:#0f172a;font-size:13px;">${escapeHtml(r.valueText)} ${
              r.deltaText ? `<span style="color:#64748b;font-weight:500;">(${escapeHtml(r.deltaText)})</span>` : ''
            }</td>
          </tr>`
      )
      .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>GoldPulse Daily Market Digest</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;margin:0;padding:24px;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#0f172a;padding:22px;text-align:center;">
      <div style="color:#f59e0b;font-size:20px;font-weight:800;">⚡ GOLDPULSE DAILY DIGEST</div>
      <div style="color:#cbd5e1;font-size:12px;margin-top:4px;">${escapeHtml(sessionTitle)} &bull; ${escapeHtml(timeStr)}</div>
    </div>
    <div style="padding:26px;">
      <p style="margin-top:0;font-size:14px;color:#334155;">Xin chào <strong>${safeName}</strong>, đây là bảng tóm tắt nhanh thị trường Vàng &amp; Cà phê hôm nay:</p>
      ${
        params.digest.goldRows.length > 0
          ? `<h3 style="font-size:13px;text-transform:uppercase;color:#b45309;margin:18px 0 8px;">🥇 Giá Vàng</h3>
             <table style="width:100%;border-collapse:collapse;">${renderRows(params.digest.goldRows)}</table>`
          : ''
      }
      ${
        params.digest.coffeeRows.length > 0
          ? `<h3 style="font-size:13px;text-transform:uppercase;color:#047857;margin:20px 0 8px;">☕ Giá Cà Phê</h3>
             <table style="width:100%;border-collapse:collapse;">${renderRows(params.digest.coffeeRows)}</table>`
          : ''
      }
      ${
        params.digest.worldSummary
          ? `<p style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#334155;">🌍 ${escapeHtml(
              params.digest.worldSummary
            )}</p>`
          : ''
      }
      ${
        params.digest.aiBriefing
          ? `<div style="margin-top:14px;padding:14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:13px;color:#78350f;line-height:1.55;">
              <strong style="display:block;margin-bottom:4px;color:#92400e;">🤖 Nhận định AI GoldPulse</strong>
              ${escapeHtml(params.digest.aiBriefing)}
            </div>`
          : ''
      }
      <a href="${appUrl}" style="display:block;text-align:center;background:#f59e0b;color:#0f172a;font-weight:700;padding:12px 18px;border-radius:8px;text-decoration:none;margin-top:20px;font-size:14px;">Mở Dashboard GoldPulse</a>
    </div>
    <div style="background:#f1f5f9;padding:14px;text-align:center;font-size:11px;color:#94a3b8;">
      Bạn có thể bật/tắt Bản tin hàng ngày bất kỳ lúc nào trong Cài đặt tài khoản GoldPulse.
    </div>
  </div>
</body>
</html>`;
}

export async function sendDailyDigestEmail(
  params: {
    email: string;
    name?: string | null;
    digest: DailyDigestPayload;
  },
  customTransporter?: MailTransporterLike
): Promise<EmailDispatchResult> {
  const sessionTag = params.digest.sessionLabel === 'MORNING' ? 'Đầu ngày 08:30' : 'Cuối ngày 17:00';
  const html = generateDailyDigestEmailHtml({
    recipientName: params.name || params.email,
    digest: params.digest,
  });

  return dispatchHtmlEmail(
    {
      to: params.email,
      subject: `[GoldPulse] Bản tin giá Vàng & Cà phê (${sessionTag})`,
      html,
      simulatorSummary: `Daily Digest (${sessionTag}) tới ${params.email}`,
    },
    customTransporter
  );
}

