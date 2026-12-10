import type { Feature, FeatureCollection, Geometry, LineString, MultiLineString } from 'geojson';

export const USGS_PLATE_BOUNDARIES_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&outFields=NAME%2CLABEL&outSR=4326&f=geojson';

export const USGS_PLATE_BOUNDARIES_SERVICE_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer';

export type PlateBoundaryTypeKey =
  | 'convergent'
  | 'divergent'
  | 'transform'
  | 'other';

export interface PlateBoundaryStyleConfig {
  key: PlateBoundaryTypeKey;
  labelKo: string;
  styleDescription: string;
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

export const PLATE_BOUNDARY_STYLES: Record<
  PlateBoundaryTypeKey,
  PlateBoundaryStyleConfig
> = {
  convergent: {
    key: 'convergent',
    labelKo: '수렴 경계',
    styleDescription: '짙은 붉은 실선',
    color: '#991b1b',
    weight: 2.5,
    opacity: 0.9,
  },
  divergent: {
    key: 'divergent',
    labelKo: '발산 경계',
    styleDescription: '짙은 청록색 긴 점선',
    color: '#0f766e',
    weight: 2.5,
    opacity: 0.9,
    dashArray: '10 6',
  },
  transform: {
    key: 'transform',
    labelKo: '보존 경계',
    styleDescription: '짙은 회색 짧은 점선',
    color: '#334155',
    weight: 2.2,
    opacity: 0.9,
    dashArray: '3 5',
  },
  other: {
    key: 'other',
    labelKo: '기타·미분류 경계',
    styleDescription: '옅은 회색 점선',
    color: '#94a3b8',
    weight: 2,
    opacity: 0.85,
    dashArray: '4 4',
  },
};

export const PLATE_BOUNDARY_TYPE_LIST: PlateBoundaryStyleConfig[] = [
  PLATE_BOUNDARY_STYLES.convergent,
  PLATE_BOUNDARY_STYLES.divergent,
  PLATE_BOUNDARY_STYLES.transform,
  PLATE_BOUNDARY_STYLES.other,
];

export interface PlateBoundaryFeatureProps {
  name: string | null;
  rawLabel: string | null;
  typeKey: PlateBoundaryTypeKey;
  typeLabelKo: string;
}

export interface SelectedPlateBoundary {
  name: string | null;
  typeKey: PlateBoundaryTypeKey;
  typeLabelKo: string;
}

export type PlateVisibilityMap = Record<PlateBoundaryTypeKey, boolean>;

export const DEFAULT_PLATE_VISIBILITY: PlateVisibilityMap = {
  convergent: true,
  divergent: true,
  transform: true,
  other: true,
};

export type PlateFeatureCollectionByType = Record<
  PlateBoundaryTypeKey,
  FeatureCollection<LineString | MultiLineString, PlateBoundaryFeatureProps>
>;

export function translateBoundaryLabel(rawLabel: unknown): {
  typeKey: PlateBoundaryTypeKey;
  typeLabelKo: string;
  rawLabel: string | null;
} {
  const normalized =
    typeof rawLabel === 'string' ? rawLabel.trim() : '';

  switch (normalized) {
    case 'Convergent Boundary':
      return {
        typeKey: 'convergent',
        typeLabelKo: PLATE_BOUNDARY_STYLES.convergent.labelKo,
        rawLabel: normalized,
      };
    case 'Divergent Boundary':
      return {
        typeKey: 'divergent',
        typeLabelKo: PLATE_BOUNDARY_STYLES.divergent.labelKo,
        rawLabel: normalized,
      };
    case 'Transform Boundary':
      return {
        typeKey: 'transform',
        typeLabelKo: PLATE_BOUNDARY_STYLES.transform.labelKo,
        rawLabel: normalized,
      };
    default:
      return {
        typeKey: 'other',
        typeLabelKo: PLATE_BOUNDARY_STYLES.other.labelKo,
        rawLabel: normalized.length > 0 ? normalized : null,
      };
  }
}

function clampToWgs84Point(coord: unknown): [number, number] | null {
  if (!Array.isArray(coord) || coord.length < 2) {
    return null;
  }
  const lng = coord[0];
  const lat = coord[1];
  if (
    typeof lng !== 'number' ||
    typeof lat !== 'number' ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat)
  ) {
    return null;
  }
  // Reject non-WGS84 projected coordinates (e.g. Web Mercator) while allowing tiny float rounding at ±180 / ±90
  if (lng < -180.01 || lng > 180.01 || lat < -90.01 || lat > 90.01) {
    return null;
  }
  return [
    Math.max(-180, Math.min(180, lng)),
    Math.max(-90, Math.min(90, lat)),
  ];
}

/**
 * Splits a coordinate sequence whenever consecutive longitudes jump > 180 deg
 * across the antimeridian (±180°), interpolating the exact latitude at ±180°
 * so Leaflet never draws a spurious horizontal line across the world map.
 */
function splitLineAcrossAntimeridian(
  coords: unknown[],
): Array<Array<[number, number]>> {
  const validPoints: Array<[number, number]> = [];
  for (const rawPoint of coords) {
    const clamped = clampToWgs84Point(rawPoint);
    if (!clamped) {
      throw new Error('WGS84(경위도) 범위를 벗어난 판 경계 좌표가 포함되었습니다.');
    }
    validPoints.push(clamped);
  }

  if (validPoints.length < 2) {
    return [];
  }

  const segments: Array<Array<[number, number]>> = [];
  let currentSegment: Array<[number, number]> = [validPoints[0]];

  for (let i = 1; i < validPoints.length; i += 1) {
    const [lng1, lat1] = validPoints[i - 1];
    const [lng2, lat2] = validPoints[i];
    const diff = lng2 - lng1;

    if (Math.abs(diff) > 180) {
      if (diff > 180) {
        // Crosses westward over -180° to +180°
        const unwrappedDelta = diff - 360;
        const fraction =
          unwrappedDelta !== 0 ? (-180 - lng1) / unwrappedDelta : 0.5;
        const clampedT = Math.max(0, Math.min(1, fraction));
        const crossLat = lat1 + clampedT * (lat2 - lat1);

        currentSegment.push([-180, crossLat]);
        if (currentSegment.length >= 2) {
          segments.push(currentSegment);
        }
        currentSegment = [
          [180, crossLat],
          [lng2, lat2],
        ];
      } else {
        // diff < -180: crosses eastward over +180° to -180°
        const unwrappedDelta = diff + 360;
        const fraction =
          unwrappedDelta !== 0 ? (180 - lng1) / unwrappedDelta : 0.5;
        const clampedT = Math.max(0, Math.min(1, fraction));
        const crossLat = lat1 + clampedT * (lat2 - lat1);

        currentSegment.push([180, crossLat]);
        if (currentSegment.length >= 2) {
          segments.push(currentSegment);
        }
        currentSegment = [
          [-180, crossLat],
          [lng2, lat2],
        ];
      }
    } else {
      currentSegment.push([lng2, lat2]);
    }
  }

  if (currentSegment.length >= 2) {
    segments.push(currentSegment);
  }

  return segments;
}

function normalizeBoundaryGeometry(
  rawGeometry: unknown,
): LineString | MultiLineString | null {
  if (!rawGeometry || typeof rawGeometry !== 'object') {
    return null;
  }
  const geom = rawGeometry as Record<string, unknown>;

  if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
    const split = splitLineAcrossAntimeridian(geom.coordinates);
    if (split.length === 0) {
      return null;
    }
    if (split.length === 1) {
      return { type: 'LineString', coordinates: split[0] };
    }
    return { type: 'MultiLineString', coordinates: split };
  }

  if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
    const allSegments: Array<Array<[number, number]>> = [];
    for (const part of geom.coordinates) {
      if (Array.isArray(part)) {
        allSegments.push(...splitLineAcrossAntimeridian(part));
      }
    }
    if (allSegments.length === 0) {
      return null;
    }
    if (allSegments.length === 1) {
      return { type: 'LineString', coordinates: allSegments[0] };
    }
    return { type: 'MultiLineString', coordinates: allSegments };
  }

  return null;
}

function validateGeoJsonResponse(payload: unknown): {
  features: unknown[];
  exceededTransferLimit: boolean;
} {
  if (!payload || typeof payload !== 'object') {
    throw new Error('판 경계 응답이 올바른 JSON 객체가 아닙니다.');
  }

  const record = payload as Record<string, unknown>;

  if ('error' in record && record.error) {
    const errObj = record.error as Record<string, unknown>;
    const msg =
      typeof errObj.message === 'string'
        ? errObj.message
        : '서비스 오류 응답이 반환되었습니다.';
    throw new Error(`USGS 판 경계 서비스 오류: ${msg}`);
  }

  if (record.type !== 'FeatureCollection' || !Array.isArray(record.features)) {
    throw new Error('올바른 GeoJSON FeatureCollection 형식이 아닙니다.');
  }

  if (record.crs && typeof record.crs === 'object') {
    const crs = record.crs as Record<string, unknown>;
    const crsProps =
      crs.properties && typeof crs.properties === 'object'
        ? (crs.properties as Record<string, unknown>)
        : null;
    const crsName =
      crsProps && typeof crsProps.name === 'string'
        ? crsProps.name.toUpperCase()
        : '';
    if (
      crsName &&
      !crsName.includes('4326') &&
      !crsName.includes('CRS84')
    ) {
      throw new Error(`지원하지 않는 좌표계(${crsName})입니다.`);
    }
  }

  const props =
    record.properties && typeof record.properties === 'object'
      ? (record.properties as Record<string, unknown>)
      : null;

  const exceededTransferLimit =
    record.exceededTransferLimit === true ||
    props?.exceededTransferLimit === true;

  return {
    features: record.features,
    exceededTransferLimit,
  };
}

async function fetchJsonWithAbort(
  url: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/geo+json, application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

async function fetchRemainingByObjectIds(
  alreadyFetchedCount: number,
  signal?: AbortSignal,
): Promise<unknown[] | null> {
  const idsUrl =
    'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&returnIdsOnly=true&f=json';
  const idsPayload = (await fetchJsonWithAbort(idsUrl, signal)) as Record<
    string,
    unknown
  >;

  if (!idsPayload || 'error' in idsPayload || !Array.isArray(idsPayload.objectIds)) {
    return null;
  }

  const allIds = idsPayload.objectIds.filter(
    (id): id is number => typeof id === 'number' && Number.isFinite(id),
  );
  if (allIds.length <= alreadyFetchedCount) {
    return null;
  }

  const chunkSize = Math.max(100, Math.min(500, alreadyFetchedCount || 500));
  const collected: unknown[] = [];

  for (let start = 0; start < allIds.length; start += chunkSize) {
    const chunk = allIds.slice(start, start + chunkSize);
    const batchUrl = `https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?objectIds=${chunk.join(',')}&outFields=NAME%2CLABEL&outSR=4326&f=geojson`;
    const batchJson = await fetchJsonWithAbort(batchUrl, signal);
    const validated = validateGeoJsonResponse(batchJson);
    collected.push(...validated.features);
  }

  return collected;
}

export async function fetchAllPlateBoundaries(signal?: AbortSignal): Promise<{
  byType: PlateFeatureCollectionByType;
  totalFeatures: number;
}> {
  const firstPayload = await fetchJsonWithAbort(
    USGS_PLATE_BOUNDARIES_QUERY_URL,
    signal,
  );
  const firstPage = validateGeoJsonResponse(firstPayload);
  let rawFeatures: unknown[] = [...firstPage.features];

  if (firstPage.exceededTransferLimit && rawFeatures.length > 0) {
    let offset = rawFeatures.length;
    let hasMore = true;
    let pageCount = 1;
    let usedFallbackIds = false;
    const maxPages = 40;

    const firstBatchSignature = JSON.stringify(firstPage.features[0]);

    while (hasMore && pageCount < maxPages) {
      pageCount += 1;
      const pagedUrl = `${USGS_PLATE_BOUNDARIES_QUERY_URL}&resultOffset=${offset}`;
      try {
        const nextPayload = await fetchJsonWithAbort(pagedUrl, signal);
        const nextPage = validateGeoJsonResponse(nextPayload);

        if (nextPage.features.length === 0) {
          hasMore = false;
        } else if (JSON.stringify(nextPage.features[0]) === firstBatchSignature) {
          // Server ignored resultOffset; switch to OBJECTID batching
          const idBasedFeatures = await fetchRemainingByObjectIds(
            rawFeatures.length,
            signal,
          );
          if (idBasedFeatures) {
            rawFeatures = idBasedFeatures;
            usedFallbackIds = true;
          }
          hasMore = false;
        } else {
          rawFeatures.push(...nextPage.features);
          offset += nextPage.features.length;
          hasMore = nextPage.exceededTransferLimit;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // Fallback to ID-based batching if server doesn't support resultOffset
        const idBasedFeatures = await fetchRemainingByObjectIds(
          rawFeatures.length,
          signal,
        );
        if (idBasedFeatures) {
          rawFeatures = idBasedFeatures;
          usedFallbackIds = true;
        }
        hasMore = false;
      }
    }

    if (hasMore && !usedFallbackIds) {
      const idBasedFeatures = await fetchRemainingByObjectIds(
        rawFeatures.length,
        signal,
      );
      if (idBasedFeatures) {
        rawFeatures = idBasedFeatures;
      }
    }
  }

  const byType: PlateFeatureCollectionByType = {
    convergent: { type: 'FeatureCollection', features: [] },
    divergent: { type: 'FeatureCollection', features: [] },
    transform: { type: 'FeatureCollection', features: [] },
    other: { type: 'FeatureCollection', features: [] },
  };

  let totalFeatures = 0;

  for (const raw of rawFeatures) {
    if (!raw || typeof raw !== 'object') {
      continue;
    }
    const feature = raw as Record<string, unknown>;
    const normalizedGeometry = normalizeBoundaryGeometry(feature.geometry);
    if (!normalizedGeometry) {
      continue;
    }

    const props =
      feature.properties && typeof feature.properties === 'object'
        ? (feature.properties as Record<string, unknown>)
        : {};

    const rawName =
      typeof props.NAME === 'string' && props.NAME.trim().length > 0
        ? props.NAME.trim()
        : null;

    const translated = translateBoundaryLabel(props.LABEL);

    const typedFeature: Feature<
      LineString | MultiLineString,
      PlateBoundaryFeatureProps
    > = {
      type: 'Feature',
      geometry: normalizedGeometry as Geometry as LineString | MultiLineString,
      properties: {
        name: rawName,
        rawLabel: translated.rawLabel,
        typeKey: translated.typeKey,
        typeLabelKo: translated.typeLabelKo,
      },
    };

    byType[translated.typeKey].features.push(typedFeature);
    totalFeatures += 1;
  }

  return { byType, totalFeatures };
}
