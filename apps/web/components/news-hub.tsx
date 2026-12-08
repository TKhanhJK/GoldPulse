'use client';

import React, { useState, useEffect, useRef } from 'react';
import { NewsPaginationResponse, NewsSentiment } from '@goldpulse/types';
import { formatDateLocalized } from '@/lib/formatters';
import { usePreferences } from './preferences-provider';
import {
  Newspaper,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Building2,
  Search,
  Filter,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
} from 'lucide-react';

interface NewsHubProps {
  initialNews?: NewsPaginationResponse;
  category?: 'GOLD' | 'COFFEE' | 'ALL';
  title?: string;
  subtitle?: string;
}

export function NewsHub({ initialNews, category, title, subtitle }: NewsHubProps) {
  const { t, locale } = usePreferences();
  const [newsData, setNewsData] = useState<NewsPaginationResponse | undefined>(initialNews);
  const [currentPage, setCurrentPage] = useState<number>(initialNews?.pagination.page || 1);
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [selectedSentiment, setSelectedSentiment] = useState<'ALL' | NewsSentiment>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const hasSkippedInitialFetchRef = useRef(Boolean(initialNews));

  const handleRefreshLatestNews = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const res = await fetch('/api/news/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: category || 'ALL' }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        totalSaved?: number;
        cached?: boolean;
        news?: NewsPaginationResponse;
        error?: string;
      };
      if (res.ok && json.success && json.news) {
        setNewsData(json.news);
        setCurrentPage(1);
        setSelectedSource('ALL');
        setSelectedSentiment('ALL');
        setSearchQuery('');
        setDebouncedQuery('');
        if ((json.totalSaved ?? 0) > 0) {
          setRefreshNotice(
            locale === 'en'
              ? `Updated ${json.totalSaved} new articles.`
              : `Đã cập nhật thêm ${json.totalSaved} tin mới nhất.`
          );
        } else {
          setRefreshNotice(
            locale === 'en'
              ? 'News feed is up to date.'
              : 'Danh sách tin tức đã là mới nhất.'
          );
        }
      } else {
        setRefreshNotice(
          json.error ||
            (locale === 'en' ? 'Unable to refresh news right now.' : 'Không thể làm mới tin lúc này.')
        );
      }
    } catch {
      setRefreshNotice(
        locale === 'en' ? 'Network error while refreshing news.' : 'Lỗi kết nối khi cập nhật tin tức.'
      );
    } finally {
      setRefreshing(false);
    }
  };

  const classifyNewsCategoryLabel = (source: string): string => {
    const lower = source.toLowerCase();
    if (
      lower.includes('nhà nước') ||
      lower.includes('sbv') ||
      lower.includes('tài chính') ||
      lower.includes('thuế') ||
      lower.includes('chính phủ')
    ) {
      return t.newsHub.categoryPolicy;
    }
    return t.newsHub.categoryMarket;
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (
      hasSkippedInitialFetchRef.current &&
      currentPage === (initialNews?.pagination.page || 1) &&
      selectedSource === 'ALL' &&
      selectedSentiment === 'ALL' &&
      debouncedQuery === ''
    ) {
      hasSkippedInitialFetchRef.current = false;
      return;
    }

    let isMounted = true;
    async function fetchNews() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(currentPage),
          limit: '6',
        });
        if (category && category !== 'ALL') {
          params.set('category', category);
        }
        if (selectedSource !== 'ALL') {
          params.set('source', selectedSource);
        }
        if (selectedSentiment !== 'ALL') {
          params.set('sentiment', selectedSentiment);
        }
        if (debouncedQuery) {
          params.set('q', debouncedQuery);
        }

        const res = await fetch(`/api/news?${params.toString()}`);
        const json = await res.json();
        if (isMounted && json.success) {
          setNewsData(json);
        }
      } catch (err) {
        console.error('Lỗi khi tải tin tức chính sách:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void fetchNews();

    return () => {
      isMounted = false;
    };
  }, [currentPage, selectedSource, selectedSentiment, debouncedQuery, category, initialNews?.pagination.page]);

  const items = newsData?.data || [];
  const availableSources = newsData?.sources || [];
  const sentimentSummary = newsData?.sentimentSummary;
  const pagination = newsData?.pagination || {
    page: 1,
    limit: 6,
    totalItems: 0,
    totalPages: 1,
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-xs mb-12 transition-colors">
      {/* News Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-6 border-b border-slate-100 dark:border-slate-800 gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center">
            <Newspaper className="w-5 h-5 text-amber-500 mr-2.5" />
            {title || t.newsHub.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {subtitle || t.newsHub.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tìm kiếm tin tức */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t.newsHub.searchPlaceholder}
              aria-label={t.newsHub.searchAria}
              className="pl-8 pr-3 py-1.5 w-48 sm:w-52 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          {/* Lọc theo nguồn */}
          {availableSources.length > 0 && (
            <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                aria-label={t.newsHub.filterAria}
                value={selectedSource}
                onChange={(e) => {
                  setSelectedSource(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none max-w-[180px] dark:[&>option]:bg-slate-900"
              >
                <option value="ALL">{t.newsHub.allSources}</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Nút cập nhật tin mới nhất */}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefreshLatestNews()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>
              {refreshing
                ? locale === 'en'
                  ? 'Updating...'
                  : 'Đang cập nhật...'
                : locale === 'en'
                  ? 'Fetch Latest'
                  : 'Cập nhật tin mới'}
            </span>
          </button>

          {/* Badge Tổng quan */}
          <div className="inline-flex items-center text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 mr-1.5" />
            <span>
              {t.newsHub.totalPrefix}{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {pagination.totalItems}
              </strong>{' '}
              {t.newsHub.articlesSuffix}
            </span>
          </div>
        </div>
      </div>

      {refreshNotice && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {refreshNotice}
        </div>
      )}

      {/* AI Market Sentiment Bar + Filter */}
      {sentimentSummary && sentimentSummary.totalAnalyzed > 0 && (
        <div className="mt-5 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                <Sparkles className="w-3.5 h-3.5" />
                {t.newsHub.sentimentTitle}:
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono border ${
                  sentimentSummary.label === 'BULLISH'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : sentimentSummary.label === 'BEARISH'
                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                {sentimentSummary.score}/100 · {sentimentSummary.label}
              </span>
              {sentimentSummary.topTags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {sentimentSummary.headlineInsight}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] shrink-0">
            {(
              [
                { value: 'ALL', label: t.newsHub.sentimentAll },
                { value: 'BULLISH', label: `${t.newsHub.sentimentBullish} (${sentimentSummary.bullishCount})` },
                { value: 'NEUTRAL', label: `${t.newsHub.sentimentNeutral} (${sentimentSummary.neutralCount})` },
                { value: 'BEARISH', label: `${t.newsHub.sentimentBearish} (${sentimentSummary.bearishCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setSelectedSentiment(opt.value);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  selectedSentiment === opt.value
                    ? 'bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Grid bài viết */}
      {items.length === 0 && !loading ? (
        <div className="py-12 text-center text-xs text-slate-400">{t.newsHub.empty}</div>
      ) : (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6 transition-opacity ${
            loading ? 'opacity-60' : 'opacity-100'
          }`}
        >
          {items.map((news) => (
            <article
              key={news.id}
              className="flex flex-col justify-between bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:bg-white dark:hover:bg-slate-800 hover:border-amber-400 dark:hover:border-amber-500/60 hover:shadow-md transition-all duration-200 group"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] mb-3">
                  <span className="inline-flex items-center px-2 py-0.5 rounded font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 truncate max-w-[65%]">
                    <Building2 className="w-3 h-3 mr-1 shrink-0" />
                    <span className="truncate">{news.source}</span>
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 shrink-0">
                    {formatDateLocalized(news.publishedAt, locale)}
                  </span>
                </div>

                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm leading-snug line-clamp-2 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                  {news.title}
                </h3>

                {/* AI Sentiment & Impact Badges */}
                {news.sentiment && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        news.sentiment === 'BULLISH'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                          : news.sentiment === 'BEARISH'
                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {news.sentiment === 'BULLISH' && <TrendingUp className="w-2.5 h-2.5" />}
                      {news.sentiment === 'BEARISH' && <TrendingDown className="w-2.5 h-2.5" />}
                      {news.sentiment === 'NEUTRAL' && <Minus className="w-2.5 h-2.5" />}
                      <span>{news.sentiment}</span>
                    </span>
                    {typeof news.impactScore === 'number' && (
                      <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">
                        {t.newsHub.impactPrefix} {news.impactScore}/5
                      </span>
                    )}
                    {news.tags?.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2.5 line-clamp-3 leading-relaxed">
                  {news.aiSummary || news.summary}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                <a
                  href={news.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-xs font-semibold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-colors"
                >
                  {t.newsHub.readOriginal}
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </a>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                  {classifyNewsCategoryLabel(news.source)}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center space-x-3 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1 || loading}
            className="inline-flex items-center px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-all"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            {t.newsHub.prevPage}
          </button>

          <span className="text-slate-600 dark:text-slate-400 font-medium">
            {t.common.page}{' '}
            <strong className="text-slate-900 dark:text-white font-mono">{currentPage}</strong> /{' '}
            <span className="font-mono">{pagination.totalPages}</span>
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={currentPage >= pagination.totalPages || loading}
            className="inline-flex items-center px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-all"
          >
            {t.newsHub.nextPage}
            <ChevronRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      )}
    </div>
  );
}
