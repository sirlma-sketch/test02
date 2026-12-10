import { RotateCcw } from 'lucide-react';
import {
  DEPTH_FILTER_OPTIONS,
  type DepthFilterKey,
  MIN_MAGNITUDE_OPTIONS,
  PERIOD_OPTIONS,
  type PeriodKey,
  getDepthFilterLabel,
  getPeriodOption,
} from '../lib/usgsEarthquakes';

interface FilterBarProps {
  period: PeriodKey;
  minMagnitude: number;
  depthFilter: DepthFilterKey;
  isLoading: boolean;
  isError: boolean;
  filteredCount: number;
  totalValidCount: number;
  onPeriodChange: (period: PeriodKey) => void;
  onMinMagnitudeChange: (minMag: number) => void;
  onDepthFilterChange: (depthFilter: DepthFilterKey) => void;
  onResetFilters: () => void;
}

export function FilterBar({
  period,
  minMagnitude,
  depthFilter,
  isLoading,
  isError,
  filteredCount,
  totalValidCount,
  onPeriodChange,
  onMinMagnitudeChange,
  onDepthFilterChange,
  onResetFilters,
}: FilterBarProps) {
  const periodLabel = getPeriodOption(period).label;
  const depthLabel = getDepthFilterLabel(depthFilter);

  return (
    <section
      aria-label="지진 검색 조건 필터"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-700">기간</span>
            <div
              role="group"
              aria-label="조회 기간 선택"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {PERIOD_OPTIONS.map((option) => {
                const isActive = option.key === period;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onPeriodChange(option.key)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                      isActive
                        ? 'bg-sky-700 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="min-magnitude-select"
              className="text-xs font-semibold text-slate-700"
            >
              최소 규모
            </label>
            <select
              id="min-magnitude-select"
              value={minMagnitude.toFixed(1)}
              onChange={(event) =>
                onMinMagnitudeChange(Number(event.target.value))
              }
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm font-medium font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              {MIN_MAGNITUDE_OPTIONS.map((mag) => (
                <option key={mag} value={mag.toFixed(1)}>
                  규모 {mag.toFixed(1)} 이상
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="depth-filter-select"
              className="text-xs font-semibold text-slate-700"
            >
              깊이 구간
            </label>
            <select
              id="depth-filter-select"
              value={depthFilter}
              onChange={(event) =>
                onDepthFilterChange(event.target.value as DepthFilterKey)
              }
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              {DEPTH_FILTER_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetFilters}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 active:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>조건 초기화</span>
        </button>
      </div>

      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          <span className="font-semibold text-slate-900">현재 조건</span>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span>{periodLabel}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono tabular-nums">
            규모 {minMagnitude.toFixed(1)} 이상
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>깊이 {depthLabel}</span>
        </div>

        <div className="text-slate-700">
          {isLoading ? (
            <span className="font-medium text-sky-800">
              선택한 기간 자료를 불러오는 중...
            </span>
          ) : isError ? (
            <span className="font-medium text-rose-700">
              불러오기 실패로 지진 수를 계산할 수 없습니다.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">
                조건에 맞는 전체 지진 수:{' '}
                <span className="font-mono tabular-nums text-sky-800">
                  {filteredCount}건
                </span>
              </span>
              <span className="text-xs text-slate-500">
                (지도 화면 안쪽만이 아닌, 선택 조건에 해당하는 전체 {totalValidCount}건
                중 일치 개수)
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
