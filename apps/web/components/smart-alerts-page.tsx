'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertCondition,
  GoldPriceItem,
  InAppNotificationItem,
  UserSession,
} from '@goldpulse/types';
import { SiteNavbar } from './site-navbar';
import {
  Bell,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Mail,
  BellRing,
  CheckCheck,
} from 'lucide-react';

interface AlertWithLogs {
  id: string;
  symbol: string;
  targetPrice: number;
  condition: AlertCondition;
  percentThreshold?: number | null;
  baselinePrice?: number | null;
  isActive: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
  logs: Array<{
    id: string;
    sentPrice: number;
    status: string;
    message?: string | null;
    createdAt: string;
  }>;
}

interface SmartAlertsPageProps {
  initialPrices: GoldPriceItem[];
}

const BRAND_FILTERS = ['ALL', 'SJC', 'DOJI', 'PNJ', 'BTMC'] as const;

export function SmartAlertsPage({ initialPrices }: SmartAlertsPageProps) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [alerts, setAlerts] = useState<AlertWithLogs[]>([]);
  const [notifications, setNotifications] = useState<InAppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form state (tạo mới)
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [symbol, setSymbol] = useState<string>(initialPrices[0]?.symbol || 'SJC_1L');
  const [condition, setCondition] = useState<AlertCondition>('ABOVE');
  const [targetPrice, setTargetPrice] = useState<string>('90.0');
  const [percentThreshold, setPercentThreshold] = useState<string>('1.5');

  // Edit inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCondition, setEditCondition] = useState<AlertCondition>('ABOVE');
  const [editTargetPrice, setEditTargetPrice] = useState<string>('');
  const [editPercent, setEditPercent] = useState<string>('');

  const filteredProducts = useMemo(() => {
    if (brandFilter === 'ALL') return initialPrices;
    return initialPrices.filter((p) => p.source.toUpperCase() === brandFilter);
  }, [initialPrices, brandFilter]);

  useEffect(() => {
    if (filteredProducts.length > 0 && !filteredProducts.some((p) => p.symbol === symbol)) {
      setSymbol(filteredProducts[0].symbol);
    }
  }, [filteredProducts, symbol]);

  const currentProduct = initialPrices.find((p) => p.symbol === symbol) || initialPrices[0];

  useEffect(() => {
    if (currentProduct && (condition === 'ABOVE' || condition === 'BELOW')) {
      const suggested =
        condition === 'ABOVE' ? currentProduct.sellPrice + 0.5 : currentProduct.buyPrice - 0.5;
      setTargetPrice((Math.round(suggested * 10) / 10).toString());
    }
  }, [currentProduct, condition]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [alertsRes, notifRes] = await Promise.all([
        fetch('/api/alerts', { cache: 'no-store' }),
        fetch('/api/notifications', { cache: 'no-store' }),
      ]);
      if (alertsRes.ok) {
        const aJson = await alertsRes.json();
        if (aJson.success) setAlerts(aJson.data || []);
      }
      if (notifRes.ok) {
        const nJson = await notifRes.json();
        if (nJson.success) {
          setNotifications(nJson.data || []);
          setUnreadCount(nJson.unreadCount || 0);
        }
      }
    } catch {
      setError('Lỗi kết nối khi tải danh sách cảnh báo.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const isPct = condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN';
      const payload = isPct
        ? {
            symbol,
            condition,
            percentThreshold: Number.parseFloat(percentThreshold),
            baselinePrice:
              condition === 'PERCENT_UP' ? currentProduct?.sellPrice : currentProduct?.buyPrice,
          }
        : {
            symbol,
            condition,
            targetPrice: Number.parseFloat(targetPrice),
          };

      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Không thể tạo cảnh báo.');
      }

      setSuccessMsg('Đã tạo quy tắc cảnh báo thông minh thành công!');
      void loadData();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: AlertWithLogs) => {
    setEditingId(item.id);
    setEditCondition(item.condition);
    setEditTargetPrice(String(item.targetPrice));
    setEditPercent(String(item.percentThreshold ?? 1.5));
  };

  const saveEdit = async (id: string) => {
    setError(null);
    const isPct = editCondition === 'PERCENT_UP' || editCondition === 'PERCENT_DOWN';
    try {
      const res = await fetch(`/api/alerts?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isPct
            ? {
                condition: editCondition,
                percentThreshold: Number.parseFloat(editPercent),
              }
            : {
                condition: editCondition,
                targetPrice: Number.parseFloat(editTargetPrice),
              }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Không thể cập nhật cảnh báo.');
      }
      setEditingId(null);
      setSuccessMsg('Đã cập nhật quy tắc cảnh báo.');
      void loadData();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    setError(null);
    const res = await fetch(`/api/alerts?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !isActive }),
    });
    if (res.ok) {
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, isActive: !isActive } : a)));
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/alerts?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleMarkAllRead = async () => {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    }
  };

  const allTriggeredLogs = useMemo(() => {
    return alerts
      .flatMap((a) =>
        (a.logs || []).map((log) => ({
          ...log,
          symbol: a.symbol,
          condition: a.condition,
        }))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [alerts]);

  const formatConditionBadge = (item: AlertWithLogs) => {
    if (item.condition === 'ABOVE') return `≥ ${item.targetPrice.toFixed(2)} tr`;
    if (item.condition === 'BELOW') return `≤ ${item.targetPrice.toFixed(2)} tr`;
    if (item.condition === 'PERCENT_UP') {
      return `↑ +${item.percentThreshold ?? 0}% (mốc ${(item.baselinePrice ?? item.targetPrice).toFixed(2)} tr)`;
    }
    return `↓ -${item.percentThreshold ?? 0}% (mốc ${(item.baselinePrice ?? item.targetPrice).toFixed(2)} tr)`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <SiteNavbar onUserChange={setUser} />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8">
        <section className="pb-6 border-b border-slate-200">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 mb-3">
            <Bell className="w-3.5 h-3.5 text-amber-700" />
            <span>Smart Gold Price Alert System</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Trung Tâm Quản Lý Cảnh Báo Giá Vàng Thông Minh
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Thiết lập ngưỡng giá mục tiêu hoặc biên độ tăng/giảm theo phần trăm (%) cho SJC, DOJI, PNJ, Bảo Tín Minh Châu. Tự động gửi thông báo In-App &amp; Email kèm chống lặp cooldown 120 phút.
          </p>
        </section>

        {!user ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-xs">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <Bell className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Đăng nhập để quản lý cảnh báo thông minh</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Hãy bấm nút <strong>Đăng nhập</strong> hoặc <strong>Đăng ký</strong> ở góc trên bên phải để tạo, chỉnh sửa cảnh báo và nhận thông báo In-App + Email tự động.
            </p>
          </div>
        ) : (
          <>
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* 3.1 Form Tạo Cảnh Báo Thông Minh */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 pb-3 border-b border-slate-100">
                <Plus className="w-4 h-4 text-amber-600" />
                <span>Thiết Lập Quy Tắc Cảnh Báo Mới</span>
              </h2>

              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Thương hiệu
                    </label>
                    <select
                      value={brandFilter}
                      onChange={(e) => setBrandFilter(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                    >
                      {BRAND_FILTERS.map((b) => (
                        <option key={b} value={b}>
                          {b === 'ALL' ? 'Tất cả thương hiệu' : b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Loại vàng
                    </label>
                    <select
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                    >
                      {filteredProducts.map((p) => (
                        <option key={p.symbol} value={p.symbol}>
                          {p.name} ({p.source})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Điều kiện cảnh báo
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as AlertCondition)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                    >
                      <option value="ABOVE">Giá bán ≥ Mức mục tiêu</option>
                      <option value="BELOW">Giá mua ≤ Mức mục tiêu</option>
                      <option value="PERCENT_UP">Giá tăng ≥ Phần trăm (%)</option>
                      <option value="PERCENT_DOWN">Giá giảm ≥ Phần trăm (%)</option>
                    </select>
                  </div>

                  <div>
                    {condition === 'PERCENT_UP' || condition === 'PERCENT_DOWN' ? (
                      <>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Biến động ngưỡng (%)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="100"
                            required
                            value={percentThreshold}
                            onChange={(e) => setPercentThreshold(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                          />
                          <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                        </div>
                      </>
                    ) : (
                      <>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Mức giá mục tiêu (tr/lượng)
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          min="1"
                          required
                          value={targetPrice}
                          onChange={(e) => setTargetPrice(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                        />
                      </>
                    )}
                  </div>
                </div>

                {currentProduct && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-100">
                    <span>
                      Giá thị trường hiện tại (<strong>{currentProduct.symbol}</strong>): Mua{' '}
                      <strong className="font-mono text-slate-900">{currentProduct.buyPrice.toFixed(2)}</strong> — Bán{' '}
                      <strong className="font-mono text-amber-700">{currentProduct.sellPrice.toFixed(2)}</strong> tr/lượng
                    </span>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-2xs transition-all disabled:opacity-50"
                    >
                      {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>Tạo Cảnh Báo</span>
                    </button>
                  </div>
                )}
              </form>
            </section>

            {/* 3.3 Danh Sách Quản Lý Cảnh Báo (Chỉnh sửa / Bật-tắt / Xóa) */}
            <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Danh Sách Quy Tắc Cảnh Báo ({alerts.length})
                </h2>
                <span className="text-xs text-slate-500 font-mono">Email nhận: {user.email}</span>
              </div>

              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Đang tải danh sách cảnh báo...</span>
                </div>
              ) : alerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Bạn chưa thiết lập quy tắc cảnh báo nào.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {alerts.map((item) => {
                    const isEditing = editingId === item.id;
                    const isUpward = item.condition === 'ABOVE' || item.condition === 'PERCENT_UP';
                    const matched = initialPrices.find((p) => p.symbol === item.symbol);

                    return (
                      <div
                        key={item.id}
                        className={`p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          item.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-70'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`p-2 rounded-xl shrink-0 ${
                              isUpward ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            {isUpward ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                          </div>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">
                                {matched?.name || item.symbol}
                              </span>
                              {!isEditing && (
                                <span
                                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                    isUpward
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  {formatConditionBadge(item)}
                                </span>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <select
                                  value={editCondition}
                                  onChange={(e) => setEditCondition(e.target.value as AlertCondition)}
                                  className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                                >
                                  <option value="ABOVE">≥ Giá bán</option>
                                  <option value="BELOW">≤ Giá mua</option>
                                  <option value="PERCENT_UP">↑ Tăng %</option>
                                  <option value="PERCENT_DOWN">↓ Giảm %</option>
                                </select>
                                {editCondition === 'PERCENT_UP' || editCondition === 'PERCENT_DOWN' ? (
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={editPercent}
                                    onChange={(e) => setEditPercent(e.target.value)}
                                    className="w-24 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono"
                                    placeholder="%"
                                  />
                                ) : (
                                  <input
                                    type="number"
                                    step="0.05"
                                    value={editTargetPrice}
                                    onChange={(e) => setEditTargetPrice(e.target.value)}
                                    className="w-28 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono"
                                    placeholder="tr/lượng"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => void saveEdit(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                {matched && (
                                  <span>
                                    {isUpward ? 'Giá bán hiện tại: ' : 'Giá mua hiện tại: '}
                                    <strong className="font-mono text-slate-800">
                                      {(isUpward ? matched.sellPrice : matched.buyPrice).toFixed(2)} tr
                                    </strong>
                                  </span>
                                )}
                                {item.lastTriggeredAt && (
                                  <span className="inline-flex items-center gap-1 text-slate-400">
                                    <Clock className="w-3 h-3" />
                                    Kích hoạt gần nhất: {new Date(item.lastTriggeredAt).toLocaleString('vi-VN')}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end md:self-auto">
                          <button
                            type="button"
                            onClick={() => void handleToggle(item.id, item.isActive)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              item.isActive
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {item.isActive ? 'Đang bật' : 'Tạm tắt'}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                            title="Chỉnh sửa cảnh báo"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Xóa cảnh báo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3.2 & 3.3 Grid: In-App Notifications + Lịch sử kích hoạt AlertLog */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* In-App Notifications */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-amber-600" />
                    <span>Thông Báo In-App ({unreadCount} chưa đọc)</span>
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Đọc tất cả
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Chưa có thông báo In-App nào.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className={`p-4 text-xs ${n.isRead ? 'bg-white' : 'bg-amber-50/60'}`}>
                        <div className="font-bold text-slate-900">{n.title}</div>
                        <p className="text-slate-600 mt-1">{n.message}</p>
                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                          {new Date(n.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Lịch sử kích hoạt Email (AlertLog) */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-purple-600" />
                    <span>Lịch Sử Kích Hoạt Cảnh Báo ({allTriggeredLogs.length})</span>
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {allTriggeredLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Chưa có lịch sử cảnh báo nào được kích hoạt.
                    </div>
                  ) : (
                    allTriggeredLogs.map((log) => (
                      <div key={log.id} className="p-4 text-xs flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900 font-mono">
                            {log.symbol} · {log.sentPrice.toFixed(2)} tr/lượng
                          </div>
                          <p className="text-slate-600 mt-0.5">{log.message || 'Đã kích hoạt cảnh báo'}</p>
                          <div className="text-[10px] font-mono text-slate-400 mt-1">
                            {new Date(log.createdAt).toLocaleString('vi-VN')}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
