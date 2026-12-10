import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  PLATE_BOUNDARY_STYLES,
  PLATE_BOUNDARY_TYPE_LIST,
  type PlateBoundaryFeatureProps,
  type PlateBoundaryTypeKey,
  type PlateFeatureCollectionByType,
  type PlateVisibilityMap,
  type SelectedPlateBoundary,
} from '../lib/plateBoundaries';
import {
  type EarthquakeItem,
  formatDepthKm,
  formatKstDateTime,
  getCircleRadiusFromMagnitude,
  getDepthStyleInfo,
} from '../lib/usgsEarthquakes';

export const INITIAL_CENTER: [number, number] = [20, 0];
export const INITIAL_ZOOM = 2;
const MIN_ZOOM = 2;
const MAX_ZOOM = 18;
const ZOOM_SNAP = 1;

const PLATE_BOUNDARIES_PANE = 'plateBoundariesPane';
const EARTHQUAKES_PANE = 'earthquakesPane';

export interface MapViewportState {
  lat: number;
  lng: number;
  zoom: number;
}

export interface FocusEarthquakeSignal {
  earthquake: EarthquakeItem;
  seq: number;
}

interface WorldMapProps {
  resetSignal: number;
  focusEarthquakeSignal?: FocusEarthquakeSignal | null;
  earthquakes: EarthquakeItem[];
  plateDataByType: PlateFeatureCollectionByType | null;
  showPlateBoundaries: boolean;
  plateVisibility: PlateVisibilityMap;
  onViewportChange?: (viewport: MapViewportState) => void;
  onSelectEarthquake?: (earthquake: EarthquakeItem) => void;
  onSelectPlateBoundary?: (boundary: SelectedPlateBoundary) => void;
}

function createPopupRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'flex items-baseline justify-between gap-3 text-xs leading-5';

  const labelEl = document.createElement('span');
  labelEl.className = 'text-slate-500 shrink-0';
  labelEl.textContent = label;

  const valueEl = document.createElement('span');
  valueEl.className = 'text-slate-900 font-medium text-right break-words';
  valueEl.textContent = value;

  row.append(labelEl, valueEl);
  return row;
}

function buildSafeEarthquakePopupElement(eq: EarthquakeItem): HTMLDivElement {
  const depthInfo = getDepthStyleInfo(eq.depthKm);

  const wrapper = document.createElement('div');
  wrapper.className = 'min-w-[230px] max-w-[280px] py-0.5 text-slate-900';

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold text-slate-900 leading-snug mb-2 break-words';
  title.textContent = eq.place ?? '위치 설명 없음';
  wrapper.appendChild(title);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-1 border-t border-slate-200 pt-2';

  list.appendChild(
    createPopupRow('규모', eq.mag !== null ? eq.mag.toFixed(1) : '값 없음'),
  );
  if (eq.magType) {
    list.appendChild(createPopupRow('규모 종류', eq.magType));
  }
  list.appendChild(createPopupRow('깊이', formatDepthKm(eq.depthKm)));
  list.appendChild(
    createPopupRow('깊이 구간', `${depthInfo.label} (${depthInfo.colorName})`),
  );
  list.appendChild(
    createPopupRow(
      '발생 시각',
      formatKstDateTime(eq.timeMs, '발생 시각 정보 없음'),
    ),
  );
  wrapper.appendChild(list);

  if (eq.depthKm !== null && eq.depthKm < 0) {
    const negNote = document.createElement('p');
    negNote.className = 'mt-2 text-[11px] leading-4 text-slate-500';
    negNote.textContent =
      '음수 깊이는 원자료 값을 유지한 것으로, 기준면 설정이나 깊이 추정값과 관련될 수 있습니다.';
    wrapper.appendChild(negNote);
  }

  const footer = document.createElement('div');
  footer.className = 'mt-2.5 pt-2 border-t border-slate-200 text-xs';

  if (eq.detailUrl) {
    const link = document.createElement('a');
    link.href = eq.detailUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className =
      'font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900';
    link.textContent = 'USGS 상세 페이지 보기';
    footer.appendChild(link);
  } else {
    const notice = document.createElement('span');
    notice.className = 'text-slate-500';
    notice.textContent = '유효한 USGS 상세 페이지 링크가 없습니다.';
    footer.appendChild(notice);
  }

  wrapper.appendChild(footer);
  return wrapper;
}

function buildSafeBoundaryPopupElement(
  props: PlateBoundaryFeatureProps,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'min-w-[210px] max-w-[260px] py-0.5 text-slate-900';

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold text-slate-900 leading-snug mb-2';
  title.textContent = props.typeLabelKo;
  wrapper.appendChild(title);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-1 border-t border-slate-200 pt-2';

  list.appendChild(createPopupRow('경계 종류', props.typeLabelKo));
  list.appendChild(
    createPopupRow(
      '경계 이름(NAME)',
      props.name ?? '제공된 이름 정보 없음',
    ),
  );
  wrapper.appendChild(list);

  return wrapper;
}

export function WorldMap({
  resetSignal,
  focusEarthquakeSignal,
  earthquakes,
  plateDataByType,
  showPlateBoundaries,
  plateVisibility,
  onViewportChange,
  onSelectEarthquake,
  onSelectPlateBoundary,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const earthquakeLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const plateLayersByTypeRef = useRef<
    Partial<Record<PlateBoundaryTypeKey, L.GeoJSON>>
  >({});
  const builtPlateDataRef = useRef<PlateFeatureCollectionByType | null>(null);

  const onViewportChangeRef = useRef(onViewportChange);
  const onSelectEarthquakeRef = useRef(onSelectEarthquake);
  const onSelectPlateBoundaryRef = useRef(onSelectPlateBoundary);

  onViewportChangeRef.current = onViewportChange;
  onSelectEarthquakeRef.current = onSelectEarthquake;
  onSelectPlateBoundaryRef.current = onSelectPlateBoundary;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomSnap: ZOOM_SNAP,
      zoomDelta: ZOOM_SNAP,
      scrollWheelZoom: true,
      attributionControl: true,
    });

    // Keep plate boundaries strictly below earthquake circle markers so markers stay clickable
    const platePane = map.createPane(PLATE_BOUNDARIES_PANE);
    platePane.style.zIndex = '390';

    const earthquakePane = map.createPane(EARTHQUAKES_PANE);
    earthquakePane.style.zIndex = '450';

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: MAX_ZOOM,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map);

    const earthquakeLayer = L.layerGroup().addTo(map);
    earthquakeLayerRef.current = earthquakeLayer;

    const handleWheelCapture = (event: WheelEvent) => {
      if (event.deltaY > 0 && map.getZoom() - ZOOM_SNAP < map.getMinZoom()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheelCapture, {
      capture: true,
      passive: false,
    });

    const syncViewportState = () => {
      const center = map.getCenter();
      onViewportChangeRef.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
      });
    };

    map.on('moveend zoomend', syncViewportState);
    syncViewportState();

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('wheel', handleWheelCapture, {
        capture: true,
      });
      map.off('moveend zoomend', syncViewportState);
      earthquakeLayer.clearLayers();
      earthquakeLayerRef.current = null;
      markersByIdRef.current.clear();
      for (const key of Object.keys(
        plateLayersByTypeRef.current,
      ) as PlateBoundaryTypeKey[]) {
        plateLayersByTypeRef.current[key]?.remove();
      }
      plateLayersByTypeRef.current = {};
      builtPlateDataRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Build reusable L.GeoJSON layers once when plate boundary data is loaded
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !plateDataByType || builtPlateDataRef.current === plateDataByType) {
      return;
    }

    for (const key of Object.keys(
      plateLayersByTypeRef.current,
    ) as PlateBoundaryTypeKey[]) {
      plateLayersByTypeRef.current[key]?.remove();
    }
    plateLayersByTypeRef.current = {};

    for (const styleCfg of PLATE_BOUNDARY_TYPE_LIST) {
      const collection = plateDataByType[styleCfg.key];
      const geoLayer = L.geoJSON(collection, {
        pane: PLATE_BOUNDARIES_PANE,
        style: () => ({
          pane: PLATE_BOUNDARIES_PANE,
          color: styleCfg.color,
          weight: styleCfg.weight,
          opacity: styleCfg.opacity,
          dashArray: styleCfg.dashArray,
          lineCap: 'round',
          lineJoin: 'round',
        }),
        onEachFeature: (feature, layer) => {
          const props = feature.properties as PlateBoundaryFeatureProps;
          layer.bindPopup(() => buildSafeBoundaryPopupElement(props), {
            maxWidth: 280,
          });
          layer.on('click', () => {
            onSelectPlateBoundaryRef.current?.({
              name: props.name,
              typeKey: props.typeKey,
              typeLabelKo: props.typeLabelKo,
            });
          });
        },
      });

      plateLayersByTypeRef.current[styleCfg.key] = geoLayer;
    }

    builtPlateDataRef.current = plateDataByType;
  }, [plateDataByType]);

  // Reuse stored L.GeoJSON layers when toggling overall or per-type visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    for (const styleCfg of PLATE_BOUNDARY_TYPE_LIST) {
      const layer = plateLayersByTypeRef.current[styleCfg.key];
      if (!layer) {
        continue;
      }
      const shouldShow =
        showPlateBoundaries && plateVisibility[styleCfg.key];

      if (shouldShow) {
        if (!map.hasLayer(layer)) {
          layer.addTo(map);
        }
      } else if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    }
  }, [plateDataByType, showPlateBoundaries, plateVisibility]);

  useEffect(() => {
    const layerGroup = earthquakeLayerRef.current;
    if (!layerGroup) {
      return;
    }

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    const sortedForDisplay = [...earthquakes].sort(
      (a, b) =>
        getCircleRadiusFromMagnitude(b.mag) - getCircleRadiusFromMagnitude(a.mag),
    );

    sortedForDisplay.forEach((eq) => {
      const radius = getCircleRadiusFromMagnitude(eq.mag);
      const depthStyle = getDepthStyleInfo(eq.depthKm);

      // Leaflet circleMarker expects [latitude, longitude]
      const marker = L.circleMarker([eq.lat, eq.lng], {
        pane: EARTHQUAKES_PANE,
        radius,
        color: depthStyle.strokeColor,
        weight: 1.5,
        fillColor: depthStyle.fillColor,
        fillOpacity: 0.72,
      });

      marker.bindPopup(() => buildSafeEarthquakePopupElement(eq), {
        maxWidth: 300,
      });

      marker.on('click', () => {
        onSelectEarthquakeRef.current?.(eq);
      });

      markersByIdRef.current.set(eq.id, marker);
      marker.addTo(layerGroup);
    });
  }, [earthquakes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusEarthquakeSignal) {
      return;
    }

    const { earthquake } = focusEarthquakeSignal;
    let cancelled = false;

    const rafId = window.requestAnimationFrame(() => {
      if (cancelled || !mapRef.current) {
        return;
      }
      map.invalidateSize({ animate: false });
      const marker = markersByIdRef.current.get(earthquake.id);
      const targetZoom = Math.max(map.getZoom(), 5);
      const currentCenter = map.getCenter();
      const sameZoom = map.getZoom() === targetZoom;
      const closeEnough =
        Math.abs(currentCenter.lat - earthquake.lat) < 0.0001 &&
        Math.abs(currentCenter.lng - earthquake.lng) < 0.0001;

      if (sameZoom && closeEnough) {
        marker?.openPopup();
      } else {
        if (marker) {
          map.once('moveend', () => {
            if (!cancelled) {
              marker.openPopup();
            }
          });
        }
        map.setView([earthquake.lat, earthquake.lng], targetZoom, {
          animate: true,
        });
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [focusEarthquakeSignal]);

  useEffect(() => {
    if (resetSignal === 0 || !mapRef.current) {
      return;
    }
    mapRef.current.setView(INITIAL_CENTER, INITIAL_ZOOM, { animate: true });
  }, [resetSignal]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="세계 지진 및 판 경계 탐구 지도"
      className="relative z-0 w-full h-[420px] sm:h-[520px] lg:h-[600px]"
    />
  );
}
