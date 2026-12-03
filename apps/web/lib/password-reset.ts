import crypto from 'crypto';
import { prisma } from '@goldpulse/database';
import { hashPassword } from './auth';

export const PASSWORD_RESET_TTL_MINUTES = 15;

export interface CreatedResetToken {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
}

export type ResetTokenValidationResult =
  | {
      ok: true;
      tokenId: string;
      userId: string;
      emailMasked: string;
      expiresAt: Date;
    }
  | {
      ok: false;
      reason: 'invalid' | 'expired' | 'used';
    };

/**
 * Băm token đặt lại mật khẩu bằng SHA-256 trước khi lưu xuống DB.
 * Không bao giờ lưu raw token trong cơ sở dữ liệu.
 */
export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

/**
 * Ẩn bớt địa chỉ email khi hiển thị trên trang đặt lại mật khẩu (ví dụ: in***@goldpulse.vn)
 */
export function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Tạo token đặt lại mật khẩu mới (256-bit ngẫu nhiên, sống 15 phút)
 * và vô hiệu hóa toàn bộ token chưa sử dụng trước đó của cùng user.
 */
export async function createPasswordResetToken(
  userId: string,
  ttlMinutes = PASSWORD_RESET_TTL_MINUTES
): Promise<CreatedResetToken> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({
      where: {
        userId,
        usedAt: null,
      },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    }),
  ]);

  return { rawToken, tokenHash, expiresAt };
}

/**
 * Kiểm tra tính hợp lệ của token đặt lại mật khẩu (tồn tại, chưa dùng, chưa hết hạn)
 */
export async function validatePasswordResetToken(
  rawToken: string | null | undefined
): Promise<ResetTokenValidationResult> {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 20) {
    return { ok: false, reason: 'invalid' };
  }

  const tokenHash = hashResetToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: { id: true, email: true },
      },
    },
  });

  if (!record || !record.user) {
    return { ok: false, reason: 'invalid' };
  }

  if (record.usedAt) {
    return { ok: false, reason: 'used' };
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    return { ok: false, reason: 'expired' };
  }

  return {
    ok: true,
    tokenId: record.id,
    userId: record.user.id,
    emailMasked: maskEmailAddress(record.user.email),
    expiresAt: record.expiresAt,
  };
}

/**
 * Xác thực token dùng 1 lần và đặt lại mật khẩu mới một cách nguyên tử (atomic transaction).
 * Đồng bộ authProvider thành BOTH nếu tài khoản đã liên kết Google.
 */
export async function consumePasswordResetToken(
  rawToken: string,
  newPassword: string
): Promise<
  | { ok: true; userId: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'used' | 'weak_password' }
> {
  if (!newPassword || newPassword.length < 6) {
    return { ok: false, reason: 'weak_password' };
  }

  const check = await validatePasswordResetToken(rawToken);
  if (!check.ok) {
    return { ok: false, reason: check.reason };
  }

  const user = await prisma.user.findUnique({
    where: { id: check.userId },
    select: { id: true, googleId: true },
  });

  if (!user) {
    return { ok: false, reason: 'invalid' };
  }

  const nextPasswordHash = await hashPassword(newPassword);
  const nextProvider = user.googleId ? 'BOTH' : 'LOCAL';
  const now = new Date();

  const updatedCount = await prisma.$transaction(async (tx) => {
    // Đánh dấu usedAt có điều kiện usedAt === null để chống race condition dùng token 2 lần song song
    const markRes = await tx.passwordResetToken.updateMany({
      where: {
        id: check.tokenId,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (markRes.count !== 1) {
      return 0;
    }

    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: nextPasswordHash,
        authProvider: nextProvider,
      },
    });

    // Dọn sạch các token chưa dùng khác của cùng user (nếu có)
    await tx.passwordResetToken.deleteMany({
      where: {
        userId: user.id,
        id: { not: check.tokenId },
      },
    });

    return 1;
  });

  if (updatedCount !== 1) {
    return { ok: false, reason: 'used' };
  }

  return { ok: true, userId: user.id };
}
