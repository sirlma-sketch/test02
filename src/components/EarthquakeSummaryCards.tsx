import { useMemo } from 'react';
import {
  DEPTH_LEGEND_ITEMS,
  type EarthquakeItem,
  getDepthStyleInfo,
  getMaxValidMagnitude,
} from '../lib/usgsEarthquakes';

interface EarthquakeSummaryCardsProps {
  earthquakes: EarthquakeItem[];
  isLoading: boolean;
  isError: boolean;
}

export function EarthquakeSummaryCards({
  earthquakes,
  isLoading,
  isError,
}: EarthquakeSummaryCardsProps) {
  const summary = useMemo(() => {
    const maxMag = getMaxValidMagnitude(earthquakes);
    let missingMagCount = 0;

    const depthCounts = {
      shallow: 0,
      intermediate: 0,
      deep: 0,
      unknown: 0,
    };

    for (const eq of earthquakes) {
      if (eq.mag === null || !Number.isFinite(eq.mag)) {
        missingMagCount += 1;
      }
      const depthBand = getDepthStyleInfo(eq.depthKm);
      depthCounts[depthBand.key] += 1;
    }

    return {
      totalCount: earthquakes.length,
      maxMag,
      missingMagCount,
      depthCounts,
    };
  }, [earthquakes]);

  const unavailable = isLoading || isError;

  return (
    <section
      aria-label="선택 조건 지진 요약 정보"
      className="grid grid-cols-1 md:grid-cols-3 gap-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold text-slate-500">
            조건에 맞는 지진 수
          </h2>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {unavailable ? '—' : `${summary.totalCount}건`}
          </p>
        </div>
        <p className="text-xs text-slate-500">
          {isLoading
            ? '선택한 기간의 자료를 불러오는 중입니다.'
            : isError
              ? '자료를 불러오지 못해 건수를 계산할 수 없습니다.'
              : '지도·목록·요약이 동일한 필터 결과를 기준으로 표시됩니다.'}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold text-slate-500">최대 규모</h2>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {unavailable
              ? '—'
              : summary.maxMag !== null
                ? summary.maxMag.toFixed(1)
                : '해당 없음'}
          </p>
        </div>
        <p className="text-xs text-slate-500">
          {unavailable
            ? '유효한 규모 자료를 확인하는 중이거나 오류가 발생했습니다.'
            : summary.missingMagCount > 0
              ? `규모 정보 없음 ${summary.missingMagCount}건은 최댓값 계산에서 제외했습니다.`
              : summary.totalCount === 0
                ? '조건에 맞는 지진이 없어 최댓값을 계산하지 않았습니다.'
                : '유효한 규모 값을 기준으로 계산한 최댓값입니다.'}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-500">
            깊이 구간별 건수
          </h2>
          {!unavailable && summary.depthCounts.unknown > 0 && (
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              정보 없음 {summary.depthCounts.unknown}건
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {DEPTH_LEGEND_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 min-w-0"
            >
              <dt className="flex items-center gap-1.5 min-w-0 text-slate-700">
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: item.fillColor,
                    borderColor: item.strokeColor,
                  }}
                  className="w-2.5 h-2.5 rounded-full border shrink-0"
                />
                <span className="truncate">{item.label}</span>
              </dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                {unavailable ? '—' : `${summary.depthCounts[item.key]}건`}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
