import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const COMPONENTS_DIR = path.resolve(__dirname, '../components');

describe('Navbar Alignment, Typography & Layout Regression Tests', () => {
  it('1. SiteNavbar sử dụng chữ lớn hơn (text-sm) và khóa 1 dòng (whitespace-nowrap, shrink-0, h-9)', () => {
    const content = fs.readFileSync(path.join(COMPONENTS_DIR, 'site-navbar.tsx'), 'utf8');

    expect(content).toContain('xl:text-sm');
    expect(content).toContain('whitespace-nowrap');
    expect(content).toContain('shrink-0');
    expect(content).toContain('h-9');
    expect(content).toContain("href: '/coffee'");
    expect(content).toContain("href: '/analytics'");
    expect(content).toContain("href: '/prediction'");
    expect(content).toContain("href: '/portfolio'");
    expect(content).toContain("href: '/alerts'");
  });

  it('2. DashboardShell tái sử dụng SiteNavbar thống nhất thay vì tự nhân bản thanh điều hướng chật hẹp', () => {
    const content = fs.readFileSync(path.join(COMPONENTS_DIR, 'dashboard-shell.tsx'), 'utf8');

    expect(content).toContain("import { SiteNavbar } from './site-navbar'");
    expect(content).toContain('<SiteNavbar');
    expect(content).not.toContain('<header className="sticky top-0');
  });

  it('3. BrandLogo xếp dòng phụ dọc dưới tên thương hiệu và giữ whitespace-nowrap', () => {
    const content = fs.readFileSync(path.join(COMPONENTS_DIR, 'brand-logo.tsx'), 'utf8');

    expect(content).toContain('flex-col justify-center leading-none whitespace-nowrap');
    expect(content).toContain('Fintech Intelligence');
  });

  it('4. AppearanceControls đồng bộ chiều cao h-9 cho cả bộ chuyển ngôn ngữ và nút sáng/tối', () => {
    const content = fs.readFileSync(path.join(COMPONENTS_DIR, 'appearance-controls.tsx'), 'utf8');

    expect(content).toContain('h-9 rounded-xl');
    expect(content).toContain('w-9 h-9 rounded-xl');
  });
});
