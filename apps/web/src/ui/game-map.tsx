"use client";

import { geoEqualEarth, geoPath } from "d3-geo";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FeatureCollection } from "geojson";
import type { CountryId } from "@/domain/geography/country";
import type { PreparedWorldMapFeature } from "@/application/geography/map-features";
import { messages } from "@/ui/messages";

type MapView = { scale: number; x: number; y: number };
type DragStart = {
  pointerId: number;
  x: number;
  y: number;
  view: MapView;
  feature: PreparedWorldMapFeature | null;
  moved: boolean;
};

export interface MapCountrySelection {
  mapId: string;
  countryId: CountryId | null;
  label: string;
}

export interface GameMapProps {
  loadFeatures: () => Promise<readonly PreparedWorldMapFeature[]>;
  onCountrySelect?: (selection: MapCountrySelection) => void;
}

const WIDTH = 1000;
const HEIGHT = 520;
const INITIAL_VIEW: MapView = { scale: 1, x: 0, y: 0 };
const EMPTY_FEATURES: readonly PreparedWorldMapFeature[] = [];

export function GameMap({ loadFeatures, onCountrySelect }: GameMapProps) {
  const [loadResult, setLoadResult] = useState<{
    attempt: number;
    features: readonly PreparedWorldMapFeature[];
    error: string | null;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const loading = loadResult === null || loadResult.attempt !== retry;
  const features = loading ? EMPTY_FEATURES : loadResult.features;
  const error = loading ? null : loadResult.error;
  const [selected, setSelected] = useState<MapCountrySelection | null>(null);
  const [view, setView] = useState(INITIAL_VIEW);
  const dragStart = useRef<DragStart | null>(null);
  const viewRef = useRef(view);
  const suppressNextClick = useRef(false);
  const id = useId();

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    let cancelled = false;
    loadFeatures()
      .then((loadedFeatures) => {
        if (!cancelled) {
          setLoadResult({
            attempt: retry,
            features: loadedFeatures,
            error: null,
          });
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setLoadResult({
            attempt: retry,
            features: [],
            error:
              cause instanceof Error
                ? cause.message
                : messages.map.unknownLoadError,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadFeatures, retry]);

  const collection = useMemo<FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: [...features],
    }),
    [features],
  );

  const paths = useMemo(() => {
    if (features.length === 0) return [];
    const projection = geoEqualEarth().fitExtent(
      [
        [12, 12],
        [WIDTH - 12, HEIGHT - 12],
      ],
      collection,
    );
    const path = geoPath(projection);
    return features.map((feature, index) => ({
      key: feature.properties.mapId ?? `unidentified-${index}`,
      feature,
      d: path(feature) ?? "",
    }));
  }, [collection, features]);

  const selectFeature = useCallback(
    (feature: PreparedWorldMapFeature) => {
      const mapId = feature.properties.mapId;
      if (mapId === null) return;
      const selection = {
        mapId,
        countryId: feature.properties.countryId,
        label: feature.properties.label,
      };
      setSelected(selection);
      onCountrySelect?.(selection);
    },
    [onCountrySelect],
  );

  const zoom = (factor: number) => {
    setView((current) => {
      const scale = Math.min(8, Math.max(1, current.scale * factor));
      const ratio = scale / current.scale;
      return scale === 1
        ? INITIAL_VIEW
        : {
            scale,
            x: WIDTH / 2 - (WIDTH / 2 - current.x) * ratio,
            y: HEIGHT / 2 - (HEIGHT / 2 - current.y) * ratio,
          };
    });
  };

  function startPan(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 && event.pointerType !== "touch") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const target = event.target;
    const mapId =
      target instanceof SVGPathElement ? target.dataset.mapId : undefined;
    dragStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      view: viewRef.current,
      feature:
        features.find((feature) => feature.properties.mapId === mapId) ?? null,
      moved: false,
    };
  }

  function movePan(event: React.PointerEvent<SVGSVGElement>) {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return;

    const dx = ((event.clientX - start.x) * WIDTH) / bounds.width;
    const dy = ((event.clientY - start.y) * HEIGHT) / bounds.height;
    if (Math.hypot(dx, dy) > 5) start.moved = true;
    if (start.moved) {
      setView({ ...start.view, x: start.view.x + dx, y: start.view.y + dy });
    }
  }

  function finishPan(event: React.PointerEvent<SVGSVGElement>) {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    if (!start.moved && start.feature) selectFeature(start.feature);
    if (start.moved || start.feature) {
      suppressNextClick.current = true;
      window.setTimeout(() => {
        suppressNextClick.current = false;
      }, 0);
    }
    dragStart.current = null;
  }

  function chooseFromPointer(feature: PreparedWorldMapFeature) {
    if (suppressNextClick.current) {
      suppressNextClick.current = false;
      return;
    }
    selectFeature(feature);
  }

  function onMapKeyDown(
    event: React.KeyboardEvent<SVGPathElement>,
    feature: PreparedWorldMapFeature,
  ) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    selectFeature(feature);
  }

  return (
    <section aria-label={messages.map.regionLabel} className="w-full">
      {loading && (
        <p
          role="status"
          className="bg-geo-sea text-geo-ink rounded-xl px-4 py-3"
        >
          {messages.map.loading}
        </p>
      )}
      {error && (
        <div
          role="alert"
          data-map-error={error}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-900"
        >
          <p>{messages.map.loadError}</p>
          <button
            type="button"
            className="bg-geo-ink rounded-lg px-4 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => setRetry((value) => value + 1)}
          >
            {messages.map.retry}
          </button>
        </div>
      )}
      {!loading && !error && (
        <>
          <div className="bg-geo-sea relative overflow-hidden rounded-2xl">
            <svg
              id={`${id}-svg`}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="block h-auto w-full touch-none select-none"
              aria-labelledby={`${id}-title ${id}-description`}
              onPointerDown={startPan}
              onPointerMove={movePan}
              onPointerUp={finishPan}
              onPointerCancel={finishPan}
              onWheel={(event) => {
                event.preventDefault();
                zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2);
              }}
            >
              <title id={`${id}-title`}>{messages.map.title}</title>
              <desc id={`${id}-description`}>{messages.map.description}</desc>
              <g
                transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
              >
                {paths.map(({ key, feature, d }) => {
                  const mapId = feature.properties.mapId;
                  const selectable = mapId !== null;
                  const isSelected = selected?.mapId === mapId && selectable;
                  return (
                    <path
                      key={key}
                      d={d}
                      data-map-id={mapId ?? undefined}
                      data-country-id={
                        feature.properties.countryId ?? undefined
                      }
                      role={selectable ? "button" : undefined}
                      tabIndex={selectable ? 0 : undefined}
                      aria-hidden={selectable ? undefined : true}
                      aria-label={
                        selectable ? feature.properties.label : undefined
                      }
                      aria-pressed={selectable ? isSelected : undefined}
                      className={
                        selectable
                          ? `focus-visible:fill-geo-sun focus-visible:stroke-geo-ink cursor-pointer stroke-white/80 transition-colors outline-none focus-visible:stroke-[2px] ${isSelected ? "fill-geo-teal" : "fill-geo-paper hover:fill-geo-sun"}`
                          : "fill-geo-paper pointer-events-none stroke-white/80"
                      }
                      vectorEffect="non-scaling-stroke"
                      onClick={() => chooseFromPointer(feature)}
                      onKeyDown={(event) => onMapKeyDown(event, feature)}
                    />
                  );
                })}
              </g>
            </svg>
            <div
              role="group"
              className="absolute end-3 top-3 flex flex-col gap-2"
              aria-label={messages.map.zoomControls}
            >
              <button
                type="button"
                aria-label={messages.map.zoomIn}
                className="size-10 rounded-lg bg-white text-xl font-bold shadow focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => zoom(1.5)}
              >
                +
              </button>
              <button
                type="button"
                aria-label={messages.map.zoomOut}
                className="size-10 rounded-lg bg-white text-xl font-bold shadow focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => zoom(1 / 1.5)}
              >
                −
              </button>
            </div>
          </div>
          <p
            role="status"
            aria-live="polite"
            className="text-geo-ink/80 mt-3 min-h-8 text-sm"
          >
            {selected
              ? selected.countryId
                ? messages.map.selectedUnverified(selected.label)
                : messages.map.selectedWithoutRecord(selected.label)
              : messages.map.selectHint}
          </p>
          <p className="text-geo-ink/70 mt-2 text-xs">
            {messages.map.attribution}
          </p>
        </>
      )}
    </section>
  );
}
