import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import {
  type EarthquakeItem,
  formatDepthKm,
  formatKstDateTime,
  formatMagnitude,
  getDepthStyleInfo,
} from '../lib/usgsEarthquakes';

export type EarthquakeSortKey = 'latest' | 'magnitude';

const PAGE_SIZE = 20;

interface EarthquakeListProps {
  earthquakes: EarthquakeItem[];
  selectedEarthquakeId: string | null;
  isLoading: boolean;
  isError: boolean;
  onSelectEarthquake: (earthquake: EarthquakeItem) => void;
}

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

export function EarthquakeList({
  earthquakes,
  selectedEarthquakeId,
  isLoading,
  isError,
  onSelectEarthquake,
}: EarthquakeListProps) {
  const [sortBy, setSortBy] = useState<EarthquakeSortKey>('latest');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [earthquakes, sortBy]);

  const sortedEarthquakes = useMemo(() => {
    const copy = [...earthquakes];
    copy.sort((a, b) => {
      if (sortBy === 'magnitude') {
        const magDiff = compareNullableDesc(a.mag, b.mag);
        if (magDiff !== 0) return magDiff;
        const timeDiff = compareNullableDesc(a.timeMs, b.timeMs);
        if (timeDiff !== 0) return timeDiff;
      } else {
        const timeDiff = compareNullableDesc(a.timeMs, b.timeMs);
        if (timeDiff !== 0) return timeDiff;
        const magDiff = compareNullableDesc(a.mag, b.mag);
        if (magDiff !== 0) return magDiff;
      }
      return a.id.localeCompare(b.id);
    });
    return copy;
  }, [earthquakes, sortBy]);

  const visibleEarthquakes = useMemo(
    () => sortedEarthquakes.slice(0, visibleCount),
    [sortedEarthquakes, visibleCount],
  );

  const remainingCount = Math.max(
    0,
    sortedEarthquakes.length - visibleEarthquakes.length,
  );

  return (
    <section
      aria-label="조건에 맞는 지진 목록"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-slate-900">
            지진 목록
          </h2>
          {!isLoading && !isError && (
            <p className="text-xs sm:text-sm text-slate-600 font-mono tabular-nums">
              전체 {sortedEarthquakes.length}건 중 {visibleEarthquakes.length}건
              표시 중
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="지진 목록 정렬 기준"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
        >
          <button
            type="button"
            aria-pressed={sortBy === 'latest'}
            onClick={() => setSortBy('latest')}
            className={`min-h-[36px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'latest'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            최신순
          </button>
          <button
            type="button"
            aria-pressed={sortBy === 'magnitude'}
            onClick={() => setSortBy('magnitude')}
            className={`min-h-[36px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'magnitude'
                ? 'bg-sky-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            규모 큰 순
          </button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-600 py-4">
          선택한 기간의 지진 목록을 불러오는 중입니다...
        </p>
      ) : isError ? (
        <p className="text-sm text-rose-800 py-4">
          네트워크 오류로 지진 목록을 표시할 수 없습니다. 상단의 ‘데이터 새로고침’을
          눌러 다시 시도해 주세요.
        </p>
      ) : sortedEarthquakes.length === 0 ? (
        <p className="text-sm text-slate-600 py-4">
          현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            항목을 선택하면(클릭 또는 키보드 Enter) 지도에서 해당 위치로 이동해 원의
            팝업을 엽니다.
          </p>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleEarthquakes.map((eq) => {
              const isSelected = eq.id === selectedEarthquakeId;
              const depthStyle = getDepthStyleInfo(eq.depthKm);

              return (
                <li key={eq.id} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectEarthquake(eq)}
                    className={`w-full h-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                      isSelected
                        ? 'bg-sky-50 border-sky-400'
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-900 leading-snug break-words">
                        {eq.place ?? '위치 설명 없음'}
                      </span>
                      <MapPin
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isSelected ? 'text-sky-700' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-700">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        규모 {formatMagnitude(eq.mag, eq.magType)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: depthStyle.fillColor,
                            borderColor: depthStyle.strokeColor,
                          }}
                          className="w-2.5 h-2.5 rounded-full border shrink-0"
                        />
                        <span>
                          깊이 {formatDepthKm(eq.depthKm)} ({depthStyle.label})
                        </span>
                      </span>
                    </div>

                    <div className="text-xs font-mono tabular-nums text-slate-500 pt-2 border-t border-slate-100">
                      {formatKstDateTime(eq.timeMs, '발생 시각 정보 없음')}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {remainingCount > 0 && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                전체 {sortedEarthquakes.length}건 중 {visibleEarthquakes.length}건
                표시 중 (남은 {remainingCount}건)
              </span>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
              >
                <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  더 보기 (+{Math.min(PAGE_SIZE, remainingCount)}건)
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
