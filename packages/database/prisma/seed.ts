import { prisma } from '../src/client';

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Từ chối chạy seed xóa dữ liệu trên môi trường production (đặt ALLOW_PROD_SEED=true nếu chủ đích).');
  }

  console.log('--- Đang bắt đầu quá trình Seed Dữ liệu GoldPulse ---');

  // 1. Dọn dẹp dữ liệu cũ nếu có
  await prisma.passwordResetToken.deleteMany({});
  await prisma.portfolioHolding.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.alertLog.deleteMany({});
  await prisma.priceAlert.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.goldPrice.deleteMany({});
  await prisma.coffeePrice.deleteMany({});
  await prisma.news.deleteMany({});
  await prisma.crawlLog.deleteMany({});

  console.log('-> Đã xóa dữ liệu cũ.');

  // 2. Seed Tin tức & Chính sách vàng tiêu biểu
  const newsList = [
    {
      title: 'Ngân hàng Nhà nước lấy ý kiến sửa đổi Nghị định 24/2012/NĐ-CP về quản lý thị trường vàng',
      summary: 'Dự thảo đề xuất sửa đổi cơ chế độc quyền sản xuất vàng miếng SJC, xem xét cấp phép nhập khẩu vàng nguyên liệu cho các doanh nghiệp đủ điều kiện nhằm tăng nguồn cung cho thị trường.',
      source: 'Cổng TTĐT Ngân hàng Nhà nước',
      url: 'https://sbv.gov.vn',
      publishedAt: new Date('2026-09-20T08:30:00Z'),
    },
    {
      title: 'Triển khai đồng bộ hóa đơn điện tử từng lần trong giao dịch mua bán vàng bạc',
      summary: 'Tổng cục Thuế tăng cường giám sát việc xuất hóa đơn điện tử khởi tạo từ máy tính tiền đối với các tiệm vàng, xử lý nghiêm tình trạng chênh lệch giá không minh bạch.',
      source: 'Bộ Tài Chính / Tổng Cục Thuế',
      url: 'https://gdt.gov.vn',
      publishedAt: new Date('2026-09-18T10:15:00Z'),
    },
    {
      title: '4 Ngân hàng Quốc doanh và SJC bán vàng miếng trực tiếp cho người dân',
      summary: 'Vietcombank, Agribank, BIDV, VietinBank và SJC tiếp tục triển khai đăng ký mua vàng trực tuyến, góp phần ổn định tâm lý thị trường và thu hẹp chênh lệch với giá quốc tế.',
      source: 'Báo Chính Phủ',
      url: 'https://baochinhphu.vn',
      publishedAt: new Date('2026-09-15T14:00:00Z'),
    },
    {
      title: 'Đề xuất nghiên cứu thành lập Sàn giao dịch vàng quốc gia tại Việt Nam',
      summary: 'Hiệp hội Kinh doanh Vàng kiến nghị xây dựng sàn giao dịch vàng tập trung nhằm minh bạch hóa thị trường, huy động nguồn vàng tích trữ trong dân vào sản xuất kinh doanh.',
      source: 'VnEconomy',
      url: 'https://vneconomy.vn',
      publishedAt: new Date('2026-09-12T09:00:00Z'),
    },
    {
      title: 'Tăng cường thanh tra, kiểm tra phòng chống đầu cơ và thao túng giá vàng',
      summary: 'Thanh tra Chính phủ phối hợp cùng NHNN và Bộ Công an kiểm tra liên ngành việc chấp hành chính sách pháp luật của các đơn vị kinh doanh vàng hàng đầu.',
      source: 'Báo Tiền Phong',
      url: 'https://tienphong.vn',
      publishedAt: new Date('2026-09-08T07:45:00Z'),
    },
    {
      title: 'Hội đồng Vàng Thế giới (WGC) công bố báo cáo nhu cầu tiêu thụ vàng quý 3',
      summary: 'Nhu cầu vàng tích sản tại khu vực Đông Nam Á và Việt Nam tiếp tục duy trì mức cao kỷ lục trong bối cảnh các ngân hàng trung ương thế giới tăng cường dự trữ ngoại hối.',
      source: 'World Gold Council',
      url: 'https://gold.org',
      category: 'GOLD',
      publishedAt: new Date('2026-09-02T16:20:00Z'),
    },
    // Tin tức thị trường Cà phê
    {
      title: 'Giá cà phê Tây Nguyên duy trì vùng cao lịch sử khi nguồn cung vụ mới thắt chặt',
      summary: 'Các đại lý thu mua tại Đắk Lắk, Đắk Nông và Gia Lai ghi nhận mức giá nhân xô Robusta ổn định quanh 124.000–125.000 đồng/kg nhờ lực đẩy từ sàn London và tồn kho đạt chuẩn ở mức thấp.',
      source: 'Hiệp hội Cà phê - Ca cao Việt Nam (Vicofa)',
      url: 'https://vicofa.org.vn/tin-tuc/gia-ca-phe-tay-nguyen-vu-moi',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-21T07:30:00Z'),
    },
    {
      title: 'Robusta London giữ vững mốc trên 4.800 USD/tấn trước lo ngại thời tiết Brazil',
      summary: 'Tình trạng khô hạn kéo dài tại các bang trồng cà phê trọng điểm của Brazil khiến giới đầu cơ trên sàn ICE Europe tăng vị thế mua ròng kỳ hạn Robusta và Arabica.',
      source: 'CafeF Hàng hóa',
      url: 'https://cafef.vn/hang-hoa/robusta-london-giu-vung-moc-cao',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-19T09:15:00Z'),
    },
    {
      title: 'Kim ngạch xuất khẩu cà phê Việt Nam hướng tới kỷ lục mới nhờ giá xuất khẩu tăng mạnh',
      summary: 'Dù sản lượng xuất khẩu giảm nhẹ theo chu kỳ mùa vụ, giá xuất khẩu bình quân tăng hơn 45% giúp ngành cà phê Việt Nam thiết lập cột mốc doanh thu ấn tượng.',
      source: 'VnEconomy Nông sản',
      url: 'https://vneconomy.vn/xuat-khau-ca-phe-viet-nam-ky-luc',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-16T11:00:00Z'),
    },
    {
      title: 'Doanh nghiệp cà phê Tây Nguyên đẩy mạnh truy xuất nguồn gốc đáp ứng quy định EUDR châu Âu',
      summary: 'Các vùng trồng trọng điểm tại Đắk Lắk và Lâm Đồng hoàn thiện bản đồ số vùng nguyên liệu nhằm đảm bảo cà phê xuất khẩu sang EU không liên quan phá rừng.',
      source: 'Báo Nông Nghiệp Việt Nam',
      url: 'https://nongnghiep.vn/ca-phe-tay-nguyen-eudr',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-13T08:45:00Z'),
    },
    {
      title: 'Sàn Arabica New York biến động mạnh theo tỷ giá USD và tồn kho ICE',
      summary: 'Đồng Real Brazil suy yếu so với USD tạo áp lực bán kỹ thuật ngắn hạn trên sàn New York, trong khi nhu cầu rang xay mùa thu tại châu Âu hỗ trợ lực cầu.',
      source: 'Giacaphe.com',
      url: 'https://giacaphe.com/arabica-new-york-bien-dong-ton-kho',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-10T14:20:00Z'),
    },
    {
      title: 'Dự báo sản lượng cà phê niên vụ mới tại Tây Nguyên phục hồi nhờ mưa đầu mùa thuận lợi',
      summary: 'Các chuyên gia nông nghiệp nhận định lượng mưa phân bổ đều hơn giúp cây cà phê nuôi quả tốt, hứa hẹn chất lượng nhân đồng đều cho vụ thu hoạch cuối năm.',
      source: 'Tin Tây Nguyên',
      url: 'https://tintaynguyen.com/du-bao-san-luong-ca-phe-nien-vu-moi',
      category: 'COFFEE',
      publishedAt: new Date('2026-09-05T10:00:00Z'),
    },
  ];

  await prisma.news.createMany({ data: newsList });
  console.log(`-> Đã seed ${newsList.length} tin tức & chính sách thị trường.`);

  // 3. Seed Dữ liệu Giá vàng 30 ngày qua (SJC, DOJI, PNJ, BTMC) sát mặt bằng thị trường thực tế
  const symbols = [
    { symbol: 'SJC_1L', name: 'Vàng miếng SJC 1L - 10L', source: 'SJC', baseBuy: 129.8, baseSell: 133.8 },
    { symbol: 'SJC_NHAN', name: 'Vàng nhẫn SJC 99,99% (1 chỉ, 2 chỉ)', source: 'SJC', baseBuy: 129.6, baseSell: 133.6 },
    { symbol: 'DOJI_HN', name: 'DOJI Hà Nội (Vàng miếng)', source: 'DOJI', baseBuy: 129.8, baseSell: 133.8 },
    { symbol: 'DOJI_HCM', name: 'DOJI TP.HCM (Vàng miếng)', source: 'DOJI', baseBuy: 129.8, baseSell: 133.8 },
    { symbol: 'DOJI_NHAN', name: 'Nhẫn Tròn 9999 Hưng Thịnh Vượng', source: 'DOJI', baseBuy: 129.8, baseSell: 133.8 },
    { symbol: 'PNJ_24K', name: 'Vàng PNJ 24K', source: 'PNJ', baseBuy: 126.4, baseSell: 131.0 },
    { symbol: 'PNJ_TRANGSUC', name: 'Vàng nữ trang 999.9 PNJ', source: 'PNJ', baseBuy: 125.4, baseSell: 130.4 },
    { symbol: 'BTMC_SJC', name: 'Vàng miếng SJC tại BTMC', source: 'BTMC', baseBuy: 129.8, baseSell: 133.8 },
    { symbol: 'BTMC_NHAN', name: 'Nhẫn tròn trơn Vàng Rồng Thăng Long (BTMC)', source: 'BTMC', baseBuy: 129.8, baseSell: 133.8 },
  ];

  const now = new Date();
  const pricesToCreate = [];

  // Tạo dữ liệu cho 30 ngày trước đến ngày hôm nay
  for (let daysAgo = 30; daysAgo >= 0; daysAgo--) {
    const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    // Độ lệch theo ngày (-1.5 đến +2.7) tiệm cận mặt bằng thực tế (~132.5 - 136.5 triệu/lượng)
    const trendFactor = Math.sin((30 - daysAgo) / 4) * 1.4 + ((30 - daysAgo) * 0.09);

    for (const item of symbols) {
      // Một chút nhiễu nhẹ giữa các nguồn
      const noise = (Math.random() - 0.5) * 0.2;
      const buy = Math.round((item.baseBuy + trendFactor + noise) * 10) / 10;
      const spread = Math.round((item.baseSell - item.baseBuy) * 10) / 10;
      const sell = Math.round((buy + spread) * 10) / 10;

      pricesToCreate.push({
        symbol: item.symbol,
        name: item.name,
        source: item.source,
        buyPrice: buy,
        sellPrice: sell,
        createdAt: date,
      });
    }
  }

  // Thêm 1 phiên giá cập nhật cách đây vài tiếng để tạo delta cho ngày mới nhất
  const earlierToday = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  for (const item of symbols) {
    const buy = Math.round((item.baseBuy + 2.4) * 10) / 10;
    const spread = Math.round((item.baseSell - item.baseBuy) * 10) / 10;
    const sell = Math.round((buy + spread) * 10) / 10;
    pricesToCreate.push({
      symbol: item.symbol,
      name: item.name,
      source: item.source,
      buyPrice: buy,
      sellPrice: sell,
      createdAt: earlierToday,
    });
  }

  // Thêm phiên giá hiện tại (cách 10 phút)
  const latestNow = new Date(now.getTime() - 10 * 60 * 1000);
  for (const item of symbols) {
    const buy = item.baseBuy + 0.8;
    const spread = item.symbol.includes('NHAN') ? 1.4 : 2.0;
    const sell = buy + spread;
    pricesToCreate.push({
      symbol: item.symbol,
      name: item.name,
      source: item.source,
      buyPrice: buy,
      sellPrice: sell,
      createdAt: latestNow,
    });
  }

  await prisma.goldPrice.createMany({ data: pricesToCreate });
  console.log(`-> Đã seed ${pricesToCreate.length} bản ghi lịch sử giá vàng 30 ngày.`);

  // 3.5. Seed Dữ liệu Giá cà phê 30 ngày qua (Nội địa Tây Nguyên & Sàn Quốc tế London/New York)
  const coffeeSymbols = [
    {
      symbol: 'COFFEE_VN_AVG',
      name: 'Cà phê Tây Nguyên (Trung bình)',
      region: 'Tây Nguyên',
      coffeeType: 'DOMESTIC_AVG',
      unit: 'VND_PER_KG',
      currency: 'VND',
      source: 'COFFEE_GIACAPHE',
      basePrice: 123500,
      amplitude: 2800,
      stepTrend: 95,
      roundTo: 100,
    },
    {
      symbol: 'COFFEE_DAK_LAK',
      name: 'Cà phê Đắk Lắk (Robusta nhân xô)',
      region: 'Đắk Lắk',
      coffeeType: 'ROBUSTA',
      unit: 'VND_PER_KG',
      currency: 'VND',
      source: 'COFFEE_GIACAPHE',
      basePrice: 124000,
      amplitude: 2900,
      stepTrend: 95,
      roundTo: 100,
    },
    {
      symbol: 'COFFEE_DAK_NONG',
      name: 'Cà phê Đắk Nông (Robusta nhân xô)',
      region: 'Đắk Nông',
      coffeeType: 'ROBUSTA',
      unit: 'VND_PER_KG',
      currency: 'VND',
      source: 'COFFEE_GIACAPHE',
      basePrice: 124100,
      amplitude: 2900,
      stepTrend: 95,
      roundTo: 100,
    },
    {
      symbol: 'COFFEE_GIA_LAI',
      name: 'Cà phê Gia Lai (Robusta nhân xô)',
      region: 'Gia Lai',
      coffeeType: 'ROBUSTA',
      unit: 'VND_PER_KG',
      currency: 'VND',
      source: 'COFFEE_GIACAPHE',
      basePrice: 123400,
      amplitude: 2700,
      stepTrend: 90,
      roundTo: 100,
    },
    {
      symbol: 'COFFEE_LAM_DONG',
      name: 'Cà phê Lâm Đồng (Di Linh, Bảo Lộc)',
      region: 'Lâm Đồng',
      coffeeType: 'ROBUSTA',
      unit: 'VND_PER_KG',
      currency: 'VND',
      source: 'COFFEE_GIACAPHE',
      basePrice: 122500,
      amplitude: 2600,
      stepTrend: 90,
      roundTo: 100,
    },
    {
      symbol: 'COFFEE_ROBUSTA_LONDON',
      name: 'Robusta London (ICE Europe)',
      region: 'London ICE',
      coffeeType: 'ROBUSTA',
      unit: 'USD_PER_TON',
      currency: 'USD',
      source: 'COFFEE_WORLD',
      basePrice: 4780,
      amplitude: 160,
      stepTrend: 4.5,
      roundTo: 1,
    },
    {
      symbol: 'COFFEE_ARABICA_NY',
      name: 'Arabica New York (ICE US)',
      region: 'New York ICE',
      coffeeType: 'ARABICA',
      unit: 'USC_PER_LB',
      currency: 'USC',
      source: 'COFFEE_WORLD',
      basePrice: 288,
      amplitude: 11,
      stepTrend: 0.35,
      roundTo: 0.05,
    },
  ];

  const coffeePricesToCreate = [];
  for (let daysAgo = 30; daysAgo >= 0; daysAgo--) {
    const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const wave = Math.sin((30 - daysAgo) / 4.2);

    for (const item of coffeeSymbols) {
      const noise = (Math.random() - 0.5) * item.amplitude * 0.14;
      const raw = item.basePrice + wave * item.amplitude + (30 - daysAgo) * item.stepTrend + noise;
      const price = Math.round(raw / item.roundTo) * item.roundTo;
      coffeePricesToCreate.push({
        symbol: item.symbol,
        name: item.name,
        region: item.region,
        coffeeType: item.coffeeType,
        price: Number(price.toFixed(2)),
        unit: item.unit,
        currency: item.currency,
        source: item.source,
        createdAt: date,
      });
    }
  }

  // Thêm 2 phiên gần nhất hôm nay để có delta rõ ràng
  for (const item of coffeeSymbols) {
    const prevPrice = Math.round((item.basePrice + item.stepTrend * 28) / item.roundTo) * item.roundTo;
    const currDelta = item.unit === 'VND_PER_KG' ? 800 : item.unit === 'USD_PER_TON' ? 42 : 3.2;
    const currPrice = Math.round((prevPrice + currDelta) / item.roundTo) * item.roundTo;

    coffeePricesToCreate.push(
      {
        symbol: item.symbol,
        name: item.name,
        region: item.region,
        coffeeType: item.coffeeType,
        price: Number(prevPrice.toFixed(2)),
        unit: item.unit,
        currency: item.currency,
        source: item.source,
        createdAt: earlierToday,
      },
      {
        symbol: item.symbol,
        name: item.name,
        region: item.region,
        coffeeType: item.coffeeType,
        price: Number(currPrice.toFixed(2)),
        unit: item.unit,
        currency: item.currency,
        source: item.source,
        createdAt: latestNow,
      }
    );
  }

  await prisma.coffeePrice.createMany({ data: coffeePricesToCreate });
  console.log(`-> Đã seed ${coffeePricesToCreate.length} bản ghi lịch sử giá cà phê 30 ngày.`);

  // 4. Seed Audit log crawl mẫu
  await prisma.crawlLog.createMany({
    data: [
      {
        source: 'ALL',
        status: 'SUCCESS',
        itemsCount: symbols.length,
        createdAt: latestNow,
      },
      {
        source: 'SJC',
        status: 'SUCCESS',
        itemsCount: 2,
        createdAt: new Date(now.getTime() - 35 * 60 * 1000),
      },
      {
        source: 'DOJI',
        status: 'SUCCESS',
        itemsCount: 3,
        createdAt: new Date(now.getTime() - 65 * 60 * 1000),
      },
      {
        source: 'NEWS_SBV',
        status: 'SUCCESS',
        itemsCount: 4,
        createdAt: new Date(now.getTime() - 120 * 60 * 1000),
      },
      {
        source: 'COFFEE_GIACAPHE',
        status: 'SUCCESS',
        itemsCount: 5,
        createdAt: new Date(now.getTime() - 20 * 60 * 1000),
      },
      {
        source: 'COFFEE_WORLD',
        status: 'SUCCESS',
        itemsCount: 2,
        createdAt: new Date(now.getTime() - 20 * 60 * 1000),
      },
    ],
  });
  console.log('-> Đã seed 6 nhật ký CrawlLog mẫu.');

  // 5. Seed Tài khoản Quản trị viên (ADMIN) và Người dùng tiêu biểu (chỉ dùng cho môi trường dev)
  const defaultSeedPasswordHash =
    process.env.SEED_DEFAULT_PASSWORD_HASH?.trim() ||
    '$2b$10$rJHSy0MOKD3RDWWPCjlxdeMfnWTPA3Gj29zYerUj39e4hvQKLYDCK';
  await prisma.user.create({
    data: {
      email: 'admin@goldpulse.vn',
      passwordHash: defaultSeedPasswordHash,
      name: 'GoldPulse System Admin',
      role: 'ADMIN',
    },
  });

  const normalUser = await prisma.user.create({
    data: {
      email: 'investor@goldpulse.vn',
      passwordHash: defaultSeedPasswordHash,
      name: 'Nguyễn Hoàng Long',
      role: 'USER',
    },
  });

  console.log('-> Đã seed tài khoản Admin (admin@goldpulse.vn) và User (investor@goldpulse.vn).');

  // 6. Seed Quy tắc Cảnh báo giá và Nhật ký gửi email mẫu
  const alert1 = await prisma.priceAlert.create({
    data: {
      userId: normalUser.id,
      symbol: 'SJC_1L',
      targetPrice: 89.0,
      condition: 'ABOVE',
      isActive: true,
      lastTriggeredAt: new Date(now.getTime() - 30 * 60 * 1000),
    },
  });

  await prisma.priceAlert.create({
    data: {
      userId: normalUser.id,
      symbol: 'DOJI_HN',
      targetPrice: 86.5,
      condition: 'BELOW',
      isActive: true,
    },
  });

  await prisma.alertLog.create({
    data: {
      alertId: alert1.id,
      sentPrice: 89.2,
      sentToEmail: normalUser.email,
      status: 'SUCCESS',
      message: 'Cảnh báo giá kích hoạt: ABOVE 89.0 tr/lượng (giá thực tế: 89.2)',
      createdAt: new Date(now.getTime() - 30 * 60 * 1000),
    },
  });

  console.log('-> Đã seed quy tắc PriceAlert và nhật ký AlertLog.');

  // 7. Seed Danh mục tài sản mẫu (Vàng & Cà phê) cho tài khoản investor@goldpulse.vn
  await prisma.portfolioHolding.createMany({
    data: [
      {
        userId: normalUser.id,
        symbol: 'SJC_1L',
        assetType: 'GOLD',
        quantity: 2,
        quantityUnit: 'TAEL',
        avgBuyPrice: 85.2,
        priceUnit: 'MILLION_VND_PER_TAEL',
        boughtAt: new Date(now.getTime() - 25 * 24 * 60 * 60 * 1000),
        note: 'Lô tích sản SJC miếng đợt đầu tháng',
      },
      {
        userId: normalUser.id,
        symbol: 'SJC_NHAN',
        assetType: 'GOLD',
        quantity: 0.5,
        quantityUnit: 'TAEL',
        avgBuyPrice: 84.6,
        priceUnit: 'MILLION_VND_PER_TAEL',
        boughtAt: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
        note: '5 chỉ vàng nhẫn trơn 99,99%',
      },
      {
        userId: normalUser.id,
        symbol: 'COFFEE_DAK_LAK',
        assetType: 'COFFEE',
        quantity: 500,
        quantityUnit: 'KG',
        avgBuyPrice: 118000,
        priceUnit: 'VND_PER_KG',
        boughtAt: new Date(now.getTime() - 18 * 24 * 60 * 60 * 1000),
        note: '5 tạ cà phê nhân xô Robusta Đắk Lắk',
      },
    ],
  });
  console.log('-> Đã seed 3 lô tài sản PortfolioHolding mẫu (Vàng & Cà phê).');
  console.log('--- Hoàn tất quá trình Seed Dữ liệu thành công 100%! ---');
}

main()
  .catch((e) => {
    console.error('Lỗi khi seed dữ liệu:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

