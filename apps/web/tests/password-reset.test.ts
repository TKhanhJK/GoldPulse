import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from '@goldpulse/database';
import { createToken, hashPassword, verifyPassword } from '../lib/auth';
import {
  createPasswordResetToken,
  hashResetToken,
  maskEmailAddress,
  validatePasswordResetToken,
} from '../lib/password-reset';
import { POST as forgotPasswordPost } from '../app/api/auth/forgot-password/route';
import {
  GET as resetPasswordGet,
  POST as resetPasswordPost,
} from '../app/api/auth/reset-password/route';
import { POST as loginPost } from '../app/api/auth/login/route';
import { PATCH as patchProfile } from '../app/api/auth/profile/route';

describe('Password Reset (Forgot/Reset via Email) & Safe Google Unlink Tests', () => {
  const createdUserIds: string[] = [];
  let ipCounter = 10;

  function nextIp() {
    ipCounter += 1;
    return `203.0.113.${ipCounter}`;
  }

  afterEach(async () => {
    while (createdUserIds.length > 0) {
      const id = createdUserIds.pop()!;
      await prisma.user.deleteMany({ where: { id } });
    }
  });

  it('1. Băm SHA-256 token trước khi lưu DB, vô hiệu hóa token cũ và ẩn bớt email hiển thị', async () => {
    expect(maskEmailAddress('nguyen.an@goldpulse.vn')).toBe('ng***@goldpulse.vn');
    expect(maskEmailAddress('a@test.com')).toBe('a***@test.com');

    const user = await prisma.user.create({
      data: {
        email: `reset_hash_${Date.now()}@goldpulse.vn`,
        passwordHash: await hashPassword('InitialPass123!'),
        name: 'Reset Hash User',
      },
    });
    createdUserIds.push(user.id);

    const first = await createPasswordResetToken(user.id);
    expect(first.tokenHash).toBe(hashResetToken(first.rawToken));
    expect(first.tokenHash).not.toBe(first.rawToken);

    // Tạo token thứ 2 phải tự xóa token chưa dùng trước đó của cùng user
    const second = await createPasswordResetToken(user.id);
    const firstCheck = await validatePasswordResetToken(first.rawToken);
    const secondCheck = await validatePasswordResetToken(second.rawToken);

    expect(firstCheck.ok).toBe(false);
    expect(secondCheck.ok).toBe(true);
    if (secondCheck.ok) {
      expect(secondCheck.emailMasked).toContain('***@goldpulse.vn');
    }
  });

  it('2. POST /api/auth/forgot-password chống dò email (Anti-User-Enumeration) và tạo token hợp lệ', async () => {
    const uniqueEmail = `forgot_test_${Date.now()}@goldpulse.vn`;
    const user = await prisma.user.create({
      data: {
        email: uniqueEmail,
        passwordHash: await hashPassword('OldSecret123!'),
        name: 'Forgot Tester',
      },
    });
    createdUserIds.push(user.id);

    // Email không hợp lệ -> 400
    const badRes = await forgotPasswordPost(
      new Request('http://localhost:3000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ email: 'not-an-email' }),
      })
    );
    expect(badRes.status).toBe(400);

    // Email không tồn tại -> vẫn trả 200 cùng thông điệp chung
    const unknownRes = await forgotPasswordPost(
      new Request('http://localhost:3000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ email: 'nobody_here@goldpulse.vn' }),
      })
    );
    expect(unknownRes.status).toBe(200);
    const unknownJson = await unknownRes.json();

    // Email có tồn tại -> trả 200 cùng thông điệp và tạo bản ghi PasswordResetToken
    const knownRes = await forgotPasswordPost(
      new Request('http://localhost:3000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ email: uniqueEmail }),
      })
    );
    expect(knownRes.status).toBe(200);
    const knownJson = await knownRes.json();

    expect(knownJson.message).toBe(unknownJson.message);

    const tokens = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });
    expect(tokens.length).toBe(1);
    expect(tokens[0].usedAt).toBeNull();
  });

  it('3. Luồng GET & POST /api/auth/reset-password đặt lại mật khẩu 1 lần, chặn dùng lại và chặn token hết hạn', async () => {
    const email = `reset_flow_${Date.now()}@goldpulse.vn`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: null,
        googleId: `google_sub_reset_${Date.now()}`,
        authProvider: 'GOOGLE',
        name: 'Google Reset User',
      },
    });
    createdUserIds.push(user.id);

    // 1. Token hết hạn -> 400 expired
    const expired = await createPasswordResetToken(user.id, -5);
    const expiredRes = await resetPasswordGet(
      new Request(`http://localhost:3000/api/auth/reset-password?token=${encodeURIComponent(expired.rawToken)}`)
    );
    expect(expiredRes.status).toBe(400);
    expect((await expiredRes.json()).reason).toBe('expired');

    // 2. Token hợp lệ -> GET trả valid=true
    const fresh = await createPasswordResetToken(user.id, 15);
    const validRes = await resetPasswordGet(
      new Request(`http://localhost:3000/api/auth/reset-password?token=${encodeURIComponent(fresh.rawToken)}`)
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.valid).toBe(true);
    expect(validJson.emailMasked).toContain('***@goldpulse.vn');

    // 3. POST đặt lại mật khẩu thành công -> nâng cấp GOOGLE thành BOTH
    const postRes = await resetPasswordPost(
      new Request('http://localhost:3000/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          token: fresh.rawToken,
          newPassword: 'BrandNewPassword2026!',
        }),
      })
    );
    expect(postRes.status).toBe(200);

    const updatedUser = await prisma.user.findUnique({ where: { id: user.id } });
    expect(updatedUser?.authProvider).toBe('BOTH');
    expect(await verifyPassword('BrandNewPassword2026!', updatedUser!.passwordHash!)).toBe(true);

    // 4. Dùng lại cùng token lần thứ 2 -> bị từ chối 400 (used)
    const replayRes = await resetPasswordPost(
      new Request('http://localhost:3000/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          token: fresh.rawToken,
          newPassword: 'AnotherPassword999!',
        }),
      })
    );
    expect(replayRes.status).toBe(400);
    expect((await replayRes.json()).reason).toBe('used');

    // 5. Đăng nhập bằng mật khẩu mới thành công
    const loginRes = await loginPost(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          email,
          password: 'BrandNewPassword2026!',
        }),
      })
    );
    expect(loginRes.status).toBe(200);
  });

  it('4. PATCH /api/auth/profile chặn gỡ liên kết Google khi chưa có mật khẩu và cho phép gỡ khi đã có mật khẩu', async () => {
    const user = await prisma.user.create({
      data: {
        email: `unlink_google_${Date.now()}@goldpulse.vn`,
        passwordHash: null,
        googleId: `sub_unlink_${Date.now()}`,
        authProvider: 'GOOGLE',
        name: 'Google Only User',
      },
    });
    createdUserIds.push(user.id);

    const token = createToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'USER',
    });

    // Chưa có mật khẩu mà đòi gỡ Google -> chặn 400 để không bị khóa tài khoản
    const blockedRes = await patchProfile(
      new Request('http://localhost:3000/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ unlinkGoogle: true }),
      })
    );
    expect(blockedRes.status).toBe(400);

    // Đặt mật khẩu mới + gỡ liên kết Google -> 200 và chuyển sang LOCAL
    const okRes = await patchProfile(
      new Request('http://localhost:3000/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          newPassword: 'LocalBackupPass2026!',
          unlinkGoogle: true,
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.user.googleLinked).toBe(false);
    expect(okJson.user.hasPassword).toBe(true);
    expect(okJson.user.authProvider).toBe('LOCAL');
  });
});
