'use client';

import React, { useState, useEffect, useRef } from 'react';
import { NewsPaginationResponse } from '@goldpulse/types';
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
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const hasSkippedInitialFetchRef = useRef(Boolean(initialNews));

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
  }, [currentPage, selectedSource, debouncedQuery, category, initialNews?.pagination.page]);

  const items = newsData?.data || [];
  const availableSources = newsData?.sources || [];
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

                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2.5 line-clamp-3 leading-relaxed">
                  {news.summary}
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
