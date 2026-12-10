/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  Layers,
  List,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { ClassroomInquiryPanel } from './components/ClassroomInquiryPanel';
import { EarthquakeLegend } from './components/EarthquakeLegend';
import { EarthquakeList } from './components/EarthquakeList';
import { EarthquakeSummaryCards } from './components/EarthquakeSummaryCards';
import { FilterBar } from './components/FilterBar';
import {
  type FocusEarthquakeSignal,
  INITIAL_CENTER,
  INITIAL_ZOOM,
  type MapViewportState,
  WorldMap,
} from './components/WorldMap';
import {
  DEFAULT_PLATE_VISIBILITY,
  PLATE_BOUNDARY_TYPE_LIST,
  type PlateBoundaryTypeKey,
  type PlateFeatureCollectionByType,
  type PlateVisibilityMap,
  type SelectedPlateBoundary,
  USGS_PLATE_BOUNDARIES_SERVICE_URL,
  fetchAllPlateBoundaries,
} from './lib/plateBoundaries';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  type DepthFilterKey,
  type EarthquakeItem,
  type PeriodKey,
  filterEarthquakes,
  formatDepthKm,
  formatKstDateTime,
  formatMagnitude,
  getDepthStyleInfo,
  getMaxValidMagnitude,
  getPeriodOption,
  parseUsgsEarthquakeFeed,
} from './lib/usgsEarthquakes';

type FeedStatus = 'loading' | 'success' | 'empty' | 'error';
type PlateStatus = 'idle' | 'loading' | 'success' | 'error';
type MobileWorkspaceTab = 'map' | 'list';

type SelectedMapFeature =
  | { kind: 'earthquake'; data: EarthquakeItem }
  | { kind: 'boundary'; data: SelectedPlateBoundary };

interface CachedFeedEntry {
  earthquakes: EarthquakeItem[];
  excludedCount: number;
  generatedAtMs: number | null;
  fetchedAtMs: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

function formatLatitude(lat: number): string {
  const direction = lat >= 0 ? '북위' : '남위';
  return `${direction} ${Math.abs(lat).toFixed(1)}°`;
}

function formatLongitude(lng: number): string {
  const normalized = ((((lng + 180) % 360) + 360) % 360) - 180;
  if (Math.abs(normalized) < 0.05) {
    return '경도 0.0°';
  }
  const direction = normalized >= 0 ? '동경' : '서경';
  return `${direction} ${Math.abs(normalized).toFixed(1)}°`;
}

export default function App() {
  const [resetSignal, setResetSignal] = useState(0);
  const [focusEarthquakeSignal, setFocusEarthquakeSignal] =
    useState<FocusEarthquakeSignal | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>('map');

  const [viewport, setViewport] = useState<MapViewportState>({
    lat: INITIAL_CENTER[0],
    lng: INITIAL_CENTER[1],
    zoom: INITIAL_ZOOM,
  });

  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [minMagnitude, setMinMagnitude] = useState<number>(DEFAULT_MIN_MAGNITUDE);
  const [depthFilter, setDepthFilter] =
    useState<DepthFilterKey>(DEFAULT_DEPTH_FILTER);

  const [status, setStatus] = useState<FeedStatus>('loading');
  const [rawEarthquakes, setRawEarthquakes] = useState<EarthquakeItem[]>([]);
  const [excludedCount, setExcludedCount] = useState(0);
  const [generatedAtMs, setGeneratedAtMs] = useState<number | null>(null);
  const [lastFetchedAtMs, setLastFetchedAtMs] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showPlateBoundaries, setShowPlateBoundaries] = useState(false);
  const [plateVisibility, setPlateVisibility] = useState<PlateVisibilityMap>(
    DEFAULT_PLATE_VISIBILITY,
  );
  const [plateStatus, setPlateStatus] = useState<PlateStatus>('idle');
  const [plateErrorMessage, setPlateErrorMessage] = useState<string | null>(
    null,
  );
  const [plateDataByType, setPlateDataByType] =
    useState<PlateFeatureCollectionByType | null>(null);
  const [plateFeatureCount, setPlateFeatureCount] = useState(0);

  const [selectedFeature, setSelectedFeature] =
    useState<SelectedMapFeature | null>(null);

  const cacheRef = useRef<Partial<Record<PeriodKey, CachedFeedEntry>>>({});
  const activePeriodRef = useRef<PeriodKey>(DEFAULT_PERIOD);
  const activeControllerRef = useRef<AbortController | null>(null);
  const loadingPeriodRef = useRef<PeriodKey | null>(null);
  const latestRequestIdRef = useRef(0);

  const plateAbortControllerRef = useRef<AbortController | null>(null);
  const isPlateLoadingRef = useRef(false);

  const loadFeedForPeriod = useCallback(
    async (targetPeriod: PeriodKey, options: { forceRefresh: boolean }) => {
      if (!options.forceRefresh) {
        const cached = cacheRef.current[targetPeriod];
        if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
          activeControllerRef.current?.abort();
          activeControllerRef.current = null;
          loadingPeriodRef.current = null;
          latestRequestIdRef.current += 1;

          setRawEarthquakes(cached.earthquakes);
          setExcludedCount(cached.excludedCount);
          setGeneratedAtMs(cached.generatedAtMs);
          setLastFetchedAtMs(cached.fetchedAtMs);
          setErrorMessage(null);
          setStatus(cached.earthquakes.length === 0 ? 'empty' : 'success');
          return;
        }
      }

      if (options.forceRefresh && loadingPeriodRef.current === targetPeriod) {
        return;
      }

      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;

      const requestId = ++latestRequestIdRef.current;
      loadingPeriodRef.current = targetPeriod;
      setStatus('loading');
      setErrorMessage(null);

      try {
        const feedOption = getPeriodOption(targetPeriod);
        const response = await fetch(feedOption.url, {
          method: 'GET',
          headers: {
            Accept: 'application/geo+json, application/json',
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload: unknown = await response.json();
        if (
          controller.signal.aborted ||
          latestRequestIdRef.current !== requestId ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        const parsed = parseUsgsEarthquakeFeed(payload);
        const fetchedNow = Date.now();

        cacheRef.current[targetPeriod] = {
          earthquakes: parsed.earthquakes,
          excludedCount: parsed.excludedCount,
          generatedAtMs: parsed.generatedAtMs,
          fetchedAtMs: fetchedNow,
        };

        setRawEarthquakes(parsed.earthquakes);
        setExcludedCount(parsed.excludedCount);
        setGeneratedAtMs(parsed.generatedAtMs);
        setLastFetchedAtMs(fetchedNow);
        setStatus(parsed.earthquakes.length === 0 ? 'empty' : 'success');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        if (
          latestRequestIdRef.current !== requestId ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }
        setRawEarthquakes([]);
        setExcludedCount(0);
        setSelectedFeature((prev) =>
          prev?.kind === 'earthquake' ? null : prev,
        );
        setErrorMessage(
          'USGS 지진 자료를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
        );
        setStatus('error');
      } finally {
        if (latestRequestIdRef.current === requestId) {
          loadingPeriodRef.current = null;
          activeControllerRef.current = null;
        }
      }
    },
    [],
  );

  const loadPlateBoundaries = useCallback(async () => {
    if (isPlateLoadingRef.current) {
      return;
    }

    isPlateLoadingRef.current = true;
    plateAbortControllerRef.current?.abort();
    const controller = new AbortController();
    plateAbortControllerRef.current = controller;

    setPlateStatus('loading');
    setPlateErrorMessage(null);

    try {
      const result = await fetchAllPlateBoundaries(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setPlateDataByType(result.byType);
      setPlateFeatureCount(result.totalFeatures);
      setPlateStatus('success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      const message =
        error instanceof Error && error.message
          ? error.message
          : '판 경계 자료를 불러오지 못했습니다.';
      setPlateErrorMessage(
        `${message} 지진 지도와 필터는 계속 사용할 수 있습니다.`,
      );
      setPlateStatus('error');
    } finally {
      isPlateLoadingRef.current = false;
      plateAbortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    activePeriodRef.current = period;
    void loadFeedForPeriod(period, { forceRefresh: false });

    return () => {
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      loadingPeriodRef.current = null;
    };
  }, [period, loadFeedForPeriod]);

  useEffect(() => {
    return () => {
      plateAbortControllerRef.current?.abort();
      plateAbortControllerRef.current = null;
      isPlateLoadingRef.current = false;
    };
  }, []);

  const filteredEarthquakes = useMemo(
    () => filterEarthquakes(rawEarthquakes, minMagnitude, depthFilter),
    [rawEarthquakes, minMagnitude, depthFilter],
  );

  useEffect(() => {
    if (!selectedFeature) {
      return;
    }
    if (selectedFeature.kind === 'earthquake') {
      const stillVisible = filteredEarthquakes.some(
        (item) => item.id === selectedFeature.data.id,
      );
      if (!stillVisible) {
        setSelectedFeature(null);
      }
    } else if (
      !showPlateBoundaries ||
      !plateVisibility[selectedFeature.data.typeKey]
    ) {
      setSelectedFeature(null);
    }
  }, [
    filteredEarthquakes,
    selectedFeature,
    showPlateBoundaries,
    plateVisibility,
  ]);

  const maxValidMagnitude = useMemo(
    () => getMaxValidMagnitude(filteredEarthquakes),
    [filteredEarthquakes],
  );

  const handlePeriodChange = (nextPeriod: PeriodKey) => {
    if (nextPeriod === period) {
      return;
    }
    setSelectedFeature((prev) => (prev?.kind === 'earthquake' ? null : prev));
    setPeriod(nextPeriod);
  };

  const handleResetFilters = () => {
    setMinMagnitude(DEFAULT_MIN_MAGNITUDE);
    setDepthFilter(DEFAULT_DEPTH_FILTER);
    if (period !== DEFAULT_PERIOD) {
      setSelectedFeature((prev) =>
        prev?.kind === 'earthquake' ? null : prev,
      );
      setPeriod(DEFAULT_PERIOD);
    }
  };

  const handleTogglePlateBoundaries = () => {
    const nextValue = !showPlateBoundaries;
    setShowPlateBoundaries(nextValue);
    if (nextValue && !plateDataByType && plateStatus !== 'loading') {
      void loadPlateBoundaries();
    }
  };

  const handleTogglePlateType = (typeKey: PlateBoundaryTypeKey) => {
    setPlateVisibility((prev) => ({
      ...prev,
      [typeKey]: !prev[typeKey],
    }));
  };

  const handleRefresh = () => {
    void loadFeedForPeriod(period, { forceRefresh: true });
  };

  const handleResetView = () => {
    setResetSignal((prev) => prev + 1);
  };

  const handleSelectEarthquakeFromMap = useCallback((eq: EarthquakeItem) => {
    setSelectedFeature({ kind: 'earthquake', data: eq });
  }, []);

  const handleSelectEarthquakeFromList = useCallback((eq: EarthquakeItem) => {
    setSelectedFeature({ kind: 'earthquake', data: eq });
    setMobileTab('map');
    setFocusEarthquakeSignal((prev) => ({
      earthquake: eq,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleSelectPlateBoundary = useCallback(
    (boundary: SelectedPlateBoundary) => {
      setSelectedFeature({ kind: 'boundary', data: boundary });
    },
    [],
  );

  const isLoading = status === 'loading';
  const isError = status === 'error';
  const isZeroMatches =
    !isLoading && !isError && filteredEarthquakes.length === 0;
  const periodLabel = getPeriodOption(period).label;

  const activeEarthquakes = isError ? [] : filteredEarthquakes;
  const selectedEarthquake =
    selectedFeature?.kind === 'earthquake' ? selectedFeature.data : null;
  const selectedBoundary =
    selectedFeature?.kind === 'boundary' ? selectedFeature.data : null;
  const selectedDepthInfo = selectedEarthquake
    ? getDepthStyleInfo(selectedEarthquake.depthKm)
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-slate-600">
            <span>중학교 과학</span>
            <span aria-hidden="true">·</span>
            <span>USGS {periodLabel} · 규모 2.5 이상 자료</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            지진의 왕
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
            미국 지질조사국(USGS)이 공개한 {periodLabel} 동안의 규모 2.5 이상 지진
            자료를 세계 지도에 표시합니다. 기간·최소 규모·깊이 조건을 바꾸고 판 경계
            레이어를 겹쳐 지진이 일어나는 분포를 비교해 보세요.
          </p>
        </header>

        <FilterBar
          period={period}
          minMagnitude={minMagnitude}
          depthFilter={depthFilter}
          isLoading={isLoading}
          isError={isError}
          filteredCount={activeEarthquakes.length}
          totalValidCount={rawEarthquakes.length}
          onPeriodChange={handlePeriodChange}
          onMinMagnitudeChange={setMinMagnitude}
          onDepthFilterChange={setDepthFilter}
          onResetFilters={handleResetFilters}
        />

        <EarthquakeSummaryCards
          earthquakes={activeEarthquakes}
          isLoading={isLoading}
          isError={isError}
        />

        <section
          aria-label="판 경계 레이어 제어 및 상태"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showPlateBoundaries}
                onClick={handleTogglePlateBoundaries}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  showPlateBoundaries
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  판 경계 표시: {showPlateBoundaries ? '켜짐' : '꺼짐'}
                </span>
              </button>

              <div
                aria-live="polite"
                className="flex flex-wrap items-center gap-2 text-xs sm:text-sm"
              >
                {plateStatus === 'idle' && (
                  <span className="text-slate-500">
                    기본 꺼짐 · 켜기를 누르면 USGS 판 경계 자료를 불러옵니다.
                  </span>
                )}
                {plateStatus === 'loading' && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-sky-800">
                    <Loader2
                      className="w-4 h-4 animate-spin shrink-0"
                      aria-hidden="true"
                    />
                    <span>판 경계 자료를 불러오는 중입니다...</span>
                  </span>
                )}
                {plateStatus === 'success' && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      판 경계 준비 완료 ·{' '}
                      <span className="font-mono tabular-nums">
                        {plateFeatureCount}
                      </span>
                      개 구간 (보관된 레이어 재사용)
                    </span>
                  </span>
                )}
                {plateStatus === 'error' && (
                  <span className="inline-flex flex-wrap items-center gap-2 font-medium text-rose-800">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{plateErrorMessage}</span>
                    <button
                      type="button"
                      onClick={() => void loadPlateBoundaries()}
                      className="px-2.5 py-1 text-xs font-medium text-rose-900 bg-rose-100 hover:bg-rose-200 rounded-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                    >
                      다시 시도
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div
            className={`pt-3 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 ${
              !showPlateBoundaries ? 'opacity-50' : ''
            }`}
          >
            <span className="text-xs font-semibold text-slate-700">
              경계 종류별 표시:
            </span>
            {PLATE_BOUNDARY_TYPE_LIST.map((item) => (
              <label
                key={item.key}
                className={`inline-flex items-center gap-2 text-xs sm:text-sm min-h-[36px] ${
                  showPlateBoundaries
                    ? 'text-slate-800 cursor-pointer'
                    : 'text-slate-500 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={plateVisibility[item.key]}
                  disabled={!showPlateBoundaries}
                  onChange={() => handleTogglePlateType(item.key)}
                  className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 disabled:cursor-not-allowed"
                />
                <span>{item.labelKo}</span>
              </label>
            ))}
            {!showPlateBoundaries && (
              <span className="text-xs text-slate-500">
                (판 경계 표시를 켜면 종류별로 선택할 수 있습니다.)
              </span>
            )}
          </div>
        </section>

        <div
          role="tablist"
          aria-label="모바일 지도 및 목록 보기 전환"
          className="lg:hidden flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'map'}
            onClick={() => setMobileTab('map')}
            className={`flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              mobileTab === 'map'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>지도 보기</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'list'}
            onClick={() => setMobileTab('list')}
            className={`flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              mobileTab === 'list'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              목록 보기
              {!isLoading && !isError
                ? ` (${activeEarthquakes.length}건)`
                : ''}
            </span>
          </button>
        </div>

        <div
          className={`${
            mobileTab === 'map' ? 'grid' : 'hidden lg:grid'
          } grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-stretch`}
        >
          <section
            aria-label="세계 지진 및 판 경계 지도 탐색 영역"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs flex flex-col"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600">
                <span className="font-medium text-slate-800">현재 지도 위치</span>
                <span aria-hidden="true" className="text-slate-300">
                  /
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatLatitude(viewport.lat)}, {formatLongitude(viewport.lng)}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  확대 수준 {viewport.zoom}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 disabled:bg-sky-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                >
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isLoading ? '불러오는 중...' : '데이터 새로고침'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 active:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>처음 위치로</span>
                </button>
              </div>
            </div>

            <WorldMap
              resetSignal={resetSignal}
              focusEarthquakeSignal={focusEarthquakeSignal}
              earthquakes={activeEarthquakes}
              plateDataByType={plateDataByType}
              showPlateBoundaries={showPlateBoundaries}
              plateVisibility={plateVisibility}
              onViewportChange={setViewport}
              onSelectEarthquake={handleSelectEarthquakeFromMap}
              onSelectPlateBoundary={handleSelectPlateBoundary}
            />
          </section>

          <EarthquakeLegend />
        </div>

        <div className={mobileTab === 'list' ? 'block' : 'hidden lg:block'}>
          <EarthquakeList
            earthquakes={activeEarthquakes}
            selectedEarthquakeId={selectedEarthquake?.id ?? null}
            isLoading={isLoading}
            isError={isError}
            onSelectEarthquake={handleSelectEarthquakeFromList}
          />
        </div>

        <section
          aria-label="지진 데이터 수신 상태"
          aria-live="polite"
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              지진 데이터 상태
            </h2>

            {isLoading && (
              <div className="flex items-start gap-2.5 text-sm sm:text-base font-medium text-sky-800">
                <Loader2
                  className="w-5 h-5 shrink-0 mt-0.5 animate-spin text-sky-700"
                  aria-hidden="true"
                />
                <span>
                  불러오는 중 · USGS {periodLabel} 지진 자료를 가져오고 있습니다.
                </span>
              </div>
            )}

            {isError && (
              <div className="flex items-start gap-2.5 text-sm sm:text-base font-medium text-rose-800">
                <AlertCircle
                  className="w-5 h-5 shrink-0 mt-0.5 text-rose-700"
                  aria-hidden="true"
                />
                <span>네트워크 실패 · {errorMessage}</span>
              </div>
            )}

            {isZeroMatches && (
              <div className="flex items-start gap-2.5 text-sm sm:text-base font-medium text-amber-800">
                <Info
                  className="w-5 h-5 shrink-0 mt-0.5 text-amber-700"
                  aria-hidden="true"
                />
                <span>
                  현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰
                  보세요.
                </span>
              </div>
            )}

            {!isLoading && !isError && !isZeroMatches && (
              <div className="flex items-start gap-2.5 text-sm sm:text-base font-medium text-emerald-800">
                <CheckCircle2
                  className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700"
                  aria-hidden="true"
                />
                <span>
                  불러오기 완료 · 선택 조건에 맞는 전체 지진{' '}
                  <span className="font-mono tabular-nums">
                    {activeEarthquakes.length}
                  </span>
                  건을 지도에 표시했습니다.
                </span>
              </div>
            )}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-4 border-t border-slate-200 text-xs sm:text-sm">
            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">조건 일치 전체 건수</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {isLoading || isError ? '—' : `${activeEarthquakes.length}건`}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">좌표 오류로 제외된 건수</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {isLoading || isError ? '—' : `${excludedCount}건`}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">유효 규모 최댓값</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {isLoading || isError
                  ? '—'
                  : maxValidMagnitude !== null
                    ? maxValidMagnitude.toFixed(1)
                    : '해당 없음'}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">USGS 자료 생성 시각</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {isLoading
                  ? '확인 중...'
                  : formatKstDateTime(generatedAtMs, '생성 시각 정보 없음')}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">앱에서 마지막으로 받은 시각</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {isLoading
                  ? '확인 중...'
                  : formatKstDateTime(lastFetchedAtMs, '수신 이력 없음')}
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-label="선택한 항목 상세 정보"
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            {selectedBoundary ? '선택한 판 경계 정보' : '선택한 지진 상세 정보'}
          </h2>

          {selectedEarthquake && selectedDepthInfo ? (
            <div className="flex flex-col gap-4">
              <p className="text-base sm:text-lg font-semibold text-slate-900">
                {selectedEarthquake.place ?? '위치 설명 없음'}
              </p>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-200 text-xs sm:text-sm">
                <div className="flex flex-col gap-1">
                  <dt className="text-slate-500">규모</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMagnitude(
                      selectedEarthquake.mag,
                      selectedEarthquake.magType,
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1">
                  <dt className="text-slate-500">깊이 · 구간</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {formatDepthKm(selectedEarthquake.depthKm)} ·{' '}
                    {selectedDepthInfo.label} ({selectedDepthInfo.colorName})
                  </dd>
                </div>

                <div className="flex flex-col gap-1 sm:col-span-2">
                  <dt className="text-slate-500">발생 시각</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {formatKstDateTime(
                      selectedEarthquake.timeMs,
                      '발생 시각 정보 없음',
                    )}
                  </dd>
                </div>
              </dl>

              {selectedEarthquake.depthKm !== null &&
                selectedEarthquake.depthKm < 0 && (
                  <p className="text-xs text-slate-600">
                    음수 깊이는 0으로 바꾸지 않고 원자료 값을 그대로 표시했으며, 관측
                    기준면 설정이나 깊이 추정값과 관련될 수 있습니다.
                  </p>
                )}

              <div className="pt-3 border-t border-slate-200 text-xs sm:text-sm">
                {selectedEarthquake.detailUrl ? (
                  <a
                    href={selectedEarthquake.detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <span>USGS 상세 페이지에서 자세히 보기</span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="text-slate-500">
                    유효한 USGS 상세 페이지 링크가 제공되지 않았습니다.
                  </p>
                )}
              </div>
            </div>
          ) : selectedBoundary ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-xs sm:text-sm">
              <div className="flex flex-col gap-1">
                <dt className="text-slate-500">경계 종류</dt>
                <dd className="font-medium text-slate-900">
                  {selectedBoundary.typeLabelKo}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-slate-500">원문 이름 (NAME)</dt>
                <dd className="font-medium text-slate-900">
                  {selectedBoundary.name ?? '제공된 이름 정보 없음'}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs sm:text-sm text-slate-500">
              지도에 표시된 지진 원·판 경계선 또는 지진 목록의 항목을 누르면 자세한
              정보를 확인할 수 있습니다.
            </p>
          )}
        </section>

        <ClassroomInquiryPanel />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>지진의 왕 · 중학교 과학 수업용 지도</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              지도 배경:{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-700 underline underline-offset-2 hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
              >
                © OpenStreetMap contributors
              </a>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              판 경계 자료:{' '}
              <a
                href={USGS_PLATE_BOUNDARIES_SERVICE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-700 underline underline-offset-2 hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
              >
                USGS Tectonic Plate Boundaries
              </a>{' '}
              (원자료: Peter Bird, 2003)
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
