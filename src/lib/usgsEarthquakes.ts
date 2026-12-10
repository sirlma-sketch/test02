export type PeriodKey = 'day' | 'week' | 'month';

export type DepthFilterKey =
  | 'all'
  | 'shallow'
  | 'intermediate'
  | 'deep'
  | 'unknown';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  url: string;
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  {
    key: 'day',
    label: '최근 24시간',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  },
  {
    key: 'week',
    label: '최근 7일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  },
  {
    key: 'month',
    label: '최근 30일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  },
];

export const DEFAULT_PERIOD: PeriodKey = 'week';
export const DEFAULT_MIN_MAGNITUDE = 2.5;
export const DEFAULT_DEPTH_FILTER: DepthFilterKey = 'all';

export const MIN_MAGNITUDE_OPTIONS: number[] = [
  2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0,
];

export const DEPTH_FILTER_OPTIONS: Array<{
  key: DepthFilterKey;
  label: string;
}> = [
  { key: 'all', label: '전체' },
  { key: 'shallow', label: '70km 미만' },
  { key: 'intermediate', label: '70~300km 미만' },
  { key: 'deep', label: '300km 이상' },
  { key: 'unknown', label: '정보 없음' },
];

export function getPeriodOption(period: PeriodKey): PeriodOption {
  return (
    PERIOD_OPTIONS.find((item) => item.key === period) ?? PERIOD_OPTIONS[1]
  );
}

export function getDepthFilterLabel(depthFilter: DepthFilterKey): string {
  return (
    DEPTH_FILTER_OPTIONS.find((item) => item.key === depthFilter)?.label ?? '전체'
  );
}

export interface EarthquakeItem {
  id: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  mag: number | null;
  magType: string | null;
  place: string | null;
  timeMs: number | null;
  detailUrl: string | null;
}

export interface ParsedUsgsFeed {
  earthquakes: EarthquakeItem[];
  excludedCount: number;
  generatedAtMs: number | null;
}

export type DepthBandKey = 'shallow' | 'intermediate' | 'deep' | 'unknown';

export interface DepthStyleInfo {
  key: DepthBandKey;
  label: string;
  colorName: string;
  fillColor: string;
  strokeColor: string;
}

export const DEPTH_LEGEND_ITEMS: DepthStyleInfo[] = [
  {
    key: 'shallow',
    label: '70 km 미만',
    colorName: '주황색',
    fillColor: '#f97316',
    strokeColor: '#c2410c',
  },
  {
    key: 'intermediate',
    label: '70 km 이상 300 km 미만',
    colorName: '파란색',
    fillColor: '#2563eb',
    strokeColor: '#1d4ed8',
  },
  {
    key: 'deep',
    label: '300 km 이상',
    colorName: '보라색',
    fillColor: '#9333ea',
    strokeColor: '#7e22ce',
  },
  {
    key: 'unknown',
    label: '깊이 정보 없음',
    colorName: '회색',
    fillColor: '#64748b',
    strokeColor: '#475569',
  },
];

export function filterEarthquakes(
  earthquakes: EarthquakeItem[],
  minMagnitude: number,
  depthFilter: DepthFilterKey,
): EarthquakeItem[] {
  return earthquakes.filter((eq) => {
    if (minMagnitude > DEFAULT_MIN_MAGNITUDE) {
      if (eq.mag === null || eq.mag < minMagnitude) {
        return false;
      }
    } else if (eq.mag !== null && eq.mag < DEFAULT_MIN_MAGNITUDE) {
      return false;
    }

    switch (depthFilter) {
      case 'shallow':
        return eq.depthKm !== null && eq.depthKm < 70;
      case 'intermediate':
        return eq.depthKm !== null && eq.depthKm >= 70 && eq.depthKm < 300;
      case 'deep':
        return eq.depthKm !== null && eq.depthKm >= 300;
      case 'unknown':
        return eq.depthKm === null;
      case 'all':
      default:
        return true;
    }
  });
}

export function getCircleRadiusFromMagnitude(mag: number | null): number {
  if (mag === null || !Number.isFinite(mag)) {
    return 4;
  }
  return Math.max(4, Math.min(22, 4 + (mag - 2.5) * 3));
}

export function getDepthStyleInfo(depthKm: number | null): DepthStyleInfo {
  if (depthKm === null || !Number.isFinite(depthKm)) {
    return DEPTH_LEGEND_ITEMS[3];
  }
  if (depthKm < 70) {
    return DEPTH_LEGEND_ITEMS[0];
  }
  if (depthKm < 300) {
    return DEPTH_LEGEND_ITEMS[1];
  }
  return DEPTH_LEGEND_ITEMS[2];
}

export function getMaxValidMagnitude(earthquakes: EarthquakeItem[]): number | null {
  let maxMag: number | null = null;
  for (const eq of earthquakes) {
    if (eq.mag !== null && Number.isFinite(eq.mag)) {
      if (maxMag === null || eq.mag > maxMag) {
        maxMag = eq.mag;
      }
    }
  }
  return maxMag;
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeUsgsHttpsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    const isUsgsHost = hostname === 'usgs.gov' || hostname.endsWith('.usgs.gov');
    if (!isUsgsHost) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function formatKstDateTime(
  timestampMs: number | null,
  fallback = '시각 정보 없음',
): string {
  if (timestampMs === null || !Number.isFinite(timestampMs)) {
    return fallback;
  }
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }
  const formatted = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted} (한국시간 KST)`;
}

export function formatMagnitude(mag: number | null, magType: string | null): string {
  if (mag === null) {
    return '값 없음';
  }
  const magText = mag.toFixed(1);
  return magType ? `${magText} (${magType})` : magText;
}

export function formatDepthKm(depthKm: number | null): string {
  if (depthKm === null) {
    return '깊이 정보 없음';
  }
  return `${depthKm.toFixed(1)} km`;
}

export function parseUsgsEarthquakeFeed(payload: unknown): ParsedUsgsFeed {
  if (!payload || typeof payload !== 'object') {
    throw new Error('올바르지 않은 GeoJSON 응답 형식입니다.');
  }

  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.features)) {
    throw new Error('GeoJSON features 목록을 찾을 수 없습니다.');
  }

  const metadata =
    record.metadata && typeof record.metadata === 'object'
      ? (record.metadata as Record<string, unknown>)
      : null;
  const generatedAtMs = metadata ? toFiniteNumber(metadata.generated) : null;

  const earthquakes: EarthquakeItem[] = [];
  let excludedCount = 0;

  record.features.forEach((rawFeature, index) => {
    if (!rawFeature || typeof rawFeature !== 'object') {
      return;
    }
    const feature = rawFeature as Record<string, unknown>;
    const properties =
      feature.properties && typeof feature.properties === 'object'
        ? (feature.properties as Record<string, unknown>)
        : null;

    if (!properties || properties.type !== 'earthquake') {
      return;
    }

    const geometry =
      feature.geometry && typeof feature.geometry === 'object'
        ? (feature.geometry as Record<string, unknown>)
        : null;
    const coords =
      geometry && geometry.type === 'Point' && Array.isArray(geometry.coordinates)
        ? geometry.coordinates
        : null;

    if (!coords || coords.length < 2) {
      excludedCount += 1;
      return;
    }

    // GeoJSON coordinates order: [longitude, latitude, depth]
    const lng = toFiniteNumber(coords[0]);
    const lat = toFiniteNumber(coords[1]);

    if (
      lng === null ||
      lat === null ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      excludedCount += 1;
      return;
    }

    // Keep raw depth number as-is (including negative values; never coerce null to 0)
    const depthKm = coords.length >= 3 ? toFiniteNumber(coords[2]) : null;
    const id =
      toNonEmptyString(feature.id) ??
      `eq-${index}-${lat.toFixed(4)}-${lng.toFixed(4)}`;

    earthquakes.push({
      id,
      lat,
      lng,
      depthKm,
      mag: toFiniteNumber(properties.mag),
      magType: toNonEmptyString(properties.magType),
      place: toNonEmptyString(properties.place),
      timeMs: toFiniteNumber(properties.time),
      detailUrl: sanitizeUsgsHttpsUrl(properties.url),
    });
  });

  return {
    earthquakes,
    excludedCount,
    generatedAtMs,
  };
}
