import {
  PLATE_BOUNDARY_TYPE_LIST,
} from '../lib/plateBoundaries';
import {
  DEPTH_LEGEND_ITEMS,
  getCircleRadiusFromMagnitude,
} from '../lib/usgsEarthquakes';

const MAGNITUDE_SAMPLES: Array<{ label: string; mag: number | null }> = [
  { label: '2.5 (또는 값 없음)', mag: 2.5 },
  { label: '4.5', mag: 4.5 },
  { label: '6.5', mag: 6.5 },
  { label: '8.5 이상', mag: 8.5 },
];

export function EarthquakeLegend() {
  return (
    <aside
      aria-label="지진 및 판 경계 범례"
      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-5 lg:h-full"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-slate-900">지도 범례</h2>
        <p className="text-xs text-slate-500">
          지진 원(규모·깊이)과 판 경계선(경계 종류)을 구분해 확인하세요.
        </p>
      </div>

      <section aria-label="규모 크기 범례" className="flex flex-col gap-2.5">
        <h3 className="text-xs font-semibold text-slate-800">
          1. 규모 크기 범례 (원 반지름)
        </h3>

        <ul className="flex flex-col gap-2">
          {MAGNITUDE_SAMPLES.map((sample) => {
            const radius = getCircleRadiusFromMagnitude(sample.mag);
            const diameter = Math.round(radius * 2);

            return (
              <li
                key={sample.label}
                className="flex items-center justify-between gap-3 text-xs text-slate-700"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 flex items-center justify-center shrink-0">
                    <span
                      aria-hidden="true"
                      style={{
                        width: `${diameter}px`,
                        height: `${diameter}px`,
                      }}
                      className="inline-block rounded-full border border-slate-600 bg-slate-200/80"
                    />
                  </span>
                  <span className="font-medium text-slate-800">
                    규모 {sample.label}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  반지름 {radius.toFixed(0)}px
                </span>
              </li>
            );
          })}
        </ul>

        <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
          원 크기는 시각적 비교를 위한 것이며 실제 에너지 비율이나 피해 반경을 뜻하지
          않습니다. 규모 정보가 없으면 ‘값 없음’으로 표시되며 최소 크기로 나타납니다.
        </p>
      </section>

      <section
        aria-label="지진 깊이 원 색 범례"
        className="flex flex-col gap-2.5 pt-4 border-t border-slate-200"
      >
        <h3 className="text-xs font-semibold text-slate-800">
          2. 깊이 색 범례 (지진 원 색)
        </h3>

        <ul className="flex flex-col gap-2">
          {DEPTH_LEGEND_ITEMS.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 text-xs text-slate-700"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: item.fillColor,
                    borderColor: item.strokeColor,
                  }}
                  className="w-3.5 h-3.5 rounded-full border shrink-0"
                />
                <span className="font-medium text-slate-800">{item.label}</span>
              </div>
              <span className="text-slate-500 shrink-0">{item.colorName}</span>
            </li>
          ))}
        </ul>

        <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
          깊이 색은 발생 깊이 구간 구분용입니다. 원본의 음수 깊이는 0으로 바꾸지 않고
          원자료 값을 유지하며, 기준면 설정이나 깊이 추정값과 관련될 수 있습니다.
        </p>
      </section>

      <section
        aria-label="판 경계 선 범례"
        className="flex flex-col gap-2.5 pt-4 border-t border-slate-200"
      >
        <h3 className="text-xs font-semibold text-slate-800">
          3. 판 경계 선 범례
        </h3>

        <ul className="flex flex-col gap-2">
          {PLATE_BOUNDARY_TYPE_LIST.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 text-xs text-slate-700"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <svg
                  width="36"
                  height="10"
                  viewBox="0 0 36 10"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <line
                    x1="1"
                    y1="5"
                    x2="35"
                    y2="5"
                    stroke={item.color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={item.dashArray}
                  />
                </svg>
                <span className="font-medium text-slate-800">{item.labelKo}</span>
              </div>
              <span className="text-slate-500 shrink-0">
                {item.styleDescription}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="과학 개념 및 참고 안내"
        className="pt-4 border-t border-slate-200 mt-auto flex flex-col gap-2"
      >
        <h3 className="text-xs font-semibold text-slate-800">과학 개념 안내</h3>
        <p className="text-xs leading-relaxed text-slate-700">
          규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의
          정도입니다.
        </p>
        <p className="text-xs leading-relaxed text-slate-700">
          판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는
          미래 지진을 예측하지 않습니다.
        </p>
      </section>
    </aside>
  );
}
