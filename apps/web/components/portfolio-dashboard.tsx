'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import type {
  AssetType,
  CoffeePriceItem,
  CoffeeWeightInputUnit,
  GoldPriceItem,
  GoldWeightInputUnit,
  PortfolioSummary,
  ScannedReceiptDraft,
  ScanReceiptResponse,
  UserSession,
} from '@goldpulse/types';
import {
  convertCoffeeWeight,
  convertGoldWeight,
  evaluatePortfolioHoldings,
  getBaseQuantityUnitForSymbol,
  getQuantityUnitLabel,
  RawHoldingRecord,
} from '@/lib/portfolio-math';
import {
  getPriceUnitForSymbol,
  getSymbolLabel,
} from '@/lib/market-constants';
import {
  formatDateOnlyLocalized,
  formatPriceByUnit,
  getShortUnitLabel,
} from '@/lib/formatters';
import { SiteNavbar } from './site-navbar';
import { CommodityConverter } from './commodity-converter';
import { usePreferences } from './preferences-provider';
import {
  Wallet,
  Calculator,
  Plus,
  Trash2,
  Coins,
  Coffee,
  TrendingUp,
  TrendingDown,
  Info,
  CloudUpload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  PieChart as PieChartIcon,
  Camera,
  Sparkles,
} from 'lucide-react';

const GUEST_PORTFOLIO_KEY = 'goldpulse_guest_portfolio_v1';

interface PortfolioDashboardProps {
  goldPrices: GoldPriceItem[];
  coffeePrices: CoffeePriceItem[];
  usdVndRate: number;
  initialTab?: 'holdings' | 'converter';
}

function formatVndFull(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function loadGuestHoldings(): RawHoldingRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_PORTFOLIO_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RawHoldingRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.symbol === 'string' &&
        typeof item.quantity === 'number' &&
        typeof item.avgBuyPrice === 'number'
    );
  } catch {
    return [];
  }
}

function saveGuestHoldings(items: RawHoldingRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_PORTFOLIO_KEY, JSON.stringify(items));
  } catch {
    // Bỏ qua lỗi quota localStorage
  }
}

export function PortfolioDashboard({
  goldPrices,
  coffeePrices,
  usdVndRate,
  initialTab = 'holdings',
}: PortfolioDashboardProps) {
  const { t, locale, isDark } = usePreferences();
  const [activeTab, setActiveTab] = useState<'holdings' | 'converter'>(initialTab);
  const [user, setUser] = useState<UserSession | null>(null);
  const [serverSummary, setServerSummary] = useState<PortfolioSummary | null>(null);
  const [guestHoldings, setGuestHoldings] = useState<RawHoldingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [listFilter, setListFilter] = useState<'ALL' | 'GOLD' | 'COFFEE'>('ALL');

  // Add form state
  const [formAsset, setFormAsset] = useState<AssetType>('GOLD');
  const [formSymbol, setFormSymbol] = useState<string>(goldPrices[0]?.symbol || 'SJC_1L');
  const [formQty, setFormQty] = useState<string>('1');
  const [formGoldUnit, setFormGoldUnit] = useState<GoldWeightInputUnit>('TAEL');
  const [formCoffeeUnit, setFormCoffeeUnit] = useState<CoffeeWeightInputUnit>('KG');
  const [formAvgBuyPrice, setFormAvgBuyPrice] = useState<string>(
    String(goldPrices[0]?.sellPrice ?? 88.5)
  );
  const [formBoughtAt, setFormBoughtAt] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [formNote, setFormNote] = useState<string>('');
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [scanPreview, setScanPreview] = useState<ScannedReceiptDraft | null>(null);
  const receiptInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setGuestHoldings(loadGuestHoldings());
  }, []);

  const fetchServerPortfolio = useCallback(async () => {
    if (!user) {
      setServerSummary(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/portfolio', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success && json.summary) {
        setServerSummary(json.summary);
      } else {
        setError(json.error || 'Không thể tải danh mục');
      }
    } catch {
      setError('Lỗi kết nối máy chủ khi tải danh mục');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchServerPortfolio();
  }, [fetchServerPortfolio]);

  // Đồng bộ symbol & giá gợi ý khi đổi thị trường trong form
  const handleAssetChange = (next: AssetType) => {
    setFormAsset(next);
    if (next === 'GOLD') {
      const first = goldPrices[0];
      setFormSymbol(first?.symbol || 'SJC_1L');
      setFormGoldUnit('TAEL');
      setFormQty('1');
      setFormAvgBuyPrice(String(first?.sellPrice ?? 88.5));
    } else {
      const first = coffeePrices[0];
      setFormSymbol(first?.symbol || 'COFFEE_DAK_LAK');
      setFormCoffeeUnit(first?.unit === 'USD_PER_TON' ? 'TON' : first?.unit === 'USC_PER_LB' ? 'LB' : 'KG');
      setFormQty(first?.unit === 'VND_PER_KG' ? '500' : '1');
      setFormAvgBuyPrice(String(first?.price ?? 122000));
    }
  };

  const handleSymbolChange = (nextSym: string) => {
    setFormSymbol(nextSym);
    if (formAsset === 'GOLD') {
      const found = goldPrices.find((g) => g.symbol === nextSym);
      if (found) setFormAvgBuyPrice(String(found.sellPrice));
    } else {
      const found = coffeePrices.find((c) => c.symbol === nextSym);
      if (found) {
        setFormAvgBuyPrice(String(found.price));
        if (found.unit === 'USD_PER_TON') setFormCoffeeUnit('TON');
        else if (found.unit === 'USC_PER_LB') setFormCoffeeUnit('LB');
        else setFormCoffeeUnit('KG');
      }
    }
  };

  const applyScannedDraft = (draft: ScannedReceiptDraft) => {
    setFormAsset(draft.assetType);
    setFormSymbol(draft.symbol);
    setFormQty(String(draft.quantity));
    if (draft.assetType === 'GOLD') {
      setFormGoldUnit(draft.inputUnit as GoldWeightInputUnit);
    } else {
      setFormCoffeeUnit(draft.inputUnit as CoffeeWeightInputUnit);
    }
    setFormAvgBuyPrice(String(draft.avgBuyPrice));
    setFormBoughtAt(draft.boughtAt);
    setFormNote(draft.note);
    setScanPreview(draft);
    setSuccessMsg(
      `${t.portfolio.scanSuccessPrefix} (${draft.confidence}% · ${draft.provider}): ${draft.symbol}`
    );
  };

  const handleScanReceiptRequest = async (payload: {
    file?: File;
    hintText?: string;
  }) => {
    setScanningReceipt(true);
    setError(null);
    setSuccessMsg(null);
    try {
      let res: Response;
      if (payload.file) {
        const fd = new FormData();
        fd.append('file', payload.file);
        if (payload.hintText) fd.append('hintText', payload.hintText);
        res = await fetch('/api/portfolio/scan-receipt', {
          method: 'POST',
          body: fd,
        });
      } else {
        res = await fetch('/api/portfolio/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hintText: payload.hintText }),
        });
      }

      const json = (await res.json()) as ScanReceiptResponse;
      if (!res.ok || !json.success || !json.draft) {
        setError(json.error || 'Không thể đọc thông tin chứng từ');
        return;
      }
      applyScannedDraft(json.draft);
    } catch {
      setError('Lỗi kết nối khi quét chứng từ AI');
    } finally {
      setScanningReceipt(false);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleScanReceiptRequest({ file });
  };

  const guestSummary = useMemo(
    () =>
      evaluatePortfolioHoldings(guestHoldings, {
        goldPrices,
        coffeePrices,
        usdVndRate,
      }),
    [guestHoldings, goldPrices, coffeePrices, usdVndRate]
  );

  const activeSummary: PortfolioSummary = user && serverSummary ? serverSummary : guestSummary;

  const filteredHoldings = useMemo(() => {
    if (listFilter === 'ALL') return activeSummary.holdings;
    return activeSummary.holdings.filter((h) => h.assetType === listFilter);
  }, [activeSummary.holdings, listFilter]);

  const handleAddHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const rawQty = Number.parseFloat(formQty);
    const avgBuyPrice = Number.parseFloat(formAvgBuyPrice);
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      setError('Số lượng phải lớn hơn 0');
      return;
    }
    if (!Number.isFinite(avgBuyPrice) || avgBuyPrice <= 0) {
      setError('Giá mua vào phải lớn hơn 0');
      return;
    }

    const baseUnit = getBaseQuantityUnitForSymbol(formSymbol);
    let normalizedQty = rawQty;
    if (formAsset === 'GOLD') {
      normalizedQty = convertGoldWeight(rawQty, formGoldUnit, 'TAEL');
    } else if (baseUnit === 'KG') {
      normalizedQty = convertCoffeeWeight(rawQty, formCoffeeUnit, 'KG');
    } else if (baseUnit === 'TON') {
      normalizedQty = convertCoffeeWeight(rawQty, formCoffeeUnit, 'TON');
    } else if (baseUnit === 'LB') {
      normalizedQty = convertCoffeeWeight(rawQty, formCoffeeUnit, 'LB');
    }

    normalizedQty = Math.round(normalizedQty * 10000) / 10000;

    if (!user) {
      const nextItem: RawHoldingRecord = {
        id: `guest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        symbol: formSymbol,
        assetType: formAsset,
        quantity: normalizedQty,
        quantityUnit: baseUnit,
        avgBuyPrice,
        priceUnit: getPriceUnitForSymbol(formSymbol),
        boughtAt: new Date(formBoughtAt).toISOString(),
        note: formNote.trim() || null,
      };
      const updated = [nextItem, ...guestHoldings];
      setGuestHoldings(updated);
      saveGuestHoldings(updated);
      setFormNote('');
      setSuccessMsg('Đã thêm lô tài sản vào danh mục dùng thử!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: formSymbol,
          quantity: normalizedQty,
          avgBuyPrice,
          boughtAt: new Date(formBoughtAt).toISOString(),
          note: formNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Không thể lưu lô tài sản');
      }
      if (json.summary) setServerSummary(json.summary);
      setFormNote('');
      setSuccessMsg('Đã lưu lô tài sản vào tài khoản thành công!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu lô tài sản');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteHolding = async (id: string) => {
    setError(null);
    if (!user) {
      const updated = guestHoldings.filter((h) => h.id !== id);
      setGuestHoldings(updated);
      saveGuestHoldings(updated);
      return;
    }

    try {
      const res = await fetch(`/api/portfolio?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.success && json.summary) {
        setServerSummary(json.summary);
      } else {
        setError(json.error || 'Không thể xóa lô tài sản');
      }
    } catch {
      setError('Lỗi kết nối khi xóa lô tài sản');
    }
  };

  const handleSyncGuestToAccount = async () => {
    if (!user || guestHoldings.length === 0) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: guestHoldings.map((h) => ({
            symbol: h.symbol,
            quantity: h.quantity,
            avgBuyPrice: h.avgBuyPrice,
            boughtAt: typeof h.boughtAt === 'string' ? h.boughtAt : h.boughtAt.toISOString(),
            note: h.note ?? null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Đồng bộ thất bại');
      }
      if (json.summary) setServerSummary(json.summary);
      setGuestHoldings([]);
      saveGuestHoldings([]);
      setSuccessMsg(`Đã đồng bộ ${json.importedCount ?? guestHoldings.length} lô dùng thử vào tài khoản!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu');
    } finally {
      setSyncing(false);
    }
  };

  const pieData = useMemo(() => {
    const items = [];
    if (activeSummary.goldValueVnd > 0) {
      items.push({
        name: t.coffee.marketSwitchGold,
        value: activeSummary.goldValueVnd,
        color: '#F59E0B',
      });
    }
    if (activeSummary.coffeeValueVnd > 0) {
      items.push({
        name: t.coffee.marketSwitchCoffee,
        value: activeSummary.coffeeValueVnd,
        color: '#10B981',
      });
    }
    return items;
  }, [
    activeSummary.goldValueVnd,
    activeSummary.coffeeValueVnd,
    t.coffee.marketSwitchGold,
    t.coffee.marketSwitchCoffee,
  ]);

  const formPriceUnit = getPriceUnitForSymbol(formSymbol);
  const isPnlPositive = activeSummary.totalPnlVnd >= 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 transition-colors">
      <SiteNavbar onUserChange={setUser} />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-6">
        {/* Hero + Mode Switch */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-slate-900 dark:bg-amber-500/15 text-amber-400 border border-transparent dark:border-amber-500/30 mb-3">
              <Wallet className="w-3.5 h-3.5" />
              <span>{t.portfolio.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t.portfolio.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
              {t.portfolio.subtitle}
            </p>
          </div>

          <div className="inline-flex self-start lg:self-auto rounded-2xl p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('holdings')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all ${
                activeTab === 'holdings'
                  ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>{t.portfolio.tabHoldings}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('converter')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all ${
                activeTab === 'converter'
                  ? 'bg-slate-900 dark:bg-emerald-500 text-emerald-400 dark:text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>{t.portfolio.tabConverter}</span>
            </button>
          </div>
        </section>

        {activeTab === 'converter' ? (
          <CommodityConverter
            goldPrices={goldPrices}
            coffeePrices={coffeePrices}
            usdVndRate={usdVndRate}
          />
        ) : (
          <>
            {/* Guest Mode Notice OR Sync Prompt */}
            {!user ? (
              <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-sm">{t.portfolio.guestBannerTitle}</strong>
                  <p className="mt-0.5 opacity-90">{t.portfolio.guestBannerDesc}</p>
                </div>
              </div>
            ) : (
              guestHoldings.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950 dark:text-emerald-200">
                  <div className="flex items-center gap-2">
                    <CloudUpload className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      Phát hiện <strong>{guestHoldings.length}</strong> lô tài sản lưu cục bộ từ phiên dùng thử.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSyncGuestToAccount()}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 disabled:opacity-60"
                  >
                    {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                    <span>{syncing ? t.portfolio.syncingBtn : t.portfolio.syncGuestBtn}</span>
                  </button>
                </div>
              )
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* 4 KPI Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.portfolio.kpiTotalValue}
                </span>
                <div className="mt-2 font-mono text-2xl font-black text-slate-900 dark:text-white">
                  {formatVndFull(activeSummary.totalValueVnd)}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {activeSummary.holdingsCount} {locale === 'en' ? 'lots' : 'lô tài sản'} · FX {activeSummary.usdVndRate.toLocaleString('vi-VN')} ₫
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.portfolio.kpiTotalCost}
                </span>
                <div className="mt-2 font-mono text-2xl font-black text-slate-800 dark:text-slate-100">
                  {formatVndFull(activeSummary.totalCostVnd)}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {locale === 'en' ? 'Gold' : 'Vàng'}: {formatVndFull(activeSummary.goldCostVnd)}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.portfolio.kpiTotalPnl}
                </span>
                <div
                  className={`mt-2 font-mono text-2xl font-black flex items-center gap-1.5 ${
                    isPnlPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isPnlPositive ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                  <span>
                    {isPnlPositive ? '+' : ''}
                    {formatVndFull(activeSummary.totalPnlVnd)}
                  </span>
                </div>
                <p
                  className={`text-xs font-mono font-bold mt-1 ${
                    isPnlPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isPnlPositive ? '+' : ''}
                  {activeSummary.totalPnlPercent.toFixed(2)}%
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <PieChartIcon className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t.portfolio.kpiAllocation}</span>
                </span>
                <div className="mt-2.5 flex items-center justify-between text-xs font-bold">
                  <span className="text-amber-600 dark:text-amber-400 font-mono">
                    {locale === 'en' ? 'Gold' : 'Vàng'} {activeSummary.goldAllocationPercent.toFixed(1)}%
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                    {locale === 'en' ? 'Coffee' : 'Cà phê'} {activeSummary.coffeeAllocationPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  <div
                    className="bg-amber-500 h-full transition-all"
                    style={{ width: `${activeSummary.goldAllocationPercent}%` }}
                  />
                  <div
                    className="bg-emerald-500 h-full transition-all"
                    style={{ width: `${activeSummary.coffeeAllocationPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{formatVndFull(activeSummary.goldValueVnd)}</span>
                  <span>{formatVndFull(activeSummary.coffeeValueVnd)}</span>
                </div>
              </div>
            </section>

            {/* Valuation Transparency Note */}
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.portfolio.goldValuationNote}</span>
            </p>

            {/* Add New Holding Form + Allocation Pie */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleAddHolding}
                className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-amber-500" />
                    <span>{t.portfolio.addFormTitle}</span>
                  </h2>

                  <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => handleAssetChange('GOLD')}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg transition-all ${
                        formAsset === 'GOLD'
                          ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>{t.coffee.marketSwitchGold}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssetChange('COFFEE')}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg transition-all ${
                        formAsset === 'COFFEE'
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      <span>{t.coffee.marketSwitchCoffee}</span>
                    </button>
                  </div>
                </div>

                {/* Multimodal AI Receipt / Weigh-Ticket OCR Bar */}
                <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <input
                    ref={receiptInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleReceiptFileChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={scanningReceipt}
                      onClick={() => receiptInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold transition-colors disabled:opacity-50"
                    >
                      {scanningReceipt ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>{scanningReceipt ? t.portfolio.scanningBtn : t.portfolio.scanBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={scanningReceipt}
                      onClick={() =>
                        void handleScanReceiptRequest({
                          hintText:
                            'Hóa đơn SJC TP.HCM - Vàng miếng SJC 1L - Số lượng: 2 lượng - Đơn giá: 88.500.000 đ/lượng - Ngày 05/12/2026',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-500/30 text-purple-800 dark:text-purple-300 font-semibold hover:bg-purple-100/60 dark:hover:bg-purple-900/40"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{t.portfolio.scanDemoGold}</span>
                    </button>
                    <button
                      type="button"
                      disabled={scanningReceipt}
                      onClick={() =>
                        void handleScanReceiptRequest({
                          hintText:
                            'Phiếu cân Đắk Lắk - Cà phê nhân xô - Khối lượng: 1.5 tấn - Đơn giá: 124.500 đ/kg - Ngày 06/12/2026',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{t.portfolio.scanDemoCoffee}</span>
                    </button>
                  </div>
                  {scanPreview && (
                    <span className="text-[11px] font-mono text-purple-800 dark:text-purple-300">
                      OCR {scanPreview.confidence}% · {scanPreview.provider}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.portfolio.symbolLabel}
                    </label>
                    <select
                      value={formSymbol}
                      onChange={(e) => handleSymbolChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      {formAsset === 'GOLD'
                        ? goldPrices.map((g) => (
                            <option key={g.symbol} value={g.symbol}>
                              {getSymbolLabel(g.symbol, locale, g.name)}
                            </option>
                          ))
                        : coffeePrices.map((c) => (
                            <option key={c.symbol} value={c.symbol}>
                              {getSymbolLabel(c.symbol, locale, c.name)}
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.portfolio.quantityLabel}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        required
                        value={formQty}
                        onChange={(e) => setFormQty(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                      {formAsset === 'GOLD' ? (
                        <select
                          value={formGoldUnit}
                          onChange={(e) => setFormGoldUnit(e.target.value as GoldWeightInputUnit)}
                          className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                        >
                          <option value="TAEL">{locale === 'en' ? 'Tael' : 'Lượng'}</option>
                          <option value="CHI">{locale === 'en' ? 'Chi' : 'Chỉ'}</option>
                          <option value="GRAM">Gram</option>
                          <option value="OZ">Oz</option>
                        </select>
                      ) : (
                        <select
                          value={formCoffeeUnit}
                          onChange={(e) => setFormCoffeeUnit(e.target.value as CoffeeWeightInputUnit)}
                          className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                        >
                          <option value="KG">kg</option>
                          <option value="QUINTAL">{locale === 'en' ? 'Quintal' : 'Tạ'}</option>
                          <option value="TON">{locale === 'en' ? 'MT' : 'Tấn'}</option>
                          <option value="BAG_60KG">{locale === 'en' ? 'Bag 60kg' : 'Bao 60kg'}</option>
                          <option value="LB">lb</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.portfolio.avgBuyPriceLabel} ({getShortUnitLabel(formPriceUnit, locale)})
                    </label>
                    <input
                      type="number"
                      step={formPriceUnit === 'VND_PER_KG' ? '100' : '0.05'}
                      min="0.01"
                      required
                      value={formAvgBuyPrice}
                      onChange={(e) => setFormAvgBuyPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.portfolio.boughtDateLabel}
                    </label>
                    <input
                      type="date"
                      value={formBoughtAt}
                      onChange={(e) => setFormBoughtAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      {t.portfolio.noteLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                      placeholder={t.portfolio.notePlaceholder}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-amber-400 dark:text-slate-950 font-bold text-xs shadow-sm transition-all disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>{t.portfolio.addBtn}</span>
                  </button>
                </div>
              </form>

              {/* Allocation Pie Card */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-6 shadow-xs flex flex-col">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  {t.portfolio.kpiAllocation}
                </h3>
                {pieData.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center py-8">
                    {t.portfolio.emptyTitle}
                  </div>
                ) : (
                  <>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={72}
                            paddingAngle={3}
                          >
                            {pieData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                              borderColor: isDark ? '#334155' : '#E2E8F0',
                              borderRadius: '10px',
                              fontSize: '12px',
                            }}
                            formatter={(val) => [formatVndFull(Number(val)), '']}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2 mt-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          {t.coffee.marketSwitchGold}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {activeSummary.goldAllocationPercent.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          {t.coffee.marketSwitchCoffee}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {activeSummary.coffeeAllocationPercent.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Holdings Table */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.portfolio.listTitle} ({filteredHoldings.length})
                </h2>

                <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                  {(
                    [
                      ['ALL', t.portfolio.filterAll],
                      ['GOLD', t.coffee.marketSwitchGold],
                      ['COFFEE', t.coffee.marketSwitchCoffee],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setListFilter(val)}
                      className={`px-3 py-1 rounded-lg transition-all ${
                        listFilter === val
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>{t.common.loading}</span>
                </div>
              ) : filteredHoldings.length === 0 ? (
                <div className="py-12 text-center space-y-1.5 px-4">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {t.portfolio.emptyTitle}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    {t.portfolio.emptyDesc}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                        <th className="py-3.5 px-6">{t.portfolio.colAsset}</th>
                        <th className="py-3.5 px-4 text-right">{t.portfolio.colQuantity}</th>
                        <th className="py-3.5 px-4 text-right">{t.portfolio.colAvgBuy}</th>
                        <th className="py-3.5 px-4 text-right">{t.portfolio.colCurrentVal}</th>
                        <th className="py-3.5 px-4 text-right">{t.portfolio.colPnl}</th>
                        <th className="py-3.5 px-4 text-right">{t.portfolio.colAllocation}</th>
                        <th className="py-3.5 px-6 text-right">{t.portfolio.colActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {filteredHoldings.map((item) => {
                        const isGain = item.pnlVnd >= 0;
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    item.assetType === 'COFFEE'
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {item.assetType === 'COFFEE' ? 'COFFEE' : 'GOLD'}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {getSymbolLabel(item.symbol, locale, item.name)}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {formatDateOnlyLocalized(item.boughtAt, locale)}
                                {item.note ? ` · ${item.note}` : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                              {item.quantity.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}{' '}
                              <span className="text-xs font-sans font-normal text-slate-400">
                                {getQuantityUnitLabel(item.quantityUnit, locale)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                              <div>{formatPriceByUnit(item.avgBuyPrice, item.priceUnit, locale)}</div>
                              <div className="text-[10px] text-slate-400">
                                {formatVndFull(item.costBasisVnd)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono">
                              <div className="font-extrabold text-slate-900 dark:text-white">
                                {formatVndFull(item.currentValueVnd)}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                @ {formatPriceByUnit(item.currentPrice, item.priceUnit, locale)}
                              </div>
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono font-bold ${
                                isGain
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              <div>
                                {isGain ? '+' : ''}
                                {formatVndFull(item.pnlVnd)}
                              </div>
                              <div className="text-[11px]">
                                ({isGain ? '+' : ''}
                                {item.pnlPercent.toFixed(2)}%)
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {item.allocationPercent.toFixed(1)}%
                            </td>
                            <td className="py-3.5 px-6 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteHolding(item.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                                title="Xóa lô"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
