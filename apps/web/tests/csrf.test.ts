import { describe, it, expect } from 'vitest';
import { verifySameOriginRequest } from '../lib/csrf';
import { POST as logoutPost } from '../app/api/auth/logout/route';

describe('CSRF Same-Origin Protection Tests', () => {
  it('1. Cho phép các phương thức an toàn (GET/HEAD) và request dùng Bearer token', () => {
    const getReq = new Request('http://localhost:3000/api/alerts', {
      method: 'GET',
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(verifySameOriginRequest(getReq)).toBeNull();

    const bearerReq = new Request('http://localhost:3000/api/alerts', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example.com',
        Authorization: 'Bearer some_api_token',
      },
    });
    expect(verifySameOriginRequest(bearerReq)).toBeNull();
  });

  it('2. Cho phép request cùng nguồn gốc (same-origin) qua Origin hoặc Referer', () => {
    const sameOriginReq = new Request('http://localhost:3000/api/alerts', {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        Host: 'localhost:3000',
      },
    });
    expect(verifySameOriginRequest(sameOriginReq)).toBeNull();

    const sameRefererReq = new Request('http://localhost:3000/api/alerts', {
      method: 'DELETE',
      headers: {
        Referer: 'http://localhost:3000/admin?tab=alerts',
      },
    });
    expect(verifySameOriginRequest(sameRefererReq)).toBeNull();
  });

  it('3. Từ chối 403 đối với request POST/PATCH/DELETE khác nguồn (CSRF)', async () => {
    const crossOriginReq = new Request('http://localhost:3000/api/alerts', {
      method: 'POST',
      headers: {
        Origin: 'https://attacker.evil',
        Cookie: 'gp_token=fake',
      },
    });
    const res = verifySameOriginRequest(crossOriginReq);
    expect(res).not.toBeNull();
    expect(res?.status).toBe(403);

    // Kiểm tra tích hợp trực tiếp trên endpoint /api/auth/logout
    const logoutRes = await logoutPost(
      new Request('http://localhost:3000/api/auth/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://attacker.evil',
        },
      })
    );
    expect(logoutRes.status).toBe(403);
  });
});
