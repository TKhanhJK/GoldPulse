import type { Locale } from './preferences';

export interface Translations {
  common: {
    skipToContent: string;
    brandTagline: string;
    footerTagline: string;
    footerDisclaimer: string;
    millionShort: string;
    millionPerTael: string;
    millionVndPerTael: string;
    close: string;
    save: string;
    cancel: string;
    loading: string;
    retry: string;
    prev: string;
    next: string;
    page: string;
    total: string;
    all: string;
    buy: string;
    sell: string;
    unit: string;
    backHome: string;
    switchToDark: string;
    switchToLight: string;
    switchLanguage: string;
    themeDarkLabel: string;
    themeLightLabel: string;
    languageLabel: string;
    bootStageInit: string;
    bootStageData: string;
    bootStageRoutes: string;
    bootStageReady: string;
    bootAriaLabel: string;
  };
  nav: {
    overview: string;
    coffee: string;
    portfolio: string;
    analytics: string;
    deepAnalytics: string;
    aiPrediction: string;
    priceTable: string;
    alerts: string;
    manageAlerts: string;
    policy: string;
    news: string;
    priceAlertBtn: string;
    admin: string;
    adminPortal: string;
    login: string;
    register: string;
    logout: string;
    accountSettings: string;
    accountProfileTitle: string;
    mobileNavAria: string;
    mobileQuickNavAria: string;
  };
  hero: {
    liveBadge: string;
    title: string;
    subtitle: string;
    latestSession: string;
    refresh: string;
    refreshing: string;
    refreshTooltip: string;
    pause: string;
    resume: string;
    pauseTooltip: string;
    resumeTooltip: string;
    connectionSse: string;
    connectionPolling: string;
    connectionReconnecting: string;
    connectionPaused: string;
  };
  statCards: {
    sjcBuy: string;
    sjcSell: string;
    spread: string;
    spreadDesc: string;
    marketStatus: string;
    vsPrevious: string;
    standardDataNote: string;
    trendStable: string;
    trendStrongUp: string;
    trendMildUp: string;
    trendStrongDown: string;
    trendMildDown: string;
  };
  worldGold: {
    title: string;
    live: string;
    simulating: string;
    reference: string;
    formulaNote: string;
    hideSimulator: string;
    simulateRate: string;
    worldSpot: string;
    usdVndRate: string;
    convertedWorld: string;
    premiumTitle: string;
    xauInputLabel: string;
    fxInputLabel: string;
    resetDefault: string;
  };
  priceTable: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchAria: string;
    sortAria: string;
    sortDefault: string;
    sortSellAsc: string;
    sortSellDesc: string;
    sortSpreadAsc: string;
    sortDeltaDesc: string;
    allSources: string;
    exportCsv: string;
    exportCsvTitle: string;
    emptyFilter: string;
    setAlert: string;
    setAlertTitlePrefix: string;
    headers: {
      goldType: string;
      brand: string;
      buyPrice: string;
      buyChange: string;
      sellPrice: string;
      sellChange: string;
      spread: string;
      updated: string;
      alert: string;
    };
    csvHeaders: readonly string[];
  };
  priceChart: {
    title: string;
    subtitle: string;
    symbolAria: string;
    days7: string;
    days30: string;
    loading: string;
    errorLoad: string;
    errorConnect: string;
    emptyData: string;
    sellLine: string;
    buyLine: string;
  };
  aiForecast: {
    title: string;
    badge: string;
    subtitle: string;
    symbolAria: string;
    daySuffix: string;
    actionSignal: string;
    recAccumulate: string;
    recTakeProfit: string;
    recNeutral: string;
    loadingCalc: string;
    rsiLabel: string;
    oversold: string;
    balanced: string;
    overbought: string;
    rsiLowDesc: string;
    rsiHighDesc: string;
    rsiNormalDesc: string;
    smaTitle: string;
    volatilityLabel: string;
    smaShort: string;
    smaMedium: string;
    goldenCrossDesc: string;
    accumulationDesc: string;
    loadingChart: string;
    errorLoad: string;
    errorConnect: string;
    retryCalc: string;
    tooltipForecast: string;
    tooltipActual: string;
    tooltipActualPrice: string;
    tooltipExpected: string;
    tooltipBand95: string;
    legendConfidence: string;
    legendActual: string;
    legendForecast: string;
    disclaimer: string;
    fullPredictionLink: string;
  };
  newsHub: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchAria: string;
    filterAria: string;
    allSources: string;
    totalPrefix: string;
    articlesSuffix: string;
    empty: string;
    readOriginal: string;
    categoryPolicy: string;
    categoryMarket: string;
    prevPage: string;
    nextPage: string;
    sentimentTitle: string;
    sentimentAll: string;
    sentimentBullish: string;
    sentimentBearish: string;
    sentimentNeutral: string;
    impactPrefix: string;
  };
  notifications: {
    ariaLabel: string;
    title: string;
    headerTitle: string;
    unreadSuffix: string;
    markAllRead: string;
    empty: string;
    openCenter: string;
    browserPushEnable: string;
    browserPushEnabled: string;
    browserPushDenied: string;
    browserPushUnsupported: string;
    browserPushTestTitle: string;
    browserPushTestBody: string;
  };
  authModal: {
    loginTitle: string;
    registerTitle: string;
    loginTab: string;
    registerTab: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    emailLabel: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    processing: string;
    loginSubmit: string;
    registerSubmit: string;
    footerNote: string;
    fallbackError: string;
    googleLoginBtn: string;
    googleRegisterBtn: string;
    googleRedirecting: string;
    orContinueWithEmail: string;
    googleOidcBadge: string;
    forgotPasswordLink: string;
    forgotTitle: string;
    forgotDesc: string;
    forgotSubmit: string;
    forgotSuccessDefault: string;
    backToLogin: string;
    googleErrors: {
      google_not_configured: string;
      oauth_cancelled: string;
      oauth_state_invalid: string;
      oauth_provider_error: string;
      oauth_exchange_failed: string;
      oauth_token_invalid: string;
      oauth_email_unverified: string;
      oauth_account_conflict: string;
      google_already_linked: string;
      oauth_link_requires_login: string;
      oauth_server_error: string;
    };
  };
  accountModal: {
    title: string;
    closeAria: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    changePasswordTitle: string;
    setPasswordTitle: string;
    setPasswordHint: string;
    currentPasswordPlaceholder: string;
    newPasswordPlaceholder: string;
    confirmPasswordPlaceholder: string;
    saveChanges: string;
    errMissingPassword: string;
    errMissingNewPassword: string;
    errShortPassword: string;
    errMismatchPassword: string;
    errUpdateFailed: string;
    successProfileAndPassword: string;
    successPasswordSet: string;
    successProfileOnly: string;
    googleSectionTitle: string;
    googleConnectedBadge: string;
    googleConnectedDesc: string;
    googleNotConnectedDesc: string;
    googleConnectBtn: string;
    googleConnecting: string;
    googleLinkedSuccess: string;
    googleUnlinkBtn: string;
    googleUnlinking: string;
    googleUnlinkSuccess: string;
    googleUnlinkNeedPass: string;
    notifySectionTitle: string;
    telegramChatIdLabel: string;
    telegramChatIdPlaceholder: string;
    telegramChatIdHint: string;
    telegramEnableLabel: string;
    telegramTestBtn: string;
    telegramTesting: string;
    telegramTestFailed: string;
    telegramOpenBotBtn: string;
    telegramBotLiveBadge: string;
    telegramBotSimBadge: string;
    telegramQuickConnectBtn: string;
    telegramOpeningBot: string;
    telegramSyncBtn: string;
    telegramSyncing: string;
    telegramQuickConnectHint: string;
    dailyDigestLabel: string;
    dailyDigestDesc: string;
  };
  resetPassword: {
    pageTitle: string;
    pageSubtitle: string;
    verifyingToken: string;
    accountPrefix: string;
    newPasswordLabel: string;
    confirmPasswordLabel: string;
    submitBtn: string;
    submitting: string;
    errShortPassword: string;
    errMismatch: string;
    errFailed: string;
    successTitle: string;
    successDesc: string;
    invalidTitle: string;
    backToDashboard: string;
  };
  priceAlertModal: {
    title: string;
    subtitle: string;
    loginRequiredTitle: string;
    loginRequiredDesc: string;
    loginRequiredBtn: string;
    createTitle: string;
    productLabel: string;
    conditionLabel: string;
    condAbove: string;
    condBelow: string;
    priceLabel: string;
    pricePlaceholder: string;
    currentPricePrefix: string;
    activateBtn: string;
    yourAlertsTitle: string;
    sentTo: string;
    loadingAlerts: string;
    emptyAlerts: string;
    currentSellLabel: string;
    currentBuyLabel: string;
    lastSentLabel: string;
    active: string;
    paused: string;
    deleteTitle: string;
    openFullManager: string;
    errInvalidPrice: string;
    errCreate: string;
    errLoad: string;
    errLoadConn: string;
    errDelete: string;
    errDeleteConn: string;
    errToggle: string;
    errToggleConn: string;
    successCreated: string;
  };
  chatbox: {
    ariaSection: string;
    title: string;
    liveDataBadge: string;
    subtitle: string;
    subtitleAll: string;
    subtitleGold: string;
    subtitleCoffee: string;
    scopeLabel: string;
    scopeAria: string;
    scopeAll: string;
    scopeGold: string;
    scopeCoffee: string;
    openAlertTitle: string;
    clearHistoryTitle: string;
    closeTitle: string;
    aiModeLabel: string;
    aiModeAria: string;
    deepMode: string;
    deepModeTitle: string;
    balancedMode: string;
    balancedModeTitle: string;
    greetingTitle: string;
    greetingBody: string;
    greetingBodyAll: string;
    greetingBodyGold: string;
    greetingBodyCoffee: string;
    quickPromptsTitle: string;
    quickPrompts: readonly string[];
    quickPromptsAll: readonly string[];
    quickPromptsGold: readonly string[];
    quickPromptsCoffee: readonly string[];
    analyzing: string;
    placeholder: string;
    placeholderAll: string;
    placeholderGold: string;
    placeholderCoffee: string;
    inputAria: string;
    sendAria: string;
    sendTitle: string;
    disclaimer: string;
    updatedPrefix: string;
    collapseBtn: string;
    openBtn: string;
    openAria: string;
    closeAria: string;
    errMaxLengthPrefix: string;
    errMaxLengthSuffix: string;
    errNoReply: string;
    errConnection: string;
    syncedBadge: string;
    toolsUsedLabel: string;
    alertDraftTitle: string;
    alertConfirmBtn: string;
    alertConfirmingBtn: string;
    alertConfirmedBadge: string;
    alertViewAllLink: string;
    alertLoginHint: string;
    scanImageTitle: string;
    scanningImageStatus: string;
  };
  analytics: {
    badge: string;
    title: string;
    subtitle: string;
    openPredictionBtn: string;
    sec1Title: string;
    sec1Subtitle: string;
    sec1SymbolAria: string;
    ranges: {
      '7d': string;
      '30d': string;
      '90d': string;
      '6m': string;
      '1y': string;
    };
    partialNoticeTitle: string;
    partialNoticePart1: string;
    partialNoticeDays: string;
    partialNoticePart2: string;
    partialNoticeSessions: string;
    partialNoticePart3: string;
    partialNoticePart4: string;
    kpiLatestBuy: string;
    kpiLatestSell: string;
    kpiHighest: string;
    kpiLowest: string;
    kpiAverage: string;
    kpiChangePct: string;
    loadingHistory: string;
    noHistoryPrefix: string;
    noHistorySuffix: string;
    sec2Title: string;
    sec2Subtitle: string;
    missingBrandsPrefix: string;
    missingBrandsSuffix: string;
    compareHeaders: {
      brand: string;
      product: string;
      buyPrice: string;
      sellPrice: string;
      spread: string;
      sellChange: string;
    };
    noCompareData: string;
    loadingCompare: string;
    formulaTitle: string;
    formulaBody: string;
    formulaNote: string;
    sec4Title: string;
    perfDaily: string;
    perfWeekly: string;
    perfMonthly: string;
    insufficientData: string;
    spreadStatsTitle: string;
    currentSpread: string;
    avgSpread30d: string;
    narrowestSpread: string;
    widestSpread: string;
    anomaliesTitle: string;
    noAnomalies: string;
  };
  prediction: {
    badge: string;
    title: string;
    subtitle: string;
    symbolAria: string;
    daySuffix: string;
    trendUp: string;
    trendDown: string;
    trendSideways: string;
    cardTrendPrefix: string;
    cardEndPrice: string;
    currentLabel: string;
    cardExpectedChange: string;
    cardUncertainty: string;
    signalLabel: string;
    chartTitlePrefix: string;
    chartTitleDays: string;
    chartSubtitle: string;
    unitLabel: string;
    loadingChart: string;
    tooltipForecast: string;
    tooltipDemo: string;
    tooltipActual: string;
    tooltipActualPrice: string;
    tooltipForecastPrice: string;
    tooltipRange95: string;
    legendConfidence: string;
    legendDemo: string;
    legendActual: string;
    legendForecastPrefix: string;
    legendForecastSuffix: string;
    validationTitle: string;
    verifiedPrefix: string;
    verifiedSuffix: string;
    unverifiedLabel: string;
    maeLabel: string;
    rmseLabel: string;
    mapeLabel: string;
    unavailable: string;
    whyTitle: string;
    driversTitle: string;
    risksTitle: string;
    analyticsLink: string;
    errLoad: string;
    errConnect: string;
    featureTitle: string;
    featureSubtitle: string;
    auditTitle: string;
    auditSubtitle: string;
    auditAccuracy: string;
    auditAvgApe: string;
    auditEmpty: string;
    auditPending: string;
    auditHit: string;
    auditMiss: string;
  };
  alertsPage: {
    badge: string;
    title: string;
    subtitle: string;
    loginTitle: string;
    loginDesc: string;
    createTitle: string;
    brandLabel: string;
    allBrands: string;
    productLabel: string;
    conditionLabel: string;
    condAbove: string;
    condBelow: string;
    condPctUp: string;
    condPctDown: string;
    condShortAbove: string;
    condShortBelow: string;
    condShortPctUp: string;
    condShortPctDown: string;
    percentThresholdLabel: string;
    targetPriceLabel: string;
    currentMarketPrice: string;
    createBtn: string;
    listTitle: string;
    recipientEmail: string;
    loadingAlerts: string;
    emptyAlerts: string;
    baselineLabel: string;
    lastTriggered: string;
    active: string;
    paused: string;
    editTitle: string;
    deleteTitle: string;
    inAppTitle: string;
    unreadSuffix: string;
    markAllRead: string;
    emptyInApp: string;
    historyTitle: string;
    emptyHistory: string;
    defaultTriggeredMsg: string;
    errLoad: string;
    errCreate: string;
    errUpdate: string;
    successCreate: string;
    successUpdate: string;
    channelLabel: string;
    channelEmail: string;
    channelTelegram: string;
    channelBoth: string;
    channelNeedTelegram: string;
    instantChannelsTitle: string;
    telegramConnectedStatus: string;
    telegramNotConnectedStatus: string;
    digestActiveStatus: string;
    digestOffStatus: string;
    browserPushTestBtn: string;
  };
  admin: {
    verifying: string;
    gateTitle: string;
    gateDesc: string;
    gateLoginBtn: string;
    gateBackHome: string;
    subtitle: string;
    viewUserDashboard: string;
    refreshData: string;
    kpiUsers: string;
    kpiUsersSub: string;
    kpiAlerts: string;
    kpiAlertsTotal: string;
    kpiAlertsSub: string;
    kpiCrawls: string;
    kpiCrawlsSuccess: string;
    kpiCrawlsRuns: string;
    kpiEmails: string;
    kpiEmailsSub: string;
    crawlerCenterTitle: string;
    crawlerCenterSub: string;
    crawlPricesBadge: string;
    crawlPricesTitle: string;
    crawlPricesDesc: string;
    crawlNewsBadge: string;
    crawlNewsTitle: string;
    crawlNewsDesc: string;
    checkAlertsBadge: string;
    checkAlertsTitle: string;
    checkAlertsDesc: string;
    tabCrawls: string;
    tabAlerts: string;
    tabAlertLogs: string;
    tabUsers: string;
    searchPlaceholder: string;
    totalRecords: string;
    crawlsHeaders: {
      status: string;
      source: string;
      items: string;
      errorDetail: string;
      time: string;
    };
    emptyCrawls: string;
    itemsUnit: string;
    viewErrorTitle: string;
    alertsHeaders: {
      user: string;
      product: string;
      condition: string;
      threshold: string;
      status: string;
      lastSent: string;
      actions: string;
    };
    emptyAlerts: string;
    aboveShort: string;
    belowShort: string;
    active: string;
    paused: string;
    notTriggered: string;
    turnOff: string;
    turnOn: string;
    deleteAlertTitle: string;
    alertLogsHeaders: {
      status: string;
      recipient: string;
      product: string;
      triggerPrice: string;
      note: string;
      time: string;
    };
    emptyAlertLogs: string;
    usersHeaders: {
      name: string;
      email: string;
      role: string;
      alertsCount: string;
      joined: string;
      permission: string;
    };
    emptyUsers: string;
    cannotDemoteSelf: string;
    switchRoleTitle: string;
    demoteUser: string;
    promoteAdmin: string;
    errorModalPrefix: string;
    msgCrawlSuccessPrefix: string;
    msgCrawlPricesUnit: string;
    msgCrawlCoffeeUnit: string;
    msgCrawlNewsUnit: string;
    crawlCoffeeBadge: string;
    crawlCoffeeTitle: string;
    crawlCoffeeDesc: string;
    msgCrawlFailed: string;
    msgCrawlConnErr: string;
    msgAlertCheckFailed: string;
    msgAlertCheckConnErr: string;
    msgRoleChangedPrefix: string;
    msgRoleChangedTo: string;
    msgRoleFailed: string;
    msgRoleConnErr: string;
    msgAlertToggledOn: string;
    msgAlertToggledOff: string;
    msgAlertToggleFailed: string;
    msgAlertToggleConnErr: string;
    msgAlertDeleted: string;
    msgAlertDeleteFailed: string;
    msgAlertDeleteConnErr: string;
  };
  errorPage: {
    title: string;
    desc: string;
    retry: string;
    home: string;
  };
  notFound: {
    code: string;
    title: string;
    desc: string;
    backHome: string;
  };
  coffee: {
    pageBadge: string;
    pageTitle: string;
    pageSubtitle: string;
    latestSession: string;
    refresh: string;
    refreshing: string;
    setAlertBtn: string;
    aiPredictionCta: string;
    analyticsCta: string;
    kpiVnAvg: string;
    kpiRobusta: string;
    kpiArabica: string;
    kpiDiff: string;
    kpiDiffSub: string;
    vsPrevious: string;
    worldTitle: string;
    worldLive: string;
    worldReference: string;
    worldSimulating: string;
    worldFormulaNote: string;
    simulateBtn: string;
    hideSimulatorBtn: string;
    resetDefault: string;
    robustaConverted: string;
    arabicaConverted: string;
    domesticVsLondon: string;
    usdVndRate: string;
    robustaInputLabel: string;
    arabicaInputLabel: string;
    fxInputLabel: string;
    chartTitle: string;
    chartSubtitle: string;
    chartError: string;
    chartEmpty: string;
    tableTitle: string;
    tableSubtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    filterDomestic: string;
    filterInternational: string;
    sortDefault: string;
    sortPriceDesc: string;
    sortPriceAsc: string;
    sortDeltaDesc: string;
    exportCsv: string;
    colProduct: string;
    colRegion: string;
    colType: string;
    colPrice: string;
    colChange: string;
    colUpdated: string;
    colAction: string;
    emptyFilter: string;
    newsTitle: string;
    newsSubtitle: string;
    marketSwitchGold: string;
    marketSwitchCoffee: string;
  };
  portfolio: {
    badge: string;
    title: string;
    subtitle: string;
    tabHoldings: string;
    tabConverter: string;
    quickConverterBtn: string;
    guestBannerTitle: string;
    guestBannerDesc: string;
    syncGuestBtn: string;
    syncingBtn: string;
    kpiTotalValue: string;
    kpiTotalCost: string;
    kpiTotalPnl: string;
    kpiAllocation: string;
    goldValuationNote: string;
    addFormTitle: string;
    assetTypeLabel: string;
    symbolLabel: string;
    quantityLabel: string;
    unitLabel: string;
    avgBuyPriceLabel: string;
    boughtDateLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    addBtn: string;
    scanBtn: string;
    scanningBtn: string;
    scanDemoGold: string;
    scanDemoCoffee: string;
    scanSuccessPrefix: string;
    listTitle: string;
    filterAll: string;
    emptyTitle: string;
    emptyDesc: string;
    colAsset: string;
    colQuantity: string;
    colAvgBuy: string;
    colCurrentVal: string;
    colPnl: string;
    colAllocation: string;
    colActions: string;
    converterTitle: string;
    converterSubtitle: string;
    converterGoldTab: string;
    converterCoffeeTab: string;
    amountInputLabel: string;
    impurityLabel: string;
    cleanWeightLabel: string;
    shopBuyEstimate: string;
    shopSellEstimate: string;
    spreadEstimate: string;
    coffeeTotalEstimate: string;
    equivalentsTitle: string;
  };
}

export const viTranslations: Translations = {
  common: {
    skipToContent: 'Chuyển đến nội dung chính',
    brandTagline: 'Fintech Intelligence',
    footerTagline: 'Nền tảng Theo dõi Giá vàng & Tin tức Chính sách Việt Nam',
    footerDisclaimer: 'Dữ liệu chỉ mang tính tham khảo, không phải khuyến nghị đầu tư tài chính.',
    millionShort: 'tr',
    millionPerTael: 'tr/lượng',
    millionVndPerTael: 'triệu/lượng',
    close: 'Đóng',
    save: 'Lưu',
    cancel: 'Hủy',
    loading: 'Đang tải...',
    retry: 'Thử tải lại',
    prev: 'Trước',
    next: 'Sau',
    page: 'Trang',
    total: 'Tổng',
    all: 'Tất cả',
    buy: 'Mua',
    sell: 'Bán',
    unit: 'Đơn vị',
    backHome: 'Quay về Trang chủ',
    switchToDark: 'Chuyển sang giao diện tối',
    switchToLight: 'Chuyển sang giao diện sáng',
    switchLanguage: 'Chuyển đổi ngôn ngữ Tiếng Việt / Tiếng Anh',
    themeDarkLabel: 'Tối',
    themeLightLabel: 'Sáng',
    languageLabel: 'Ngôn ngữ',
    bootStageInit: 'Đang khởi tạo không gian GoldPulse...',
    bootStageData: 'Đang nạp sẵn dữ liệu Vàng, Cà phê & Dự báo AI...',
    bootStageRoutes: 'Đang tối ưu các phân hệ điều hướng...',
    bootStageReady: 'Hệ thống đã sẵn sàng!',
    bootAriaLabel: 'Đang khởi động và tải sẵn dữ liệu GoldPulse',
  },
  nav: {
    overview: 'Tổng Quan',
    coffee: 'Cà Phê',
    portfolio: 'Danh Mục',
    analytics: 'Phân Tích',
    deepAnalytics: 'Phân Tích Sâu',
    aiPrediction: 'Dự Báo AI',
    priceTable: 'Bảng Giá',
    alerts: 'Cảnh Báo',
    manageAlerts: 'Quản Lý Cảnh Báo',
    policy: 'Chính Sách',
    news: 'Tin Tức',
    priceAlertBtn: 'Cảnh báo giá',
    admin: 'Admin',
    adminPortal: 'Trang Quản Trị',
    login: 'Đăng nhập',
    register: 'Đăng ký',
    logout: 'Đăng xuất',
    accountSettings: 'Cài đặt tài khoản',
    accountProfileTitle: 'Cài đặt hồ sơ & mật khẩu',
    mobileNavAria: 'Điều hướng chính trên di động',
    mobileQuickNavAria: 'Điều hướng nhanh các khu vực trên di động',
  },
  hero: {
    liveBadge: 'Dữ liệu trực tiếp theo thời gian thực 24/7',
    title: 'Thị Trường Giá Vàng & Chính Sách Điều Hành',
    subtitle:
      'Hệ thống tự động tổng hợp giá vàng miếng SJC, DOJI, PNJ, tính toán mức chênh lệch Mua - Bán (Spread), dự báo xu hướng AI và cảnh báo giá qua Email tức thời.',
    latestSession: 'Phiên cập nhật gần nhất',
    refresh: 'Làm mới',
    refreshing: 'Đang tải...',
    refreshTooltip: 'Làm mới giá ngay lập tức',
    pause: 'Tạm dừng',
    resume: 'Tiếp tục',
    pauseTooltip: 'Tạm dừng tự động cập nhật',
    resumeTooltip: 'Bật lại tự động cập nhật',
    connectionSse: 'Trực tiếp (SSE)',
    connectionPolling: 'Tự động (Polling)',
    connectionReconnecting: 'Đang đồng bộ...',
    connectionPaused: 'Đã tạm dừng',
  },
  statCards: {
    sjcBuy: 'SJC Mua Vào',
    sjcSell: 'SJC Bán Ra',
    spread: 'Chênh lệch (Spread)',
    spreadDesc: 'Biên độ Mua - Bán SJC',
    marketStatus: 'Trạng thái Thị trường',
    vsPrevious: 'so với phiên trước',
    standardDataNote: 'Dữ liệu chuẩn thị trường Việt Nam',
    trendStable: 'Thị trường ổn định',
    trendStrongUp: 'Xu hướng tăng mạnh',
    trendMildUp: 'Xu hướng tăng nhẹ',
    trendStrongDown: 'Xu hướng giảm mạnh',
    trendMildDown: 'Xu hướng giảm nhẹ',
  },
  worldGold: {
    title: 'So Sánh Giá Vàng Thế Giới (XAU/USD) vs SJC',
    live: 'Trực tuyến',
    simulating: 'Đang mô phỏng',
    reference: 'Mốc tham chiếu',
    formulaNote: 'Quy đổi chuẩn chưa tính thuế/phí: 1 lượng = 37,5g = 1,205653 troy oz',
    hideSimulator: 'Ẩn bộ mô phỏng',
    simulateRate: 'Mô phỏng tỷ giá',
    worldSpot: 'Vàng Thế Giới (Spot)',
    usdVndRate: 'Tỷ Giá USD / VND',
    convertedWorld: 'Thế Giới Quy Đổi',
    premiumTitle: 'Chênh Lệch SJC — Thế Giới',
    xauInputLabel: 'Giá XAU/USD ($/oz)',
    fxInputLabel: 'Tỷ giá USD/VND (đ)',
    resetDefault: 'Đặt lại mặc định',
  },
  priceTable: {
    title: 'Bảng Giá Thị Trường Chi Tiết',
    subtitle: 'Niêm yết giá mua vào - bán ra chính thức từ các doanh nghiệp kinh doanh vàng uy tín',
    searchPlaceholder: 'Tìm loại vàng...',
    searchAria: 'Tìm kiếm theo tên loại vàng hoặc thương hiệu',
    sortAria: 'Sắp xếp bảng giá vàng',
    sortDefault: 'Mặc định',
    sortSellAsc: 'Giá bán: Thấp → Cao',
    sortSellDesc: 'Giá bán: Cao → Thấp',
    sortSpreadAsc: 'Chênh lệch (Spread) thấp nhất',
    sortDeltaDesc: 'Tăng mạnh nhất',
    allSources: 'Tất cả nguồn',
    exportCsv: 'Xuất CSV',
    exportCsvTitle: 'Xuất bảng giá đang hiển thị ra file CSV',
    emptyFilter: 'Không có dữ liệu giá nào phù hợp với bộ lọc',
    setAlert: 'Đặt chuông',
    setAlertTitlePrefix: 'Đặt cảnh báo giá cho',
    headers: {
      goldType: 'Loại Vàng',
      brand: 'Đơn Vị',
      buyPrice: 'Giá Mua Vào',
      buyChange: 'Biến Động (Mua)',
      sellPrice: 'Giá Bán Ra',
      sellChange: 'Biến Động (Bán)',
      spread: 'Chênh Lệch',
      updated: 'Cập Nhật',
      alert: 'Cảnh Báo',
    },
    csvHeaders: [
      'Mã sản phẩm',
      'Loại vàng',
      'Đơn vị',
      'Giá mua (triệu VNĐ/lượng)',
      'Biến động mua',
      'Giá bán (triệu VNĐ/lượng)',
      'Biến động bán',
      'Chênh lệch Spread',
      'Cập nhật',
    ],
  },
  priceChart: {
    title: 'Biểu Đồ Biến Động Giá Vàng',
    subtitle: 'So sánh biến động song song giữa giá Mua vào và Bán ra theo chuỗi thời gian',
    symbolAria: 'Chọn loại vàng hiển thị biểu đồ',
    days7: '7 Ngày',
    days30: '30 Ngày',
    loading: 'Đang tải chuỗi dữ liệu lịch sử...',
    errorLoad: 'Không thể tải dữ liệu biểu đồ lịch sử',
    errorConnect: 'Không thể kết nối máy chủ để tải biểu đồ giá',
    emptyData: 'Chưa có đủ điểm dữ liệu lịch sử cho loại vàng này',
    sellLine: 'Giá Bán ra',
    buyLine: 'Giá Mua vào',
  },
  aiForecast: {
    title: 'Mô Hình Dự Báo Xu Hướng Giá Vàng AI',
    badge: 'Quantitative Model',
    subtitle:
      "Ứng dụng mô hình chuỗi thời gian Holt's Linear Exponential Smoothing kết hợp chỉ báo kỹ thuật RSI & SMA dự đoán xu hướng 3–7 ngày tới",
    symbolAria: 'Chọn loại vàng dự báo AI',
    daySuffix: 'Ngày',
    actionSignal: 'Tín Hiệu Hành Động',
    recAccumulate: 'KHUYẾN NGHỊ: MUA TÍCH SẢN',
    recTakeProfit: 'KHUYẾN NGHỊ: CHỐT LỜI',
    recNeutral: 'KHUYẾN NGHỊ: QUAN SÁT',
    loadingCalc: 'Đang tải dữ liệu tính toán...',
    rsiLabel: 'Chỉ Số RSI (14 Ngày)',
    oversold: '0 (Quá Bán)',
    balanced: '50 (Cân Bằng)',
    overbought: '100 (Quá Mua)',
    rsiLowDesc: 'Áp lực bán giảm, xác suất đảo chiều tăng cao.',
    rsiHighDesc: 'Thị trường hưng phấn quá mức, cẩn trọng điều chỉnh.',
    rsiNormalDesc: 'Thị trường dao động ổn định trong biên độ an toàn.',
    smaTitle: 'Đường Trung Bình (SMA)',
    volatilityLabel: 'Biên độ:',
    smaShort: 'Ngắn hạn (SMA-7):',
    smaMedium: 'Trung hạn (SMA-20):',
    goldenCrossDesc: 'SMA-7 cắt lên trên SMA-20 (Tín hiệu Golden Cross tăng giá).',
    accumulationDesc: 'SMA-7 nằm dưới SMA-20 (Xu hướng tích lũy kiểm định đáy).',
    loadingChart: "Đang tính toán chuỗi phân tích Holt's Linear...",
    errorLoad: 'Không thể tải dữ liệu dự báo định lượng',
    errorConnect: 'Không thể kết nối máy chủ để tính toán dự báo AI',
    retryCalc: 'Thử tính lại',
    tooltipForecast: 'Dự Báo Định Lượng',
    tooltipActual: 'Thực Tế',
    tooltipActualPrice: 'Giá thực tế:',
    tooltipExpected: 'Kỳ vọng:',
    tooltipBand95: 'Biên độ 95%:',
    legendConfidence: 'Vùng tin cậy 95%',
    legendActual: 'Giá Bán thực tế',
    legendForecast: 'Dự báo (Holt Linear)',
    disclaimer:
      "Mô hình định lượng Holt's Linear Exponential Smoothing (khoảng tin cậy 95%). Chỉ mang tính tham khảo, không phải lời khuyên đầu tư.",
    fullPredictionLink: 'Dự báo 7/14/30N & MAE/RMSE →',
  },
  newsHub: {
    title: 'Trung Tâm Tin Tức & Chính Sách Thị Trường',
    subtitle: 'Tổng hợp nghị định, văn bản chỉ đạo điều hành vĩ mô và phân tích thị trường vàng',
    searchPlaceholder: 'Tìm tin tức, nghị định...',
    searchAria: 'Tìm kiếm tin tức chính sách vàng',
    filterAria: 'Lọc tin tức theo nguồn',
    allSources: 'Tất cả nguồn tin',
    totalPrefix: 'Tổng số:',
    articlesSuffix: 'bài',
    empty: 'Không tìm thấy bài viết nào khớp với bộ lọc hiện tại.',
    readOriginal: 'Đọc bài viết gốc',
    categoryPolicy: 'Văn bản / Chính sách',
    categoryMarket: 'Thị trường & Phân tích',
    prevPage: 'Trang trước',
    nextPage: 'Trang sau',
    sentimentTitle: 'Chỉ số Tâm lý Tin tức AI',
    sentimentAll: 'Tất cả sắc thái',
    sentimentBullish: 'Tích cực (Hỗ trợ tăng)',
    sentimentBearish: 'Thận trọng (Áp lực giảm)',
    sentimentNeutral: 'Trung tính',
    impactPrefix: 'Tác động',
  },
  notifications: {
    ariaLabel: 'Thông báo In-app',
    title: 'Thông báo cảnh báo giá',
    headerTitle: 'Thông Báo Cảnh Báo Giá',
    unreadSuffix: 'chưa đọc',
    markAllRead: 'Đọc tất cả',
    empty: 'Chưa có thông báo cảnh báo nào được kích hoạt.',
    openCenter: 'Mở Trung Tâm Quản Lý Cảnh Báo',
    browserPushEnable: 'Bật thông báo trình duyệt',
    browserPushEnabled: 'Thông báo trình duyệt: Đang bật',
    browserPushDenied: 'Trình duyệt đã chặn thông báo (mở cài đặt trang để cấp quyền)',
    browserPushUnsupported: 'Trình duyệt hiện tại không hỗ trợ thông báo đẩy',
    browserPushTestTitle: 'GoldPulse — Thông báo trình duyệt đã sẵn sàng',
    browserPushTestBody: 'Bạn sẽ nhận cảnh báo biến động giá Vàng & Cà phê tức thời ngay trên màn hình.',
  },
  authModal: {
    loginTitle: 'Đăng nhập GoldPulse',
    registerTitle: 'Tạo tài khoản mới',
    loginTab: 'Đăng nhập',
    registerTab: 'Đăng ký tài khoản',
    fullNameLabel: 'Họ và tên',
    fullNamePlaceholder: 'Nguyễn Văn A',
    emailLabel: 'Địa chỉ Email',
    passwordLabel: 'Mật khẩu',
    passwordPlaceholder: 'Tối thiểu 6 ký tự',
    processing: 'Đang xử lý...',
    loginSubmit: 'Đăng nhập ngay',
    registerSubmit: 'Đăng ký nhận cảnh báo',
    footerNote: 'Bằng việc đăng ký, bạn có thể thiết lập cảnh báo giá biến động tức thời qua email.',
    fallbackError: 'Thao tác không thành công. Vui lòng thử lại.',
    googleLoginBtn: 'Tiếp tục với Google',
    googleRegisterBtn: 'Đăng ký bằng Google',
    googleRedirecting: 'Đang chuyển hướng tới Google...',
    orContinueWithEmail: 'hoặc tiếp tục bằng email',
    googleOidcBadge: 'OAuth 2.0 / OIDC',
    forgotPasswordLink: 'Quên mật khẩu?',
    forgotTitle: 'Khôi phục mật khẩu',
    forgotDesc:
      'Nhập email tài khoản GoldPulse của bạn. Chúng tôi sẽ gửi liên kết đặt lại mật khẩu 1 lần (hiệu lực 15 phút).',
    forgotSubmit: 'Gửi liên kết đặt lại mật khẩu',
    forgotSuccessDefault:
      'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi tới hộp thư của bạn.',
    backToLogin: 'Quay lại đăng nhập',
    googleErrors: {
      google_not_configured:
        'Đăng nhập bằng Google chưa được cấu hình trên máy chủ (cần thiết lập GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong .env).',
      oauth_cancelled: 'Bạn đã hủy quá trình xác thực bằng tài khoản Google.',
      oauth_state_invalid: 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
      oauth_provider_error: 'Google trả về lỗi trong quá trình xác thực. Vui lòng thử lại sau.',
      oauth_exchange_failed:
        'Không thể trao đổi mã xác thực với Google. Vui lòng kiểm tra lại cấu hình OAuth hoặc thử lại.',
      oauth_token_invalid: 'Không thể xác minh chữ ký danh tính (ID Token) từ Google.',
      oauth_email_unverified:
        'Email trên tài khoản Google của bạn chưa được xác minh nên không thể đăng nhập.',
      oauth_account_conflict: 'Email này đã được liên kết với một tài khoản Google khác.',
      google_already_linked:
        'Tài khoản Google này đã được liên kết với một tài khoản GoldPulse khác.',
      oauth_link_requires_login:
        'Vui lòng đăng nhập vào tài khoản GoldPulse trước khi thực hiện liên kết Google.',
      oauth_server_error: 'Đã xảy ra lỗi hệ thống khi xác thực Google. Vui lòng thử lại.',
    },
  },
  accountModal: {
    title: 'Cài Đặt Tài Khoản',
    closeAria: 'Đóng cài đặt tài khoản',
    displayNameLabel: 'Họ và tên hiển thị',
    displayNamePlaceholder: 'Nguyễn Văn A',
    changePasswordTitle: 'Đổi mật khẩu (tùy chọn)',
    setPasswordTitle: 'Thiết lập mật khẩu đăng nhập (tùy chọn)',
    setPasswordHint:
      'Tài khoản này được tạo qua Google. Bạn có thể tạo mật khẩu để đăng nhập thêm bằng email.',
    currentPasswordPlaceholder: 'Mật khẩu hiện tại',
    newPasswordPlaceholder: 'Mật khẩu mới (tối thiểu 6 ký tự)',
    confirmPasswordPlaceholder: 'Nhập lại mật khẩu mới',
    saveChanges: 'Lưu thay đổi',
    errMissingPassword: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.',
    errMissingNewPassword: 'Vui lòng nhập mật khẩu mới muốn thiết lập.',
    errShortPassword: 'Mật khẩu mới phải có tối thiểu 6 ký tự.',
    errMismatchPassword: 'Xác nhận mật khẩu mới không khớp.',
    errUpdateFailed: 'Không thể cập nhật thông tin tài khoản.',
    successProfileAndPassword: 'Đã cập nhật hồ sơ và mật khẩu thành công!',
    successPasswordSet: 'Đã cập nhật hồ sơ và thiết lập mật khẩu thành công!',
    successProfileOnly: 'Đã cập nhật tên hiển thị thành công!',
    googleSectionTitle: 'Liên kết Google (OAuth 2.0 / OIDC)',
    googleConnectedBadge: 'Đã liên kết Google',
    googleConnectedDesc: 'Tài khoản của bạn đã sẵn sàng đăng nhập nhanh một chạm bằng Google.',
    googleNotConnectedDesc: 'Liên kết tài khoản Google để đăng nhập nhanh hơn và bảo mật hơn.',
    googleConnectBtn: 'Liên kết tài khoản Google',
    googleConnecting: 'Đang kết nối Google...',
    googleLinkedSuccess: 'Đã liên kết tài khoản Google thành công!',
    googleUnlinkBtn: 'Gỡ liên kết',
    googleUnlinking: 'Đang gỡ...',
    googleUnlinkSuccess: 'Đã gỡ liên kết tài khoản Google thành công!',
    googleUnlinkNeedPass: 'Hãy thiết lập mật khẩu đăng nhập trước khi gỡ liên kết Google.',
    notifySectionTitle: 'Kênh thông báo nhanh (Telegram & Bản tin)',
    telegramChatIdLabel: 'Telegram Chat ID',
    telegramChatIdPlaceholder: 'VD: 123456789 (lấy từ @userinfobot)',
    telegramChatIdHint: 'Mở Telegram, nhắn @userinfobot để lấy ID số và khởi động bot nhận cảnh báo.',
    telegramEnableLabel: 'Bật nhận cảnh báo giá tức thời qua Telegram',
    telegramTestBtn: 'Gửi thử',
    telegramTesting: 'Đang gửi...',
    telegramTestFailed: 'Không thể gửi tin nhắn thử tới Telegram.',
    telegramOpenBotBtn: 'Mở Bot @{bot} (/start)',
    telegramBotLiveBadge: 'Bot đang hoạt động',
    telegramBotSimBadge: 'Chế độ mô phỏng',
    telegramQuickConnectBtn: '1. Kết nối nhanh qua @{bot}',
    telegramOpeningBot: 'Đang tạo liên kết...',
    telegramSyncBtn: '2. Đã bấm Start — Đồng bộ ngay',
    telegramSyncing: 'Đang đồng bộ...',
    telegramQuickConnectHint:
      'Bấm nút (1) rồi nhấn Start trên Telegram, sau đó bấm nút (2) để tự điền Chat ID và bật cảnh báo.',
    dailyDigestLabel: 'Bản tin thị trường hàng ngày (08:30 & 17:00)',
    dailyDigestDesc: 'Nhận tóm tắt giá Vàng SJC, XAU/USD và Cà phê Tây Nguyên đầu & cuối ngày.',
  },
  resetPassword: {
    pageTitle: 'Đặt Lại Mật Khẩu',
    pageSubtitle: 'Tạo mật khẩu mới an toàn cho tài khoản GoldPulse của bạn.',
    verifyingToken: 'Đang xác minh liên kết đặt lại mật khẩu...',
    accountPrefix: 'Tài khoản:',
    newPasswordLabel: 'Mật khẩu mới',
    confirmPasswordLabel: 'Xác nhận mật khẩu mới',
    submitBtn: 'Xác nhận đặt lại mật khẩu',
    submitting: 'Đang cập nhật...',
    errShortPassword: 'Mật khẩu mới phải có độ dài tối thiểu 6 ký tự.',
    errMismatch: 'Xác nhận mật khẩu mới không khớp.',
    errFailed: 'Không thể đặt lại mật khẩu. Vui lòng thử lại.',
    successTitle: 'Đặt lại mật khẩu thành công!',
    successDesc: 'Bạn có thể quay về GoldPulse và đăng nhập bằng mật khẩu mới ngay bây giờ.',
    invalidTitle: 'Liên kết không hợp lệ hoặc đã hết hạn',
    backToDashboard: 'Quay về trang chủ GoldPulse',
  },
  priceAlertModal: {
    title: 'Cảnh Báo Biến Động Giá Vàng',
    subtitle: 'Nhận email tức thời khi giá chạm ngưỡng bạn quan tâm',
    loginRequiredTitle: 'Đăng nhập để nhận cảnh báo',
    loginRequiredDesc:
      'Đăng nhập hoặc đăng ký tài khoản GoldPulse để thiết lập ngưỡng cảnh báo giá tự động gửi tới email của bạn.',
    loginRequiredBtn: 'Đăng nhập / Đăng ký ngay',
    createTitle: 'Tạo cảnh báo mới',
    productLabel: 'Sản phẩm',
    conditionLabel: 'Điều kiện kích hoạt',
    condAbove: 'Vượt trên hoặc bằng (≥)',
    condBelow: 'Rơi xuống hoặc bằng (≤)',
    priceLabel: 'Mức giá (triệu VNĐ)',
    pricePlaceholder: 'VD: 85.50',
    currentPricePrefix: 'Giá hiện tại của',
    activateBtn: 'Kích hoạt Cảnh Báo',
    yourAlertsTitle: 'Cảnh báo của bạn',
    sentTo: 'Gửi tới:',
    loadingAlerts: 'Đang tải danh sách cảnh báo...',
    emptyAlerts: 'Bạn chưa có cảnh báo giá nào. Hãy tạo một cảnh báo ở form phía trên.',
    currentSellLabel: 'Giá bán hiện tại:',
    currentBuyLabel: 'Giá mua hiện tại:',
    lastSentLabel: 'Lần gửi gần nhất:',
    active: 'Đang bật',
    paused: 'Tạm tắt',
    deleteTitle: 'Xóa cảnh báo này',
    openFullManager: 'Mở quản lý đầy đủ (Cảnh báo %, Chỉnh sửa & Lịch sử) →',
    errInvalidPrice: 'Vui lòng nhập mức giá mục tiêu hợp lệ (> 0)',
    errCreate: 'Không thể tạo cảnh báo',
    errLoad: 'Không thể tải danh sách cảnh báo',
    errLoadConn: 'Lỗi kết nối khi tải danh sách cảnh báo',
    errDelete: 'Không thể xóa cảnh báo',
    errDeleteConn: 'Lỗi kết nối khi xóa cảnh báo',
    errToggle: 'Không thể cập nhật trạng thái cảnh báo',
    errToggleConn: 'Lỗi kết nối khi cập nhật trạng thái cảnh báo',
    successCreated: 'Đã tạo cảnh báo giá thành công!',
  },
  chatbox: {
    ariaSection: 'Trợ lý AI Tài chính GoldPulse',
    title: 'Trợ lý AI GoldPulse',
    liveDataBadge: 'Dữ liệu thực',
    subtitle: 'Vàng SJC/DOJI/PNJ, Cà phê Tây Nguyên/ICE & Danh mục',
    subtitleAll: 'Vàng SJC/XAU, Cà phê Tây Nguyên/ICE & Danh mục',
    subtitleGold: 'Giá vàng SJC/DOJI/PNJ, XAU/USD, dự báo & tin NHNN',
    subtitleCoffee: 'Cà phê Tây Nguyên (VNĐ/kg), Robusta/Arabica & dự báo',
    scopeLabel: 'Thị trường:',
    scopeAria: 'Chọn phạm vi thị trường hỏi đáp',
    scopeAll: 'Tất cả',
    scopeGold: 'Vàng',
    scopeCoffee: 'Cà phê',
    openAlertTitle: 'Mở thiết lập Cảnh báo giá',
    clearHistoryTitle: 'Xóa lịch sử trò chuyện phiên này',
    closeTitle: 'Đóng trợ lý (Esc)',
    aiModeLabel: 'Chế độ AI:',
    aiModeAria: 'Chọn chế độ model AI',
    deepMode: 'Chuyên sâu',
    deepModeTitle: 'Ưu tiên Gemini 2.5 Pro — phân tích chuyên sâu mạnh nhất',
    balancedMode: 'Cân bằng',
    balancedModeTitle: 'Ưu tiên Gemini 2.5 Flash — phản hồi nhanh, cân bằng',
    greetingTitle: 'Xin chào! Tôi có thể giúp gì cho bạn?',
    greetingBody:
      'Tôi kết nối trực tiếp với dữ liệu Vàng (SJC, DOJI, PNJ, XAU/USD), Cà phê (Tây Nguyên VNĐ/kg, Robusta London, Arabica NY), AI Prediction, tin tức và Danh mục tài sản của bạn trên GoldPulse.',
    greetingBodyAll:
      'Tôi kết nối trực tiếp với cả 2 thị trường Vàng (SJC/DOJI/PNJ, XAU/USD) và Cà phê (Tây Nguyên VNĐ/kg, Robusta/Arabica ICE), cùng AI Prediction và Danh mục tài sản của bạn.',
    greetingBodyGold:
      "Tôi kết nối trực tiếp với dữ liệu giá vàng SJC, DOJI, PNJ, quy đổi XAU/USD, mô hình dự báo Holt's Linear / RSI và tin tức NHNN trên GoldPulse.",
    greetingBodyCoffee:
      'Tôi kết nối trực tiếp với giá cà phê nhân xô Tây Nguyên (Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng theo VNĐ/kg), sàn Robusta London, Arabica New York, AI Prediction và tin ngành cà phê.',
    quickPromptsTitle: 'Gợi ý câu hỏi nhanh',
    quickPrompts: [
      'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
      'Giá vàng SJC và PNJ hôm nay thế nào?',
      'Giá cà phê Đắk Lắk và Robusta London hôm nay?',
      'Danh mục tài sản của tôi đang lãi hay lỗ?',
    ],
    quickPromptsAll: [
      'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%',
      'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
      'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
      'Danh mục tài sản của tôi đang lãi hay lỗ?',
    ],
    quickPromptsGold: [
      'Giá vàng hôm nay thế nào?',
      'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
      'Lịch sử giá vàng SJC 90 ngày qua thế nào?',
      'Dự báo giá vàng SJC 14 ngày tới',
    ],
    quickPromptsCoffee: [
      'So sánh giá cà phê các tỉnh Tây Nguyên hôm nay',
      'Dự báo giá cà phê Đắk Lắk 14 ngày tới',
      'Đặt cảnh báo cà phê Đắk Lắk tăng 3%',
      'Giá cà phê Robusta London và Arabica New York quy đổi VNĐ/kg?',
    ],
    analyzing: 'Đang phân tích dữ liệu thị trường...',
    placeholder: 'Hỏi về giá Vàng, Cà phê Tây Nguyên, Danh mục P&L...',
    placeholderAll: 'Hỏi so sánh Vàng & Cà phê, Danh mục P&L, dự báo AI...',
    placeholderGold: 'Hỏi về giá SJC/PNJ, chênh lệch XAU/USD, dự báo...',
    placeholderCoffee: 'Hỏi về cà phê Đắk Lắk, Robusta London, dự báo...',
    inputAria: 'Nhập câu hỏi cho trợ lý AI GoldPulse',
    sendAria: 'Gửi câu hỏi',
    sendTitle: 'Gửi câu hỏi (Enter)',
    disclaimer:
      'Thông tin chỉ mang tính tham khảo từ dữ liệu GoldPulse, không phải khuyến nghị đầu tư tài chính.',
    updatedPrefix: 'Cập nhật',
    collapseBtn: 'Thu gọn',
    openBtn: 'Trợ lý AI',
    openAria: 'Mở Trợ lý AI GoldPulse',
    closeAria: 'Đóng Trợ lý AI GoldPulse',
    errMaxLengthPrefix: 'Câu hỏi tối đa',
    errMaxLengthSuffix: 'ký tự.',
    errNoReply: 'Không thể nhận phản hồi từ trợ lý AI. Vui lòng thử lại.',
    errConnection: 'Mất kết nối tới máy chủ GoldPulse. Vui lòng kiểm tra mạng và thử lại.',
    syncedBadge: 'Đồng bộ DB',
    toolsUsedLabel: 'Công cụ AI đã thực thi',
    alertDraftTitle: 'Đề xuất tạo Cảnh báo Giá (1 chạm)',
    alertConfirmBtn: 'Xác nhận tạo cảnh báo',
    alertConfirmingBtn: 'Đang tạo...',
    alertConfirmedBadge: 'Đã kích hoạt cảnh báo thành công',
    alertViewAllLink: 'Quản lý tại /alerts',
    alertLoginHint: 'Vui lòng đăng nhập tài khoản GoldPulse để kích hoạt cảnh báo này.',
    scanImageTitle: 'Quét ảnh hóa đơn vàng hoặc phiếu cân cà phê bằng AI Vision',
    scanningImageStatus: 'Đang đọc thông tin hóa đơn / phiếu cân bằng AI Vision...',
  },
  analytics: {
    badge: 'Advanced Gold Market Analytics',
    title: 'Phân Tích Chuyên Sâu Thị Trường Vàng Việt Nam',
    subtitle:
      'Theo dõi lịch sử dài hạn, so sánh trực tiếp đa thương hiệu (SJC, DOJI, PNJ, Bảo Tín Minh Châu), đối chiếu giá quốc tế XAU/USD và phát hiện biến động bất thường bằng Z-score.',
    openPredictionBtn: 'Mở Phòng Dự Báo AI (7/14/30N)',
    sec1Title: '2.1. Lịch Sử Giá Vàng & Thống Kê Biên Độ',
    sec1Subtitle:
      'Phân tích giá mua vào – bán ra, đỉnh – đáy, giá trung bình và tỷ lệ thay đổi theo khung thời gian',
    sec1SymbolAria: 'Chọn sản phẩm vàng phân tích lịch sử',
    ranges: {
      '7d': '7 Ngày',
      '30d': '30 Ngày',
      '90d': '90 Ngày',
      '6m': '6 Tháng',
      '1y': '1 Năm',
    },
    partialNoticeTitle: 'Lưu ý dữ liệu thực tế:',
    partialNoticePart1: 'Bạn đang chọn khung',
    partialNoticeDays: 'ngày',
    partialNoticePart2: ', hiện cơ sở dữ liệu GoldPulse đang lưu',
    partialNoticeSessions: 'phiên ngày thực tế',
    partialNoticePart3: 'cho mã',
    partialNoticePart4:
      'Hệ thống không tự tạo dữ liệu lịch sử giả; biểu đồ sẽ tự mở rộng đầy đủ khi crawler tiếp tục tích lũy theo thời gian.',
    kpiLatestBuy: 'Mua vào mới nhất',
    kpiLatestSell: 'Bán ra mới nhất',
    kpiHighest: 'Cao nhất kỳ',
    kpiLowest: 'Thấp nhất kỳ',
    kpiAverage: 'Trung bình kỳ',
    kpiChangePct: 'Thay đổi kỳ (%)',
    loadingHistory: 'Đang tải chuỗi lịch sử giá...',
    noHistoryPrefix: 'Chưa có bản ghi lịch sử thực tế cho mã',
    noHistorySuffix: 'trong cơ sở dữ liệu.',
    sec2Title: '2.2. So Sánh Giá Giữa Các Thương Hiệu Vàng',
    sec2Subtitle:
      'Đối chiếu song song giá mua vào, bán ra, chênh lệch Spread và biểu đồ biến động nhiều thương hiệu trên cùng một trục',
    missingBrandsPrefix: 'Chưa có bản ghi thực tế trong DB cho:',
    missingBrandsSuffix:
      '(chạy Crawler trong trang Quản trị để thu thập dữ liệu mới từ nguồn BTMC/SJC/DOJI/PNJ).',
    compareHeaders: {
      brand: 'Thương Hiệu',
      product: 'Sản Phẩm',
      buyPrice: 'Giá Mua Vào',
      sellPrice: 'Giá Bán Ra',
      spread: 'Chênh Lệch (Spread)',
      sellChange: 'Biến Động Bán',
    },
    noCompareData: 'Chưa có dữ liệu so sánh cho các thương hiệu đã chọn.',
    loadingCompare: 'Đang đồng bộ biểu đồ đa thương hiệu...',
    formulaTitle: 'Công thức quy đổi & Giả định minh bạch',
    formulaBody:
      'Giá quy đổi (triệu VNĐ/lượng) = (Giá XAU/USD × 1,205653 troy oz/lượng × Tỷ giá USD/VND) ÷ 1.000.000. Đơn vị: 1 lượng vàng Việt Nam = 37,5 gram; 1 troy ounce = 31,1034768 gram.',
    formulaNote:
      'Lưu ý: Con số quy đổi chưa bao gồm thuế nhập khẩu, thuế VAT, phí bảo hiểm vận chuyển, chi phí dập vàng miếng SJC và biên độ chênh lệch cung – cầu nội địa.',
    sec4Title: '2.4. Market Insights & Phát Hiện Biến Động Bất Thường',
    perfDaily: 'Biến động Ngày (1 phiên)',
    perfWeekly: 'Biến động Tuần (7 phiên)',
    perfMonthly: 'Biến động Tháng (30 phiên)',
    insufficientData: 'Chưa đủ dữ liệu',
    spreadStatsTitle: 'Thống Kê Biên Độ Chênh Lệch Mua – Bán (Spread)',
    currentSpread: 'Spread hiện tại',
    avgSpread30d: 'Trung bình 30 ngày',
    narrowestSpread: 'Biên độ hẹp nhất thị trường:',
    widestSpread: 'Biên độ rộng nhất thị trường:',
    anomaliesTitle: 'Phát Hiện Biến Động Bất Thường (Z-Score ≥ 1.8)',
    noAnomalies:
      'Không phát hiện phiên biến động bất thường nào vượt ngưỡng thống kê trong 30 ngày gần nhất.',
  },
  prediction: {
    badge: 'AI Gold Price Prediction Engine',
    title: 'Dự Báo Giá Vàng Định Lượng & Kiểm Định Sai Số',
    subtitle:
      'Mô hình chuỗi thời gian độc lập hỗ trợ SJC, DOJI, PNJ, Bảo Tín Minh Châu và XAU/USD với chân trời 7 / 14 / 30 ngày, khoảng dự báo 95% và kiểm định Walk-Forward (MAE, RMSE, MAPE).',
    symbolAria: 'Chọn sản phẩm dự báo AI',
    daySuffix: 'Ngày',
    trendUp: 'XU HƯỚNG TĂNG',
    trendDown: 'XU HƯỚNG GIẢM',
    trendSideways: 'ĐI NGANG / TÍCH LŨY',
    cardTrendPrefix: 'Xu Hướng Dự Báo',
    cardEndPrice: 'Giá Dự Báo Cuối Kỳ',
    currentLabel: 'Hiện tại:',
    cardExpectedChange: 'Biến Động Dự Kiến (%)',
    cardUncertainty: 'Độ Bất Định',
    signalLabel: 'Tín hiệu:',
    chartTitlePrefix: 'Biểu Đồ Giá Thực Tế vs Dự Báo',
    chartTitleDays: 'Ngày',
    chartSubtitle:
      'Đường liền màu vàng hổ phách: Giá thực tế · Đường nét đứt tím + vùng bóng mờ: Giá dự báo & khoảng bất định 95%',
    unitLabel: 'Đơn vị:',
    loadingChart: 'Đang chạy mô hình dự báo & kiểm định Walk-Forward...',
    tooltipForecast: 'Dự báo',
    tooltipDemo: 'Demo',
    tooltipActual: 'Thực tế',
    tooltipActualPrice: 'Giá thực tế:',
    tooltipForecastPrice: 'Dự báo:',
    tooltipRange95: 'Khoảng 95%:',
    legendConfidence: 'Khoảng dự báo 95%',
    legendDemo: 'Chuỗi tham chiếu (DEMO)',
    legendActual: 'Giá thực tế',
    legendForecastPrefix: 'Dự báo',
    legendForecastSuffix: 'ngày',
    validationTitle: 'Kiểm Định Chất Lượng Mô Hình (Walk-Forward Backtest)',
    verifiedPrefix: 'Đã kiểm định trên',
    verifiedSuffix: 'phiên',
    unverifiedLabel: 'Chưa đủ mẫu kiểm định độc lập',
    maeLabel: 'MAE (Sai số tuyệt đối trung bình)',
    rmseLabel: 'RMSE (Căn sai số bình phương TB)',
    mapeLabel: 'MAPE (Sai số phần trăm trung bình)',
    unavailable: 'Chưa khả dụng',
    whyTitle: 'Vì sao hệ thống dự báo xu hướng này?',
    driversTitle: 'Các yếu tố ảnh hưởng chính',
    risksTitle: 'Rủi ro & Miễn trừ trách nhiệm',
    analyticsLink: 'Xem phân tích lịch sử & so sánh thương hiệu tại /analytics →',
    errLoad: 'Không thể tải dự báo AI.',
    errConnect: 'Mất kết nối tới máy chủ khi tải dự báo AI.',
    featureTitle: 'Tỷ trọng đóng góp yếu tố (Explainable AI Feature Importance)',
    featureSubtitle: 'Phân rã mức độ chi phối từ chuỗi thời gian tự tinh chỉnh, sàn thế giới, kỹ thuật và tâm lý tin tức AI',
    auditTitle: 'Kiểm toán Dự báo Thực chiến (Prediction Audit Log)',
    auditSubtitle: 'Tự động lưu ảnh chụp dự báo mỗi ngày và đối chiếu sai số thực tế khi đến hạn',
    auditAccuracy: 'Độ chính xác xu hướng',
    auditAvgApe: 'Sai số thực tế TB (APE)',
    auditEmpty: 'Chưa có bản ghi kiểm toán nào cho mã này. Hệ thống tự động lưu ảnh chụp dự báo theo ngày.',
    auditPending: 'Đang chờ đến hạn',
    auditHit: 'Đúng hướng',
    auditMiss: 'Lệch hướng',
  },
  alertsPage: {
    badge: 'Smart Gold Price Alert System',
    title: 'Trung Tâm Quản Lý Cảnh Báo Giá Vàng Thông Minh',
    subtitle:
      'Thiết lập ngưỡng giá mục tiêu hoặc biên độ tăng/giảm theo phần trăm (%) cho SJC, DOJI, PNJ, Bảo Tín Minh Châu. Tự động gửi thông báo In-App & Email kèm chống lặp cooldown 120 phút.',
    loginTitle: 'Đăng nhập để quản lý cảnh báo thông minh',
    loginDesc:
      'Hãy bấm nút Đăng nhập hoặc Đăng ký ở góc trên bên phải để tạo, chỉnh sửa cảnh báo và nhận thông báo In-App + Email tự động.',
    createTitle: 'Thiết Lập Quy Tắc Cảnh Báo Mới',
    brandLabel: 'Thương hiệu',
    allBrands: 'Tất cả thương hiệu',
    productLabel: 'Loại vàng',
    conditionLabel: 'Điều kiện cảnh báo',
    condAbove: 'Giá bán ≥ Mức mục tiêu',
    condBelow: 'Giá mua ≤ Mức mục tiêu',
    condPctUp: 'Giá tăng ≥ Phần trăm (%)',
    condPctDown: 'Giá giảm ≥ Phần trăm (%)',
    condShortAbove: '≥ Giá bán',
    condShortBelow: '≤ Giá mua',
    condShortPctUp: '↑ Tăng %',
    condShortPctDown: '↓ Giảm %',
    percentThresholdLabel: 'Biến động ngưỡng (%)',
    targetPriceLabel: 'Mức giá mục tiêu (tr/lượng)',
    currentMarketPrice: 'Giá thị trường hiện tại',
    createBtn: 'Tạo Cảnh Báo',
    listTitle: 'Danh Sách Quy Tắc Cảnh Báo',
    recipientEmail: 'Email nhận:',
    loadingAlerts: 'Đang tải danh sách cảnh báo...',
    emptyAlerts: 'Bạn chưa thiết lập quy tắc cảnh báo nào.',
    baselineLabel: 'mốc',
    lastTriggered: 'Kích hoạt gần nhất:',
    active: 'Đang bật',
    paused: 'Tạm tắt',
    editTitle: 'Chỉnh sửa cảnh báo',
    deleteTitle: 'Xóa cảnh báo',
    inAppTitle: 'Thông Báo In-App',
    unreadSuffix: 'chưa đọc',
    markAllRead: 'Đọc tất cả',
    emptyInApp: 'Chưa có thông báo In-App nào.',
    historyTitle: 'Lịch Sử Kích Hoạt Cảnh Báo',
    emptyHistory: 'Chưa có lịch sử cảnh báo nào được kích hoạt.',
    defaultTriggeredMsg: 'Đã kích hoạt cảnh báo',
    errLoad: 'Lỗi kết nối khi tải danh sách cảnh báo.',
    errCreate: 'Không thể tạo cảnh báo.',
    errUpdate: 'Không thể cập nhật cảnh báo.',
    successCreate: 'Đã tạo quy tắc cảnh báo thông minh thành công!',
    successUpdate: 'Đã cập nhật quy tắc cảnh báo.',
    channelLabel: 'Kênh nhận cảnh báo',
    channelEmail: 'Email',
    channelTelegram: 'Telegram',
    channelBoth: 'Email + Telegram',
    channelNeedTelegram: 'Cài Telegram Chat ID trong Cài đặt tài khoản (góc trên phải) để chọn Telegram.',
    instantChannelsTitle: 'Kênh thông báo tức thời',
    telegramConnectedStatus: 'Telegram: Đã kết nối',
    telegramNotConnectedStatus: 'Telegram: Chưa gắn Chat ID (mở Cài đặt tài khoản)',
    digestActiveStatus: 'Bản tin 08:30 & 17:00: Đang bật',
    digestOffStatus: 'Bản tin hàng ngày: Đang tắt',
    browserPushTestBtn: 'Gửi thông báo thử',
  },
  admin: {
    verifying: 'Đang xác thực thông tin Quản trị viên...',
    gateTitle: 'Khu Vực Quản Trị Hệ Thống',
    gateDesc:
      'Trang này yêu cầu tài khoản có vai trò ADMIN để truy cập và điều khiển các dịch vụ crawler, cảnh báo giá và cơ sở dữ liệu.',
    gateLoginBtn: 'Đăng nhập tài khoản Quản trị viên',
    gateBackHome: 'Quay lại Trang Chủ GoldPulse',
    subtitle: 'Giám sát vận hành & Điều khiển tự động',
    viewUserDashboard: 'Xem Dashboard Người Dùng',
    refreshData: 'Làm mới dữ liệu',
    kpiUsers: 'Người Dùng Hệ Thống',
    kpiUsersSub: 'Đã đăng ký tài khoản GoldPulse',
    kpiAlerts: 'Quy Tắc Cảnh Báo Giá',
    kpiAlertsTotal: 'tổng số',
    kpiAlertsSub: 'Đang kích hoạt theo dõi 24/7',
    kpiCrawls: 'Phiên Thu Thập (Crawl)',
    kpiCrawlsSuccess: 'Thành công:',
    kpiCrawlsRuns: 'lượt',
    kpiEmails: 'Email Cảnh Báo Đã Gửi',
    kpiEmailsSub: 'Thông báo biến động thị trường',
    crawlerCenterTitle: 'Trung Tâm Điều Khiển Crawler Thủ Công',
    crawlerCenterSub:
      'Kích hoạt ngay lập tức tiến trình cào dữ liệu hoặc kiểm tra quy tắc cảnh báo mà không cần chờ cronjob',
    crawlPricesBadge: 'Giá Vàng Thị Trường',
    crawlPricesTitle: 'Thu Thập Giá Vàng Ngay',
    crawlPricesDesc: 'Crawl giá từ SJC, DOJI, PNJ & tự động kích hoạt cảnh báo',
    crawlNewsBadge: 'Tin Tức & Chính Sách',
    crawlNewsTitle: 'Thu Thập Tin Tức Ngay',
    crawlNewsDesc: 'Crawl văn bản pháp lý từ Ngân hàng Nhà nước & CafeF',
    checkAlertsBadge: 'Động Cơ Cảnh Báo',
    checkAlertsTitle: 'Quét Ngưỡng Cảnh Báo',
    checkAlertsDesc: 'So khớp ngưỡng giá của mọi người dùng và gửi email nếu chạm',
    tabCrawls: 'Nhật Ký Crawl',
    tabAlerts: 'Quy Tắc Cảnh Báo',
    tabAlertLogs: 'Nhật Ký Email',
    tabUsers: 'Người Dùng',
    searchPlaceholder: 'Tìm kiếm...',
    totalRecords: 'bản ghi',
    crawlsHeaders: {
      status: 'Trạng Thái',
      source: 'Nguồn Dữ Liệu',
      items: 'Số Bản Ghi',
      errorDetail: 'Chi Tiết Lỗi',
      time: 'Thời Gian',
    },
    emptyCrawls: 'Chưa có nhật ký crawl nào',
    itemsUnit: 'mục',
    viewErrorTitle: 'Xem chi tiết lỗi',
    alertsHeaders: {
      user: 'Người Dùng',
      product: 'Sản Phẩm',
      condition: 'Điều Kiện',
      threshold: 'Giá Ngưỡng',
      status: 'Trạng Thái',
      lastSent: 'Lần Gửi Gần Nhất',
      actions: 'Thao Tác',
    },
    emptyAlerts: 'Chưa có quy tắc cảnh báo nào được tạo',
    aboveShort: '≥ Vượt trên',
    belowShort: '≤ Rơi dưới',
    active: 'Đang bật',
    paused: 'Tạm tắt',
    notTriggered: 'Chưa kích hoạt',
    turnOff: 'Tạm tắt',
    turnOn: 'Bật lại',
    deleteAlertTitle: 'Xóa quy tắc cảnh báo',
    alertLogsHeaders: {
      status: 'Trạng Thái',
      recipient: 'Người Nhận',
      product: 'Sản Phẩm',
      triggerPrice: 'Giá Kích Hoạt',
      note: 'Ghi Chú',
      time: 'Thời Gian',
    },
    emptyAlertLogs: 'Chưa có lịch sử gửi email cảnh báo nào',
    usersHeaders: {
      name: 'Họ Và Tên',
      email: 'Địa Chỉ Email',
      role: 'Vai Trò',
      alertsCount: 'Số Cảnh Báo',
      joined: 'Ngày Tham Gia',
      permission: 'Phân Quyền',
    },
    emptyUsers: 'Chưa có người dùng nào',
    cannotDemoteSelf: 'Không thể tự hạ quyền của chính mình',
    switchRoleTitle: 'Chuyển đổi vai trò',
    demoteUser: 'Hạ về USER',
    promoteAdmin: 'Nâng lên ADMIN',
    errorModalPrefix: 'Chi tiết lỗi Crawl —',
    msgCrawlSuccessPrefix: 'Đã thu thập thành công',
    msgCrawlPricesUnit: 'mục giá vàng!',
    msgCrawlCoffeeUnit: 'mục giá cà phê!',
    msgCrawlNewsUnit: 'mục tin tức!',
    crawlCoffeeBadge: 'Cà Phê',
    crawlCoffeeTitle: 'Crawl Giá Cà Phê',
    crawlCoffeeDesc: 'Thu thập giá Tây Nguyên (Giacaphe/TinTayNguyen) & sàn London/NY',
    msgCrawlFailed: 'Thu thập thất bại. Vui lòng thử lại.',
    msgCrawlConnErr: 'Lỗi kết nối khi kích hoạt crawler.',
    msgAlertCheckFailed: 'Quét cảnh báo thất bại.',
    msgAlertCheckConnErr: 'Lỗi kết nối khi quét cảnh báo.',
    msgRoleChangedPrefix: 'Đã chuyển vai trò tài khoản',
    msgRoleChangedTo: 'sang',
    msgRoleFailed: 'Không thể thay đổi vai trò người dùng.',
    msgRoleConnErr: 'Lỗi kết nối khi cập nhật vai trò người dùng.',
    msgAlertToggledOn: 'Đã bật cảnh báo',
    msgAlertToggledOff: 'Đã tạm tắt cảnh báo',
    msgAlertToggleFailed: 'Không thể cập nhật trạng thái cảnh báo.',
    msgAlertToggleConnErr: 'Lỗi kết nối khi cập nhật cảnh báo.',
    msgAlertDeleted: 'Đã xóa cảnh báo',
    msgAlertDeleteFailed: 'Không thể xóa cảnh báo.',
    msgAlertDeleteConnErr: 'Lỗi kết nối khi xóa cảnh báo.',
  },
  errorPage: {
    title: 'Đã xảy ra sự cố khi tải dữ liệu',
    desc: 'Hệ thống tạm thời gặp gián đoạn khi truy vấn bảng giá thị trường. Vui lòng thử tải lại trong giây lát.',
    retry: 'Thử tải lại',
    home: 'Về trang chủ',
  },
  notFound: {
    code: 'Lỗi 404',
    title: 'Không tìm thấy trang yêu cầu',
    desc: 'Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển. Quay lại bảng giá vàng trực tiếp của GoldPulse.',
    backHome: 'Quay về Trang chủ',
  },
  coffee: {
    pageBadge: 'Thị Trường Cà Phê Việt Nam & Quốc Tế',
    pageTitle: 'Giá Cà Phê Tây Nguyên & Sàn London / New York',
    pageSubtitle:
      'Theo dõi giá cà phê nhân xô Robusta tại Đắk Lắk, Đắk Nông, Gia Lai, Lâm Đồng song song kỳ hạn ICE London, New York quy đổi VNĐ/kg và dự báo xu hướng AI.',
    latestSession: 'Phiên cập nhật gần nhất',
    refresh: 'Làm mới',
    refreshing: 'Đang tải...',
    setAlertBtn: 'Cảnh báo cà phê',
    aiPredictionCta: 'Dự báo AI Cà phê',
    analyticsCta: 'Phân tích chuyên sâu',
    kpiVnAvg: 'Trung Bình Tây Nguyên',
    kpiRobusta: 'Robusta London (ICE)',
    kpiArabica: 'Arabica New York (ICE)',
    kpiDiff: 'Chênh Lệch Nội – Ngoại',
    kpiDiffSub: 'Tây Nguyên so với Robusta London quy đổi',
    vsPrevious: 'so với phiên trước',
    worldTitle: 'Quy Đổi Sàn Cà Phê Quốc Tế (ICE) ↔ Tây Nguyên',
    worldLive: 'Trực tuyến',
    worldReference: 'Tham chiếu DB/Ngoại tuyến',
    worldSimulating: 'Đang mô phỏng',
    worldFormulaNote:
      'Robusta VNĐ/kg = (USD/tấn × USD/VND) ÷ 1.000 · Arabica VNĐ/kg = (USc/lb ÷ 100) × 2.20462 × USD/VND',
    simulateBtn: 'Mô phỏng tỷ giá',
    hideSimulatorBtn: 'Ẩn mô phỏng',
    resetDefault: 'Đặt lại mặc định',
    robustaConverted: 'Robusta London quy đổi',
    arabicaConverted: 'Arabica New York quy đổi',
    domesticVsLondon: 'Tây Nguyên vs London',
    usdVndRate: 'Tỷ giá USD/VND',
    robustaInputLabel: 'Robusta London (USD/tấn)',
    arabicaInputLabel: 'Arabica NY (USc/lb)',
    fxInputLabel: 'Tỷ giá USD/VND',
    chartTitle: 'Biểu Đồ Biến Động Giá Cà Phê',
    chartSubtitle: 'Chọn tỉnh Tây Nguyên hoặc sàn giao dịch quốc tế để theo dõi chuỗi lịch sử',
    chartError: 'Không thể tải lịch sử giá cà phê',
    chartEmpty: 'Chưa có dữ liệu lịch sử cho mã cà phê này',
    tableTitle: 'Bảng Giá Cà Phê Chi Tiết',
    tableSubtitle: 'Tổng hợp giá thu mua nhân xô Tây Nguyên và kỳ hạn Robusta / Arabica quốc tế',
    searchPlaceholder: 'Tìm tỉnh, sàn, loại cà phê...',
    filterAll: 'Tất cả',
    filterDomestic: 'Tây Nguyên',
    filterInternational: 'Quốc tế (ICE)',
    sortDefault: 'Sắp xếp: Mặc định',
    sortPriceDesc: 'Giá cao → thấp',
    sortPriceAsc: 'Giá thấp → cao',
    sortDeltaDesc: 'Tăng mạnh nhất',
    exportCsv: 'Xuất CSV',
    colProduct: 'Sản Phẩm / Khu Vực',
    colRegion: 'Vùng / Sàn',
    colType: 'Chủng Loại',
    colPrice: 'Mức Giá',
    colChange: 'Biến Động',
    colUpdated: 'Cập Nhật',
    colAction: 'Cảnh Báo',
    emptyFilter: 'Không tìm thấy mã cà phê phù hợp với bộ lọc hiện tại.',
    newsTitle: 'Tin Tức & Diễn Biến Thị Trường Cà Phê',
    newsSubtitle: 'Cập nhật mùa vụ Tây Nguyên, thời tiết Brazil, tồn kho sàn ICE và xuất khẩu cà phê Việt Nam',
    marketSwitchGold: 'Thị trường Vàng',
    marketSwitchCoffee: 'Thị trường Cà phê',
  },
  portfolio: {
    badge: 'Quản Lý Tài Sản & Quy Đổi Đa Hàng Hóa',
    title: 'Danh Mục Tài Sản (Vàng & Cà Phê) & Quy Đổi Nhanh',
    subtitle:
      'Theo dõi giá trị thực tế, lãi/lỗ tạm tính của các lô Vàng (định giá theo giá Mua vào của tiệm) và Cà phê (Tây Nguyên & ICE), kèm công cụ quy đổi đơn vị tức thời.',
    tabHoldings: 'Danh mục & Lãi/Lỗ',
    tabConverter: 'Công cụ Quy đổi nhanh',
    quickConverterBtn: 'Quy đổi nhanh',
    guestBannerTitle: 'Chế độ Khách dùng thử (lưu trên trình duyệt)',
    guestBannerDesc:
      'Bạn có thể thêm và tính lãi/lỗ ngay không cần đăng nhập. Đăng nhập tài khoản để đồng bộ bền vững lên CSDL và cho phép Trợ lý AI đọc danh mục của bạn.',
    syncGuestBtn: 'Đồng bộ lô dùng thử vào tài khoản',
    syncingBtn: 'Đang đồng bộ...',
    kpiTotalValue: 'Tổng Giá Trị Hiện Tại',
    kpiTotalCost: 'Tổng Vốn Đầu Tư',
    kpiTotalPnl: 'Lãi / Lỗ Tạm Tính',
    kpiAllocation: 'Tỷ Trọng Vàng / Cà Phê',
    goldValuationNote:
      'Lưu ý: Vàng được định giá theo giá Mua vào của tiệm (số tiền thực nhận nếu bán ngay, đã trừ spread). Sàn quốc tế quy đổi theo tỷ giá USD/VND hiện hành.',
    addFormTitle: 'Thêm lô tài sản mới',
    assetTypeLabel: 'Thị trường',
    symbolLabel: 'Sản phẩm / Khu vực',
    quantityLabel: 'Số lượng',
    unitLabel: 'Đơn vị nhập',
    avgBuyPriceLabel: 'Giá mua vào',
    boughtDateLabel: 'Ngày mua',
    noteLabel: 'Ghi chú (tùy chọn)',
    notePlaceholder: 'VD: Lô mua đầu tháng, đại lý Đắk Lắk...',
    addBtn: 'Thêm vào danh mục',
    scanBtn: 'Quét hóa đơn / phiếu cân (AI Vision)',
    scanningBtn: 'Đang quét AI...',
    scanDemoGold: 'Mẫu hóa đơn SJC',
    scanDemoCoffee: 'Mẫu phiếu cân Đắk Lắk',
    scanSuccessPrefix: 'AI đã điền tự động từ chứng từ',
    listTitle: 'Danh sách lô tài sản nắm giữ',
    filterAll: 'Tất cả',
    emptyTitle: 'Chưa có lô tài sản nào trong danh mục',
    emptyDesc: 'Hãy thêm lô Vàng hoặc Cà phê đầu tiên ở biểu mẫu trên để theo dõi biến động lãi/lỗ theo thời gian thực.',
    colAsset: 'Tài sản',
    colQuantity: 'Khối lượng',
    colAvgBuy: 'Giá vốn',
    colCurrentVal: 'Giá trị hiện tại',
    colPnl: 'Lãi / Lỗ',
    colAllocation: 'Tỷ trọng',
    colActions: 'Thao tác',
    converterTitle: 'Công Cụ Quy Đổi Nhanh Vàng & Cà Phê',
    converterSubtitle:
      'Quy đổi tức thời giữa lượng, chỉ, gram, troy oz (Vàng) và kg, tạ, tấn, bao 60kg, lb (Cà phê) theo giá thị trường thực tế.',
    converterGoldTab: 'Quy đổi Vàng',
    converterCoffeeTab: 'Quy đổi Cà phê',
    amountInputLabel: 'Khối lượng cần quy đổi',
    impurityLabel: 'Tỷ lệ hao hụt / tạp chất (%)',
    cleanWeightLabel: 'Khối lượng nhân sạch sau trừ tạp chất',
    shopBuyEstimate: 'Ước tính tiền bán lại cho tiệm (giá Mua vào)',
    shopSellEstimate: 'Ước tính chi phí mua từ tiệm (giá Bán ra)',
    spreadEstimate: 'Chênh lệch mua – bán (Spread)',
    coffeeTotalEstimate: 'Ước tính giá trị lô cà phê',
    equivalentsTitle: 'Quy đổi tương đương sang các đơn vị khác',
  },
};

export const enTranslations: Translations = {
  common: {
    skipToContent: 'Skip to main content',
    brandTagline: 'Fintech Intelligence',
    footerTagline: 'Vietnam Gold Market Tracking & Monetary Policy Intelligence Platform',
    footerDisclaimer: 'Data is for informational purposes only and does not constitute financial investment advice.',
    millionShort: 'M',
    millionPerTael: 'M VND/tael',
    millionVndPerTael: 'M VND/tael',
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    loading: 'Loading...',
    retry: 'Try again',
    prev: 'Prev',
    next: 'Next',
    page: 'Page',
    total: 'Total',
    all: 'All',
    buy: 'Buy',
    sell: 'Sell',
    unit: 'Unit',
    backHome: 'Back to Home',
    switchToDark: 'Switch to dark theme',
    switchToLight: 'Switch to light theme',
    switchLanguage: 'Switch language between Vietnamese and English',
    themeDarkLabel: 'Dark',
    themeLightLabel: 'Light',
    languageLabel: 'Language',
    bootStageInit: 'Initializing GoldPulse workspace...',
    bootStageData: 'Preloading Gold, Coffee & AI Forecast data...',
    bootStageRoutes: 'Pre-warming navigation routes...',
    bootStageReady: 'Ready to launch!',
    bootAriaLabel: 'Initializing and preloading GoldPulse dashboard',
  },
  nav: {
    overview: 'Overview',
    coffee: 'Coffee',
    portfolio: 'Portfolio',
    analytics: 'Analytics',
    deepAnalytics: 'Deep Analytics',
    aiPrediction: 'AI Forecast',
    priceTable: 'Price Table',
    alerts: 'Alerts',
    manageAlerts: 'Manage Alerts',
    policy: 'Policy News',
    news: 'News',
    priceAlertBtn: 'Price Alerts',
    admin: 'Admin',
    adminPortal: 'Admin Console',
    login: 'Sign In',
    register: 'Sign Up',
    logout: 'Sign Out',
    accountSettings: 'Account Settings',
    accountProfileTitle: 'Profile & Password Settings',
    mobileNavAria: 'Primary mobile navigation',
    mobileQuickNavAria: 'Quick mobile section navigation',
  },
  hero: {
    liveBadge: 'Real-Time Market Feed 24/7',
    title: 'Vietnam Gold Market & Regulatory Intelligence',
    subtitle:
      'Automatically tracks SJC, DOJI, PNJ, and BTMC gold prices, calculates Buy–Sell spreads, delivers AI trend forecasting, and sends instant price alerts.',
    latestSession: 'Latest update session',
    refresh: 'Refresh',
    refreshing: 'Loading...',
    refreshTooltip: 'Refresh gold prices immediately',
    pause: 'Pause',
    resume: 'Resume',
    pauseTooltip: 'Pause automatic live updates',
    resumeTooltip: 'Resume automatic live updates',
    connectionSse: 'Live (SSE)',
    connectionPolling: 'Auto (Polling)',
    connectionReconnecting: 'Syncing...',
    connectionPaused: 'Paused',
  },
  statCards: {
    sjcBuy: 'SJC Buy Price',
    sjcSell: 'SJC Sell Price',
    spread: 'Buy–Sell Spread',
    spreadDesc: 'SJC bid-ask spread',
    marketStatus: 'Market Status',
    vsPrevious: 'vs previous session',
    standardDataNote: 'Vietnam gold market benchmark',
    trendStable: 'Stable Market',
    trendStrongUp: 'Strong Uptrend',
    trendMildUp: 'Mild Uptrend',
    trendStrongDown: 'Strong Downtrend',
    trendMildDown: 'Mild Downtrend',
  },
  worldGold: {
    title: 'World Gold (XAU/USD) vs Vietnam SJC Comparison',
    live: 'Live',
    simulating: 'Simulating',
    reference: 'Reference',
    formulaNote: 'Standard conversion excl. tax/fees: 1 tael = 37.5g = 1.205653 troy oz',
    hideSimulator: 'Hide simulator',
    simulateRate: 'FX Simulator',
    worldSpot: 'World Gold (Spot)',
    usdVndRate: 'USD / VND Rate',
    convertedWorld: 'Converted World Price',
    premiumTitle: 'SJC — World Spread',
    xauInputLabel: 'XAU/USD Price ($/oz)',
    fxInputLabel: 'USD/VND Rate (VND)',
    resetDefault: 'Reset default',
  },
  priceTable: {
    title: 'Detailed Market Price Table',
    subtitle: 'Official buy and sell prices listed by leading Vietnam gold bullion brands',
    searchPlaceholder: 'Search gold type...',
    searchAria: 'Search by gold product name or brand',
    sortAria: 'Sort gold price table',
    sortDefault: 'Default',
    sortSellAsc: 'Sell Price: Low → High',
    sortSellDesc: 'Sell Price: High → Low',
    sortSpreadAsc: 'Lowest Spread',
    sortDeltaDesc: 'Top Gainers',
    allSources: 'All Brands',
    exportCsv: 'Export CSV',
    exportCsvTitle: 'Export visible price table to CSV file',
    emptyFilter: 'No gold prices match your current filter',
    setAlert: 'Set Alert',
    setAlertTitlePrefix: 'Set price alert for',
    headers: {
      goldType: 'Gold Product',
      brand: 'Brand',
      buyPrice: 'Buy Price',
      buyChange: 'Buy Change',
      sellPrice: 'Sell Price',
      sellChange: 'Sell Change',
      spread: 'Spread',
      updated: 'Updated',
      alert: 'Alert',
    },
    csvHeaders: [
      'Symbol',
      'Gold Product',
      'Brand',
      'Buy Price (M VND/tael)',
      'Buy Change',
      'Sell Price (M VND/tael)',
      'Sell Change',
      'Spread',
      'Updated At',
    ],
  },
  priceChart: {
    title: 'Gold Price Trend Chart',
    subtitle: 'Compare Buy and Sell price movements side-by-side over time',
    symbolAria: 'Select gold product for chart',
    days7: '7 Days',
    days30: '30 Days',
    loading: 'Loading historical price series...',
    errorLoad: 'Unable to load historical chart data',
    errorConnect: 'Cannot connect to server to load price chart',
    emptyData: 'Not enough historical data points for this product yet',
    sellLine: 'Sell Price',
    buyLine: 'Buy Price',
  },
  aiForecast: {
    title: 'AI Gold Price Trend Forecasting Model',
    badge: 'Quantitative Model',
    subtitle:
      "Applies Holt's Linear Exponential Smoothing time-series forecasting with RSI & SMA technical indicators for 3–7 day outlooks",
    symbolAria: 'Select gold product for AI forecast',
    daySuffix: 'Days',
    actionSignal: 'Action Signal',
    recAccumulate: 'SIGNAL: ACCUMULATE',
    recTakeProfit: 'SIGNAL: TAKE PROFIT',
    recNeutral: 'SIGNAL: HOLD / OBSERVE',
    loadingCalc: 'Calculating technical indicators...',
    rsiLabel: 'RSI Index (14 Days)',
    oversold: '0 (Oversold)',
    balanced: '50 (Neutral)',
    overbought: '100 (Overbought)',
    rsiLowDesc: 'Selling pressure is easing; higher probability of an upward reversal.',
    rsiHighDesc: 'Market momentum is overheated; watch for a near-term pullback.',
    rsiNormalDesc: 'Market is trading steadily within a balanced range.',
    smaTitle: 'Moving Averages (SMA)',
    volatilityLabel: 'Volatility:',
    smaShort: 'Short-term (SMA-7):',
    smaMedium: 'Medium-term (SMA-20):',
    goldenCrossDesc: 'SMA-7 is above SMA-20 (bullish Golden Cross signal).',
    accumulationDesc: 'SMA-7 is below SMA-20 (consolidation / base-testing phase).',
    loadingChart: "Computing Holt's Linear forecast series...",
    errorLoad: 'Unable to load quantitative forecast data',
    errorConnect: 'Cannot connect to server to compute AI forecast',
    retryCalc: 'Recalculate',
    tooltipForecast: 'Quantitative Forecast',
    tooltipActual: 'Actual',
    tooltipActualPrice: 'Actual price:',
    tooltipExpected: 'Expected:',
    tooltipBand95: '95% Interval:',
    legendConfidence: '95% Confidence Band',
    legendActual: 'Actual Sell Price',
    legendForecast: 'Forecast (Holt Linear)',
    disclaimer:
      "Holt's Linear Exponential Smoothing quantitative model (95% confidence interval). Reference only, not investment advice.",
    fullPredictionLink: '7/14/30D Forecast & MAE/RMSE →',
  },
  newsHub: {
    title: 'Gold Market News & Policy Hub',
    subtitle: 'Curated decrees, State Bank of Vietnam policy directives, and gold market analysis',
    searchPlaceholder: 'Search news, decrees...',
    searchAria: 'Search gold policy news',
    filterAria: 'Filter news by source',
    allSources: 'All Sources',
    totalPrefix: 'Total:',
    articlesSuffix: 'articles',
    empty: 'No articles match your current search or filter.',
    readOriginal: 'Read original article',
    categoryPolicy: 'Policy / Regulatory',
    categoryMarket: 'Market & Analysis',
    prevPage: 'Previous',
    nextPage: 'Next',
    sentimentTitle: 'AI News Sentiment Index',
    sentimentAll: 'All Sentiments',
    sentimentBullish: 'Bullish',
    sentimentBearish: 'Bearish',
    sentimentNeutral: 'Neutral',
    impactPrefix: 'Impact',
  },
  notifications: {
    ariaLabel: 'In-app notifications',
    title: 'Price alert notifications',
    headerTitle: 'Price Alert Notifications',
    unreadSuffix: 'unread',
    markAllRead: 'Mark all read',
    empty: 'No price alert notifications triggered yet.',
    openCenter: 'Open Smart Alerts Center',
    browserPushEnable: 'Enable browser notifications',
    browserPushEnabled: 'Browser notifications: Active',
    browserPushDenied: 'Browser notifications blocked (allow in site settings)',
    browserPushUnsupported: 'This browser does not support desktop notifications',
    browserPushTestTitle: 'GoldPulse — Browser Notifications Ready',
    browserPushTestBody: 'You will now receive instant Gold & Coffee price alerts on your screen.',
  },
  authModal: {
    loginTitle: 'Sign In to GoldPulse',
    registerTitle: 'Create New Account',
    loginTab: 'Sign In',
    registerTab: 'Create Account',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'John Nguyen',
    emailLabel: 'Email Address',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 6 characters',
    processing: 'Processing...',
    loginSubmit: 'Sign In Now',
    registerSubmit: 'Sign Up for Alerts',
    footerNote: 'By signing up, you can configure instant email & in-app gold price alerts.',
    fallbackError: 'Action failed. Please try again.',
    googleLoginBtn: 'Continue with Google',
    googleRegisterBtn: 'Sign up with Google',
    googleRedirecting: 'Redirecting to Google...',
    orContinueWithEmail: 'or continue with email',
    googleOidcBadge: 'OAuth 2.0 / OIDC',
    forgotPasswordLink: 'Forgot password?',
    forgotTitle: 'Reset Password',
    forgotDesc:
      'Enter your GoldPulse account email. We will send a one-time password reset link valid for 15 minutes.',
    forgotSubmit: 'Send Reset Link',
    forgotSuccessDefault:
      'If an account exists for that email, a password reset link has been sent to your inbox.',
    backToLogin: 'Back to Sign In',
    googleErrors: {
      google_not_configured:
        'Google Sign-In is not configured on the server yet (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env).',
      oauth_cancelled: 'You cancelled the Google sign-in process.',
      oauth_state_invalid: 'Google authentication session is invalid or expired. Please try again.',
      oauth_provider_error: 'Google returned an authentication error. Please try again later.',
      oauth_exchange_failed:
        'Unable to exchange authorization code with Google. Please verify OAuth settings or try again.',
      oauth_token_invalid: 'Unable to verify Google identity token (ID Token) signature.',
      oauth_email_unverified:
        'Your Google account email is not verified and cannot be used to sign in.',
      oauth_account_conflict: 'This email is already linked to a different Google account.',
      google_already_linked: 'This Google account is already linked to another GoldPulse account.',
      oauth_link_requires_login:
        'Please sign in to your GoldPulse account before linking Google.',
      oauth_server_error: 'A server error occurred during Google authentication. Please try again.',
    },
  },
  accountModal: {
    title: 'Account Settings',
    closeAria: 'Close account settings',
    displayNameLabel: 'Display Name',
    displayNamePlaceholder: 'John Nguyen',
    changePasswordTitle: 'Change Password (Optional)',
    setPasswordTitle: 'Set Local Password (Optional)',
    setPasswordHint:
      'You signed up with Google. You can optionally create a password to also sign in with email.',
    currentPasswordPlaceholder: 'Current password',
    newPasswordPlaceholder: 'New password (min 6 characters)',
    confirmPasswordPlaceholder: 'Confirm new password',
    saveChanges: 'Save Changes',
    errMissingPassword: 'Please enter both your current password and new password.',
    errMissingNewPassword: 'Please enter the new password you want to set.',
    errShortPassword: 'New password must be at least 6 characters long.',
    errMismatchPassword: 'Password confirmation does not match.',
    errUpdateFailed: 'Unable to update account settings.',
    successProfileAndPassword: 'Profile and password updated successfully!',
    successPasswordSet: 'Profile updated and local password set successfully!',
    successProfileOnly: 'Display name updated successfully!',
    googleSectionTitle: 'Google Connection (OAuth 2.0 / OIDC)',
    googleConnectedBadge: 'Google Connected',
    googleConnectedDesc: 'Your account is ready for one-click Sign in with Google.',
    googleNotConnectedDesc: 'Link your Google account for faster and safer sign-in.',
    googleConnectBtn: 'Connect Google Account',
    googleConnecting: 'Connecting to Google...',
    googleLinkedSuccess: 'Google account linked successfully!',
    googleUnlinkBtn: 'Unlink',
    googleUnlinking: 'Unlinking...',
    googleUnlinkSuccess: 'Google account unlinked successfully!',
    googleUnlinkNeedPass: 'Set a local password before unlinking your Google account.',
    notifySectionTitle: 'Instant Alert Channels (Telegram & Daily Digest)',
    telegramChatIdLabel: 'Telegram Chat ID',
    telegramChatIdPlaceholder: 'e.g. 123456789 (via @userinfobot)',
    telegramChatIdHint: 'Open Telegram, message @userinfobot to get your numeric ID, and start the bot.',
    telegramEnableLabel: 'Enable instant Telegram price alerts',
    telegramTestBtn: 'Send Test',
    telegramTesting: 'Sending...',
    telegramTestFailed: 'Unable to send Telegram test message.',
    telegramOpenBotBtn: 'Open @{bot} (/start)',
    telegramBotLiveBadge: 'Bot Live',
    telegramBotSimBadge: 'Simulator Mode',
    telegramQuickConnectBtn: '1. One-click Connect @{bot}',
    telegramOpeningBot: 'Creating link...',
    telegramSyncBtn: '2. Pressed Start — Sync Now',
    telegramSyncing: 'Syncing...',
    telegramQuickConnectHint:
      'Click (1), press Start in Telegram, then click (2) to auto-fill your Chat ID and enable alerts.',
    dailyDigestLabel: 'Daily Market Digest (08:30 & 17:00 ICT)',
    dailyDigestDesc: 'Receive morning & evening summaries of SJC Gold, XAU/USD, and Vietnam Coffee.',
  },
  resetPassword: {
    pageTitle: 'Reset Password',
    pageSubtitle: 'Create a strong new password for your GoldPulse account.',
    verifyingToken: 'Verifying password reset link...',
    accountPrefix: 'Account:',
    newPasswordLabel: 'New Password',
    confirmPasswordLabel: 'Confirm New Password',
    submitBtn: 'Confirm Password Reset',
    submitting: 'Updating...',
    errShortPassword: 'New password must be at least 6 characters long.',
    errMismatch: 'Password confirmation does not match.',
    errFailed: 'Unable to reset password. Please try again.',
    successTitle: 'Password reset successful!',
    successDesc: 'You can return to GoldPulse and sign in with your new password now.',
    invalidTitle: 'Invalid or expired reset link',
    backToDashboard: 'Back to GoldPulse Dashboard',
  },
  priceAlertModal: {
    title: 'Gold Price Movement Alerts',
    subtitle: 'Receive instant email notifications when prices reach your target threshold',
    loginRequiredTitle: 'Sign in to receive price alerts',
    loginRequiredDesc:
      'Sign in or register a GoldPulse account to configure automated gold price alerts delivered to your inbox.',
    loginRequiredBtn: 'Sign In / Sign Up Now',
    createTitle: 'Create New Alert',
    productLabel: 'Gold Product',
    conditionLabel: 'Trigger Condition',
    condAbove: 'Rises to or above (≥)',
    condBelow: 'Drops to or below (≤)',
    priceLabel: 'Target Price (M VND)',
    pricePlaceholder: 'e.g. 85.50',
    currentPricePrefix: 'Current price of',
    activateBtn: 'Activate Alert',
    yourAlertsTitle: 'Your Alerts',
    sentTo: 'Sent to:',
    loadingAlerts: 'Loading your alerts...',
    emptyAlerts: 'You have no price alerts yet. Create one using the form above.',
    currentSellLabel: 'Current sell price:',
    currentBuyLabel: 'Current buy price:',
    lastSentLabel: 'Last triggered:',
    active: 'Active',
    paused: 'Paused',
    deleteTitle: 'Delete this alert',
    openFullManager: 'Open Full Manager (% Alerts, Edit & History) →',
    errInvalidPrice: 'Please enter a valid target price (> 0)',
    errCreate: 'Unable to create alert',
    errLoad: 'Unable to load alerts list',
    errLoadConn: 'Connection error while loading alerts',
    errDelete: 'Unable to delete alert',
    errDeleteConn: 'Connection error while deleting alert',
    errToggle: 'Unable to update alert status',
    errToggleConn: 'Connection error while updating alert status',
    successCreated: 'Price alert created successfully!',
  },
  chatbox: {
    ariaSection: 'GoldPulse AI Financial Assistant',
    title: 'GoldPulse AI Assistant',
    liveDataBadge: 'Live Data',
    subtitle: 'Gold SJC/XAU, Vietnam Coffee/ICE & Portfolio P&L',
    subtitleAll: 'Gold SJC/XAU, Vietnam Coffee/ICE & Portfolio P&L',
    subtitleGold: 'Ask about SJC/DOJI/PNJ prices, XAU/USD, forecasts & SBV',
    subtitleCoffee: 'Central Highlands coffee (VND/kg), Robusta/Arabica & AI',
    scopeLabel: 'Market:',
    scopeAria: 'Select market scope',
    scopeAll: 'All',
    scopeGold: 'Gold',
    scopeCoffee: 'Coffee',
    openAlertTitle: 'Open Price Alerts',
    clearHistoryTitle: 'Clear this session chat history',
    closeTitle: 'Close assistant (Esc)',
    aiModeLabel: 'AI Mode:',
    aiModeAria: 'Select AI model mode',
    deepMode: 'Deep',
    deepModeTitle: 'Prioritize Gemini 2.5 Pro — deepest quantitative analysis',
    balancedMode: 'Balanced',
    balancedModeTitle: 'Prioritize Gemini 2.5 Flash — fast, balanced replies',
    greetingTitle: 'Hello! How can I assist you today?',
    greetingBody:
      'I connect directly to live Gold (SJC, DOJI, PNJ, XAU/USD), Coffee (Central Highlands VND/kg, London Robusta, NY Arabica), AI Prediction, news, and your Portfolio on GoldPulse.',
    greetingBodyAll:
      'I connect directly to both Gold (SJC/DOJI/PNJ, XAU/USD) and Coffee (Central Highlands VND/kg, ICE Robusta/Arabica), plus AI Prediction and your live Portfolio P&L.',
    greetingBodyGold:
      "I connect directly to live SJC, DOJI, PNJ prices, XAU/USD conversion, Holt's Linear / RSI forecasts, and SBV policy news on GoldPulse.",
    greetingBodyCoffee:
      'I connect directly to Central Highlands coffee prices (Dak Lak, Dak Nong, Gia Lai, Lam Dong in VND/kg), ICE Robusta/Arabica, AI forecasts, and coffee industry news.',
    quickPromptsTitle: 'Quick Suggested Questions',
    quickPrompts: [
      'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
      'Giá vàng SJC và PNJ hôm nay thế nào?',
      'Giá cà phê Đắk Lắk và Robusta London hôm nay?',
      'Danh mục tài sản của tôi đang lãi hay lỗ?',
    ],
    quickPromptsAll: [
      'Mô phỏng danh mục nếu vàng giảm 5% và cà phê tăng 10%',
      'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
      'So sánh biến động 30 ngày giữa giá vàng SJC và cà phê Tây Nguyên',
      'Danh mục tài sản của tôi đang lãi hay lỗ?',
    ],
    quickPromptsGold: [
      'Giá vàng hôm nay thế nào?',
      'Đặt cảnh báo giá vàng SJC dưới 85 triệu',
      'Lịch sử giá vàng SJC 90 ngày qua thế nào?',
      'Dự báo giá vàng SJC 14 ngày tới',
    ],
    quickPromptsCoffee: [
      'So sánh giá cà phê các tỉnh Tây Nguyên hôm nay',
      'Dự báo giá cà phê Đắk Lắk 14 ngày tới',
      'Đặt cảnh báo cà phê Đắk Lắk tăng 3%',
      'Giá cà phê Robusta London và Arabica New York quy đổi VNĐ/kg?',
    ],
    analyzing: 'Analyzing market data...',
    placeholder: 'Ask about Gold, Vietnam Coffee, Portfolio P&L...',
    placeholderAll: 'Compare Gold & Coffee, check Portfolio P&L, AI forecasts...',
    placeholderGold: 'Ask about SJC price, XAU/USD spread, AI forecast...',
    placeholderCoffee: 'Ask about Dak Lak coffee, Robusta London, AI forecast...',
    inputAria: 'Enter your question for GoldPulse AI Assistant',
    sendAria: 'Send question',
    sendTitle: 'Send question (Enter)',
    disclaimer:
      'Information is for reference from GoldPulse data only and is not financial investment advice.',
    updatedPrefix: 'Updated',
    collapseBtn: 'Minimize',
    openBtn: 'AI Assistant',
    openAria: 'Open GoldPulse AI Assistant',
    closeAria: 'Close GoldPulse AI Assistant',
    errMaxLengthPrefix: 'Maximum question length is',
    errMaxLengthSuffix: 'characters.',
    errNoReply: 'Could not get a response from the AI assistant. Please try again.',
    errConnection: 'Lost connection to GoldPulse server. Please check your network and try again.',
    syncedBadge: 'Synced',
    toolsUsedLabel: 'AI Tools Executed',
    alertDraftTitle: 'Proposed Price Alert (1-Click)',
    alertConfirmBtn: 'Confirm & Create Alert',
    alertConfirmingBtn: 'Creating...',
    alertConfirmedBadge: 'Price alert activated',
    alertViewAllLink: 'Manage in /alerts',
    alertLoginHint: 'Please sign in to your GoldPulse account to activate this alert.',
    scanImageTitle: 'Scan gold receipt or coffee weigh-ticket with AI Vision',
    scanningImageStatus: 'Scanning receipt / weigh-ticket with AI Vision...',
  },
  analytics: {
    badge: 'Advanced Gold Market Analytics',
    title: 'In-Depth Vietnam Gold Market Analytics',
    subtitle:
      'Explore long-term price history, compare major brands (SJC, DOJI, PNJ, BTMC), benchmark against XAU/USD, and detect anomalies via Z-score.',
    openPredictionBtn: 'Open AI Prediction Lab (7/14/30D)',
    sec1Title: '2.1. Gold Price History & Range Statistics',
    sec1Subtitle:
      'Analyze buy/sell prices, period highs & lows, averages, and percentage changes across timeframes',
    sec1SymbolAria: 'Select gold product for historical analysis',
    ranges: {
      '7d': '7 Days',
      '30d': '30 Days',
      '90d': '90 Days',
      '6m': '6 Months',
      '1y': '1 Year',
    },
    partialNoticeTitle: 'Real Data Notice:',
    partialNoticePart1: 'You selected a',
    partialNoticeDays: 'days window',
    partialNoticePart2: ', while the GoldPulse database currently holds',
    partialNoticeSessions: 'actual daily sessions',
    partialNoticePart3: 'for',
    partialNoticePart4:
      'The platform never fabricates synthetic history; charts automatically expand as the crawler accumulates real data.',
    kpiLatestBuy: 'Latest Buy',
    kpiLatestSell: 'Latest Sell',
    kpiHighest: 'Period High',
    kpiLowest: 'Period Low',
    kpiAverage: 'Period Average',
    kpiChangePct: 'Period Change (%)',
    loadingHistory: 'Loading historical price series...',
    noHistoryPrefix: 'No real historical records found for',
    noHistorySuffix: 'in the database yet.',
    sec2Title: '2.2. Multi-Brand Gold Price Comparison',
    sec2Subtitle:
      'Side-by-side buy, sell, bid-ask spread comparison and overlaid multi-brand trend chart',
    missingBrandsPrefix: 'No live database records yet for:',
    missingBrandsSuffix:
      '(run the Crawler in Admin Console to collect latest feeds from BTMC/SJC/DOJI/PNJ).',
    compareHeaders: {
      brand: 'Brand',
      product: 'Product',
      buyPrice: 'Buy Price',
      sellPrice: 'Sell Price',
      spread: 'Spread',
      sellChange: 'Sell Change',
    },
    noCompareData: 'No comparison data available for the selected brands.',
    loadingCompare: 'Syncing multi-brand overlay chart...',
    formulaTitle: 'Conversion Formula & Transparent Assumptions',
    formulaBody:
      'Converted Price (M VND/tael) = (XAU/USD × 1.205653 troy oz/tael × USD/VND Rate) ÷ 1,000,000. Units: 1 Vietnam tael = 37.5g; 1 troy ounce = 31.1034768g.',
    formulaNote:
      'Note: Converted figures exclude import duties, VAT, shipping insurance, SJC bullion minting costs, and domestic supply-demand premiums.',
    sec4Title: '2.4. Market Insights & Anomaly Detection',
    perfDaily: 'Daily Change (1 Session)',
    perfWeekly: 'Weekly Change (7 Sessions)',
    perfMonthly: 'Monthly Change (30 Sessions)',
    insufficientData: 'Insufficient data',
    spreadStatsTitle: 'Buy–Sell Spread Statistics',
    currentSpread: 'Current Spread',
    avgSpread30d: '30-Day Average',
    narrowestSpread: 'Narrowest market spread:',
    widestSpread: 'Widest market spread:',
    anomaliesTitle: 'Abnormal Volatility Detection (Z-Score ≥ 1.8)',
    noAnomalies:
      'No statistically abnormal price sessions detected above threshold in the last 30 days.',
  },
  prediction: {
    badge: 'AI Gold Price Prediction Engine',
    title: 'Quantitative Gold Forecast & Walk-Forward Validation',
    subtitle:
      'Independent time-series engine covering SJC, DOJI, PNJ, BTMC, and XAU/USD across 7 / 14 / 30-day horizons with 95% confidence bands and Walk-Forward metrics (MAE, RMSE, MAPE).',
    symbolAria: 'Select product for AI prediction',
    daySuffix: 'Days',
    trendUp: 'UPTREND',
    trendDown: 'DOWNTREND',
    trendSideways: 'SIDEWAYS / CONSOLIDATION',
    cardTrendPrefix: 'Forecast Trend',
    cardEndPrice: 'Projected Horizon Price',
    currentLabel: 'Current:',
    cardExpectedChange: 'Projected Change (%)',
    cardUncertainty: 'Uncertainty',
    signalLabel: 'Signal:',
    chartTitlePrefix: 'Actual Price vs',
    chartTitleDays: '-Day Forecast',
    chartSubtitle:
      'Solid amber line: Actual price · Dashed purple line + shaded band: AI forecast & 95% uncertainty interval',
    unitLabel: 'Unit:',
    loadingChart: 'Running forecast model & Walk-Forward backtest...',
    tooltipForecast: 'Forecast',
    tooltipDemo: 'Demo',
    tooltipActual: 'Actual',
    tooltipActualPrice: 'Actual price:',
    tooltipForecastPrice: 'Forecast:',
    tooltipRange95: '95% Range:',
    legendConfidence: '95% Forecast Band',
    legendDemo: 'Reference Series (DEMO)',
    legendActual: 'Actual Price',
    legendForecastPrefix: '',
    legendForecastSuffix: '-Day Forecast',
    validationTitle: 'Model Quality Validation (Walk-Forward Backtest)',
    verifiedPrefix: 'Validated on',
    verifiedSuffix: 'sessions',
    unverifiedLabel: 'Insufficient independent validation samples',
    maeLabel: 'MAE (Mean Absolute Error)',
    rmseLabel: 'RMSE (Root Mean Squared Error)',
    mapeLabel: 'MAPE (Mean Absolute Percentage Error)',
    unavailable: 'Unavailable',
    whyTitle: 'Why does the model forecast this trend?',
    driversTitle: 'Key Market Drivers',
    risksTitle: 'Risks & Disclaimer',
    analyticsLink: 'View historical analytics & brand comparison at /analytics →',
    errLoad: 'Unable to load AI prediction.',
    errConnect: 'Lost connection to server while loading AI prediction.',
    featureTitle: 'Explainable AI Feature Importance',
    featureSubtitle: 'Contribution breakdown across Auto-Tuned Time-Series, World Macro, Technicals, and News Sentiment',
    auditTitle: 'Real-World Prediction Audit Log',
    auditSubtitle: 'Daily forecast snapshots automatically scored against realized market prices at horizon maturity',
    auditAccuracy: 'Directional Accuracy',
    auditAvgApe: 'Avg Realized Error (APE)',
    auditEmpty: 'No audit snapshots recorded yet for this symbol. Daily predictions are logged automatically.',
    auditPending: 'Pending maturity',
    auditHit: 'Hit',
    auditMiss: 'Miss',
  },
  alertsPage: {
    badge: 'Smart Gold Price Alert System',
    title: 'Smart Gold Price Alert Center',
    subtitle:
      'Configure target price thresholds or percentage (%) movement alerts for SJC, DOJI, PNJ, and BTMC. Automated In-App & Email delivery with 120-minute anti-spam cooldown.',
    loginTitle: 'Sign in to manage smart alerts',
    loginDesc:
      'Click Sign In or Sign Up at the top right to create, edit alerts, and receive automated In-App + Email notifications.',
    createTitle: 'Create New Alert Rule',
    brandLabel: 'Brand',
    allBrands: 'All Brands',
    productLabel: 'Gold Product',
    conditionLabel: 'Alert Condition',
    condAbove: 'Sell Price ≥ Target',
    condBelow: 'Buy Price ≤ Target',
    condPctUp: 'Price Increase ≥ Percent (%)',
    condPctDown: 'Price Drop ≥ Percent (%)',
    condShortAbove: '≥ Sell',
    condShortBelow: '≤ Buy',
    condShortPctUp: '↑ Up %',
    condShortPctDown: '↓ Down %',
    percentThresholdLabel: 'Threshold Change (%)',
    targetPriceLabel: 'Target Price (M VND/tael)',
    currentMarketPrice: 'Current market price',
    createBtn: 'Create Alert',
    listTitle: 'Alert Rules List',
    recipientEmail: 'Recipient email:',
    loadingAlerts: 'Loading your alerts...',
    emptyAlerts: 'You have not configured any alert rules yet.',
    baselineLabel: 'base',
    lastTriggered: 'Last triggered:',
    active: 'Active',
    paused: 'Paused',
    editTitle: 'Edit alert',
    deleteTitle: 'Delete alert',
    inAppTitle: 'In-App Notifications',
    unreadSuffix: 'unread',
    markAllRead: 'Mark all read',
    emptyInApp: 'No in-app notifications yet.',
    historyTitle: 'Triggered Alert History',
    emptyHistory: 'No alerts have been triggered yet.',
    defaultTriggeredMsg: 'Alert triggered',
    errLoad: 'Connection error while loading alerts.',
    errCreate: 'Unable to create alert.',
    errUpdate: 'Unable to update alert.',
    successCreate: 'Smart alert rule created successfully!',
    successUpdate: 'Alert rule updated.',
    channelLabel: 'Notification Channel',
    channelEmail: 'Email',
    channelTelegram: 'Telegram',
    channelBoth: 'Email + Telegram',
    channelNeedTelegram: 'Configure your Telegram Chat ID in Account Settings (top-right) to enable Telegram.',
    instantChannelsTitle: 'Instant Notification Channels',
    telegramConnectedStatus: 'Telegram: Connected',
    telegramNotConnectedStatus: 'Telegram: No Chat ID yet (open Account Settings)',
    digestActiveStatus: 'Daily Digest 08:30 & 17:00: Active',
    digestOffStatus: 'Daily Digest: Off',
    browserPushTestBtn: 'Test Notification',
  },
  admin: {
    verifying: 'Verifying Administrator credentials...',
    gateTitle: 'System Administration Area',
    gateDesc:
      'This area requires an ADMIN role account to access and manage crawler services, price alerts, and database operations.',
    gateLoginBtn: 'Sign In as Administrator',
    gateBackHome: 'Back to GoldPulse Home',
    subtitle: 'Operations Monitoring & Automation Control',
    viewUserDashboard: 'User Dashboard',
    refreshData: 'Refresh data',
    kpiUsers: 'System Users',
    kpiUsersSub: 'Registered GoldPulse accounts',
    kpiAlerts: 'Price Alert Rules',
    kpiAlertsTotal: 'total',
    kpiAlertsSub: 'Active 24/7 monitoring',
    kpiCrawls: 'Crawl Sessions',
    kpiCrawlsSuccess: 'Succeeded:',
    kpiCrawlsRuns: 'runs',
    kpiEmails: 'Alert Emails Sent',
    kpiEmailsSub: 'Market threshold notifications',
    crawlerCenterTitle: 'Manual Crawler Operations Center',
    crawlerCenterSub:
      'Trigger data collection or price alert scans immediately without waiting for scheduled cron jobs',
    crawlPricesBadge: 'Market Gold Prices',
    crawlPricesTitle: 'Crawl Gold Prices Now',
    crawlPricesDesc: 'Fetch SJC, DOJI, PNJ prices & automatically evaluate alerts',
    crawlNewsBadge: 'News & Policy',
    crawlNewsTitle: 'Crawl News Now',
    crawlNewsDesc: 'Collect regulatory releases from SBV & CafeF',
    checkAlertsBadge: 'Alert Engine',
    checkAlertsTitle: 'Scan Alert Thresholds',
    checkAlertsDesc: 'Match all user alert rules and dispatch emails when hit',
    tabCrawls: 'Crawl Logs',
    tabAlerts: 'Alert Rules',
    tabAlertLogs: 'Email Logs',
    tabUsers: 'Users',
    searchPlaceholder: 'Search...',
    totalRecords: 'records',
    crawlsHeaders: {
      status: 'Status',
      source: 'Data Source',
      items: 'Items Saved',
      errorDetail: 'Error Detail',
      time: 'Timestamp',
    },
    emptyCrawls: 'No crawl logs recorded yet',
    itemsUnit: 'items',
    viewErrorTitle: 'View error details',
    alertsHeaders: {
      user: 'User',
      product: 'Product',
      condition: 'Condition',
      threshold: 'Target Price',
      status: 'Status',
      lastSent: 'Last Triggered',
      actions: 'Actions',
    },
    emptyAlerts: 'No alert rules created yet',
    aboveShort: '≥ Above',
    belowShort: '≤ Below',
    active: 'Active',
    paused: 'Paused',
    notTriggered: 'Not triggered',
    turnOff: 'Pause',
    turnOn: 'Enable',
    deleteAlertTitle: 'Delete alert rule',
    alertLogsHeaders: {
      status: 'Status',
      recipient: 'Recipient',
      product: 'Product',
      triggerPrice: 'Trigger Price',
      note: 'Note',
      time: 'Timestamp',
    },
    emptyAlertLogs: 'No alert email logs recorded yet',
    usersHeaders: {
      name: 'Full Name',
      email: 'Email Address',
      role: 'Role',
      alertsCount: 'Alerts',
      joined: 'Joined Date',
      permission: 'Permissions',
    },
    emptyUsers: 'No users found',
    cannotDemoteSelf: 'You cannot demote your own account',
    switchRoleTitle: 'Toggle user role',
    demoteUser: 'Set USER',
    promoteAdmin: 'Promote ADMIN',
    errorModalPrefix: 'Crawl Error Details —',
    msgCrawlSuccessPrefix: 'Successfully collected',
    msgCrawlPricesUnit: 'gold price items!',
    msgCrawlCoffeeUnit: 'coffee price items!',
    msgCrawlNewsUnit: 'news articles!',
    crawlCoffeeBadge: 'Coffee',
    crawlCoffeeTitle: 'Crawl Coffee Prices',
    crawlCoffeeDesc: 'Collect Central Highlands prices & London/NY coffee futures',
    msgCrawlFailed: 'Crawl failed. Please try again.',
    msgCrawlConnErr: 'Connection error while triggering crawler.',
    msgAlertCheckFailed: 'Alert scan failed.',
    msgAlertCheckConnErr: 'Connection error while scanning alerts.',
    msgRoleChangedPrefix: 'Updated role for',
    msgRoleChangedTo: 'to',
    msgRoleFailed: 'Unable to update user role.',
    msgRoleConnErr: 'Connection error while updating user role.',
    msgAlertToggledOn: 'Enabled alert',
    msgAlertToggledOff: 'Paused alert',
    msgAlertToggleFailed: 'Unable to update alert status.',
    msgAlertToggleConnErr: 'Connection error while updating alert.',
    msgAlertDeleted: 'Deleted alert',
    msgAlertDeleteFailed: 'Unable to delete alert.',
    msgAlertDeleteConnErr: 'Connection error while deleting alert.',
  },
  errorPage: {
    title: 'Something went wrong while loading data',
    desc: 'The platform encountered a temporary interruption while querying gold market prices. Please try again shortly.',
    retry: 'Try Again',
    home: 'Back to Home',
  },
  notFound: {
    code: 'Error 404',
    title: 'Page Not Found',
    desc: 'The page you requested does not exist or has been moved. Return to the GoldPulse live gold market dashboard.',
    backHome: 'Back to Home',
  },
  coffee: {
    pageBadge: 'Vietnam & Global Coffee Market',
    pageTitle: 'Central Highlands & ICE London / New York Coffee Prices',
    pageSubtitle:
      'Track Robusta green bean farmgate prices across Dak Lak, Dak Nong, Gia Lai, and Lam Dong alongside ICE London/NY futures converted to VND/kg and AI forecasts.',
    latestSession: 'Latest market update',
    refresh: 'Refresh',
    refreshing: 'Refreshing...',
    setAlertBtn: 'Coffee Alert',
    aiPredictionCta: 'Coffee AI Prediction',
    analyticsCta: 'Deep Analytics',
    kpiVnAvg: 'Central Highlands Avg',
    kpiRobusta: 'Robusta London (ICE)',
    kpiArabica: 'Arabica New York (ICE)',
    kpiDiff: 'Domestic – World Basis',
    kpiDiffSub: 'Central Highlands vs converted London Robusta',
    vsPrevious: 'vs previous session',
    worldTitle: 'Global Coffee Futures (ICE) ↔ Vietnam Conversion',
    worldLive: 'Live',
    worldReference: 'DB / Offline Reference',
    worldSimulating: 'Simulating',
    worldFormulaNote:
      'Robusta VND/kg = (USD/MT × USD/VND) ÷ 1,000 · Arabica VND/kg = (USc/lb ÷ 100) × 2.20462 × USD/VND',
    simulateBtn: 'Simulate FX',
    hideSimulatorBtn: 'Hide simulator',
    resetDefault: 'Reset default',
    robustaConverted: 'Converted London Robusta',
    arabicaConverted: 'Converted NY Arabica',
    domesticVsLondon: 'Vietnam vs London Basis',
    usdVndRate: 'USD/VND Rate',
    robustaInputLabel: 'Robusta London (USD/MT)',
    arabicaInputLabel: 'Arabica NY (USc/lb)',
    fxInputLabel: 'USD/VND FX Rate',
    chartTitle: 'Coffee Price Trend Chart',
    chartSubtitle: 'Select a Central Highlands province or global futures exchange to inspect historical trends',
    chartError: 'Unable to load coffee price history',
    chartEmpty: 'No historical coffee price points available for this symbol',
    tableTitle: 'Detailed Coffee Market Prices',
    tableSubtitle: 'Central Highlands Robusta farmgate quotes and global ICE Robusta / Arabica futures',
    searchPlaceholder: 'Search province, exchange, bean type...',
    filterAll: 'All',
    filterDomestic: 'Central Highlands',
    filterInternational: 'Global (ICE)',
    sortDefault: 'Sort: Default',
    sortPriceDesc: 'Price high → low',
    sortPriceAsc: 'Price low → high',
    sortDeltaDesc: 'Biggest gainers',
    exportCsv: 'Export CSV',
    colProduct: 'Product / Region',
    colRegion: 'Region / Exchange',
    colType: 'Type',
    colPrice: 'Price',
    colChange: 'Change',
    colUpdated: 'Updated',
    colAction: 'Alert',
    emptyFilter: 'No coffee symbols match the current filter.',
    newsTitle: 'Coffee Market News & Supply Intelligence',
    newsSubtitle: 'Track Central Highlands harvest, Brazil weather, ICE certified stocks, and Vietnam coffee exports',
    marketSwitchGold: 'Gold Market',
    marketSwitchCoffee: 'Coffee Market',
  },
  portfolio: {
    badge: 'Multi-Asset Portfolio & Smart Converter',
    title: 'Gold & Coffee Portfolio Tracker & Unit Converter',
    subtitle:
      'Track live valuation and unrealized P&L for Gold (valued at dealer Buy price) and Coffee (Vietnam & ICE futures), plus instant commodity unit conversions.',
    tabHoldings: 'Portfolio & P&L',
    tabConverter: 'Quick Converter',
    quickConverterBtn: 'Quick Converter',
    guestBannerTitle: 'Guest Preview Mode (saved in browser)',
    guestBannerDesc:
      'Try adding holdings and tracking live P&L immediately. Sign in to sync permanently to the database and let the AI Assistant analyze your portfolio.',
    syncGuestBtn: 'Sync guest holdings to account',
    syncingBtn: 'Syncing...',
    kpiTotalValue: 'Total Market Value',
    kpiTotalCost: 'Total Cost Basis',
    kpiTotalPnl: 'Unrealized P&L',
    kpiAllocation: 'Gold / Coffee Split',
    goldValuationNote:
      'Note: Gold holdings are valued at dealer Buy price (realizable cash value net of spread). Global futures are converted at live USD/VND.',
    addFormTitle: 'Add new holding lot',
    assetTypeLabel: 'Market',
    symbolLabel: 'Product / Region',
    quantityLabel: 'Quantity',
    unitLabel: 'Input unit',
    avgBuyPriceLabel: 'Buy price',
    boughtDateLabel: 'Purchase date',
    noteLabel: 'Note (optional)',
    notePlaceholder: 'e.g. Monthly gold bar lot, Dak Lak harvest batch...',
    addBtn: 'Add to portfolio',
    scanBtn: 'Scan Receipt / Weigh-Ticket (AI Vision)',
    scanningBtn: 'Scanning...',
    scanDemoGold: 'Sample Gold Receipt',
    scanDemoCoffee: 'Sample Coffee Ticket',
    scanSuccessPrefix: 'Auto-filled by AI OCR',
    listTitle: 'Portfolio holdings list',
    filterAll: 'All',
    emptyTitle: 'No holdings in your portfolio yet',
    emptyDesc: 'Add your first Gold or Coffee lot above to monitor real-time valuation and unrealized P&L.',
    colAsset: 'Asset',
    colQuantity: 'Quantity',
    colAvgBuy: 'Avg Cost',
    colCurrentVal: 'Current Value',
    colPnl: 'P&L',
    colAllocation: 'Weight',
    colActions: 'Actions',
    converterTitle: 'Smart Gold & Coffee Unit Converter',
    converterSubtitle:
      'Convert instantly across tael, chi, gram, troy oz (Gold) and kg, quintal, MT, 60kg bag, lb (Coffee) using live market quotes.',
    converterGoldTab: 'Gold Converter',
    converterCoffeeTab: 'Coffee Converter',
    amountInputLabel: 'Weight to convert',
    impurityLabel: 'Moisture / impurity deduction (%)',
    cleanWeightLabel: 'Net clean bean weight',
    shopBuyEstimate: 'Estimated cash if selling to dealer (Buy price)',
    shopSellEstimate: 'Estimated cost to buy from dealer (Sell price)',
    spreadEstimate: 'Dealer buy – sell spread',
    coffeeTotalEstimate: 'Estimated coffee batch value',
    equivalentsTitle: 'Equivalent weights across standard units',
  },
};

export const TRANSLATIONS: Record<Locale, Translations> = {
  vi: viTranslations,
  en: enTranslations,
};

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale] ?? viTranslations;
}
