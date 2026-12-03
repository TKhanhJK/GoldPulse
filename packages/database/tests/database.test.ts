import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import { prisma, resolveDatabaseUrl } from '../src/client';

describe('Database Layer Verification', () => {
  beforeAll(async () => {
    // Dọn dẹp bản ghi test nếu có
    await prisma.goldPrice.deleteMany({ where: { symbol: 'TEST_GOLD' } });
    await prisma.coffeePrice.deleteMany({ where: { symbol: 'TEST_COFFEE' } });
    await prisma.news.deleteMany({ where: { source: 'TEST_SOURCE' } });
    await prisma.crawlLog.deleteMany({ where: { source: 'TEST_CRAWLER' } });
  });

  afterAll(async () => {
    // Dọn dẹp sau khi test
    await prisma.goldPrice.deleteMany({ where: { symbol: 'TEST_GOLD' } });
    await prisma.coffeePrice.deleteMany({ where: { symbol: 'TEST_COFFEE' } });
    await prisma.news.deleteMany({ where: { source: 'TEST_SOURCE' } });
    await prisma.crawlLog.deleteMany({ where: { source: 'TEST_CRAWLER' } });
    await prisma.$disconnect();
  });

  it('nên tạo và truy vấn bản ghi GoldPrice thành công', async () => {
    const created = await prisma.goldPrice.create({
      data: {
        symbol: 'TEST_GOLD',
        name: 'Vàng Kiểm Thử',
        source: 'TEST',
        buyPrice: 85.5,
        sellPrice: 87.5,
      },
    });

    expect(created.id).toBeDefined();
    expect(created.symbol).toBe('TEST_GOLD');
    expect(created.buyPrice).toBe(85.5);
    expect(created.sellPrice).toBe(87.5);
    expect(created.sellPrice - created.buyPrice).toBe(2.0); // Spread = 2.0

    const found = await prisma.goldPrice.findFirst({
      where: { symbol: 'TEST_GOLD' },
    });
    expect(found).not.toBeNull();
    expect(found?.name).toBe('Vàng Kiểm Thử');
  });

  it('nên tạo và truy vấn bản ghi CoffeePrice kèm đơn vị và vùng miền thành công', async () => {
    const created = await prisma.coffeePrice.create({
      data: {
        symbol: 'TEST_COFFEE',
        name: 'Cà phê Đắk Lắk Kiểm Thử',
        region: 'Đắk Lắk',
        coffeeType: 'ROBUSTA',
        price: 124500,
        unit: 'VND_PER_KG',
        currency: 'VND',
        source: 'COFFEE_GIACAPHE',
      },
    });

    expect(created.id).toBeDefined();
    expect(created.symbol).toBe('TEST_COFFEE');
    expect(created.price).toBe(124500);
    expect(created.unit).toBe('VND_PER_KG');

    const found = await prisma.coffeePrice.findFirst({
      where: { symbol: 'TEST_COFFEE' },
    });
    expect(found).not.toBeNull();
    expect(found?.region).toBe('Đắk Lắk');
  });

  it('nên hỗ trợ lưu và lọc News theo category GOLD và COFFEE', async () => {
    const coffeeNews = await prisma.news.create({
      data: {
        title: 'Tin cà phê kiểm thử Tây Nguyên',
        summary: 'Tóm tắt tin cà phê kiểm thử',
        source: 'TEST_SOURCE',
        url: `https://test.example.com/coffee-${Date.now()}`,
        category: 'COFFEE',
        publishedAt: new Date(),
      },
    });

    expect(coffeeNews.category).toBe('COFFEE');
    const coffeeCount = await prisma.news.count({
      where: { source: 'TEST_SOURCE', category: 'COFFEE' },
    });
    expect(coffeeCount).toBeGreaterThanOrEqual(1);
  });

  it('nên tạo, truy vấn và tự động xóa PortfolioHolding khi xóa User (Cascade)', async () => {
    const tempUser = await prisma.user.create({
      data: {
        email: `portfolio_db_test_${Date.now()}@goldpulse.vn`,
        passwordHash: 'hashed_pw',
        name: 'Portfolio DB Test',
      },
    });

    const holding = await prisma.portfolioHolding.create({
      data: {
        userId: tempUser.id,
        symbol: 'COFFEE_DAK_LAK',
        assetType: 'COFFEE',
        quantity: 300,
        quantityUnit: 'KG',
        avgBuyPrice: 120000,
        priceUnit: 'VND_PER_KG',
        note: 'Lô test DB',
      },
    });

    expect(holding.id).toBeDefined();
    expect(holding.assetType).toBe('COFFEE');
    expect(holding.quantity).toBe(300);

    await prisma.user.delete({ where: { id: tempUser.id } });
    const afterDelete = await prisma.portfolioHolding.findUnique({ where: { id: holding.id } });
    expect(afterDelete).toBeNull();
  });

  it('nên tạo và truy vấn bản ghi News phân trang thành công', async () => {
    await prisma.news.create({
      data: {
        title: 'Chính sách kiểm thử mới',
        summary: 'Tóm tắt nội dung kiểm thử',
        source: 'TEST_SOURCE',
        url: 'https://test.example.com',
        publishedAt: new Date(),
      },
    });

    const [total, items] = await Promise.all([
      prisma.news.count({ where: { source: 'TEST_SOURCE' } }),
      prisma.news.findMany({
        where: { source: 'TEST_SOURCE' },
        take: 5,
        skip: 0,
        orderBy: { publishedAt: 'desc' },
      }),
    ]);

    expect(total).toBeGreaterThanOrEqual(1);
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items[0].source).toBe('TEST_SOURCE');
  });

  it('nên ghi nhật ký CrawlLog chính xác', async () => {
    const log = await prisma.crawlLog.create({
      data: {
        source: 'TEST_CRAWLER',
        status: 'SUCCESS',
        itemsCount: 10,
        error: null,
      },
    });

    expect(log.id).toBeDefined();
    expect(log.status).toBe('SUCCESS');
    expect(log.itemsCount).toBe(10);
  });

  it('phân giải đúng đường dẫn SQLite tương đối từ apps/web, root và test.db cũng như PostgreSQL', () => {
    const repoRoot = path.resolve(process.cwd(), '../..');
    const webDir = path.resolve(repoRoot, 'apps/web');
    const expectedDev = `file:${path.resolve(repoRoot, 'packages/database/prisma/dev.db').replace(/\\/g, '/')}`;
    const expectedTest = `file:${path.resolve(repoRoot, 'packages/database/prisma/test.db').replace(/\\/g, '/')}`;

    expect(resolveDatabaseUrl('file:../../packages/database/prisma/dev.db', webDir)).toBe(expectedDev);
    expect(resolveDatabaseUrl('file:./packages/database/prisma/dev.db', repoRoot)).toBe(expectedDev);
    expect(resolveDatabaseUrl('file:./dev.db', webDir)).toBe(expectedDev);
    expect(resolveDatabaseUrl('file:./test.db', webDir)).toBe(expectedTest);
    expect(resolveDatabaseUrl('postgresql://user:pass@localhost:5432/db', webDir)).toBe(
      'postgresql://user:pass@localhost:5432/db'
    );
  });
});
