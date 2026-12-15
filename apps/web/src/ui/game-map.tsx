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

type MapView = { scale: number; x: number; y: number };
type DragStart = {
  pointerId: number;
  x: number;
  y: number;
  view: MapView;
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
              cause instanceof Error ? cause.message : "نقشه بارگذاری نشد.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadFeatures, retry]);

  useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      const start = dragStart.current;
      if (!start || start.pointerId !== event.pointerId) return;
      const svg = document.getElementById(`${id}-svg`);
      const bounds = svg?.getBoundingClientRect();
      if (!bounds || bounds.width === 0 || bounds.height === 0) return;

      const dx = ((event.clientX - start.x) * WIDTH) / bounds.width;
      const dy = ((event.clientY - start.y) * HEIGHT) / bounds.height;
      if (Math.hypot(dx, dy) > 5) start.moved = true;
      if (start.moved) {
        setView({ ...start.view, x: start.view.x + dx, y: start.view.y + dy });
      }
    }

    function onPointerUp(event: PointerEvent) {
      const start = dragStart.current;
      if (!start || start.pointerId !== event.pointerId) return;
      if (start.moved) {
        suppressNextClick.current = true;
        window.setTimeout(() => {
          suppressNextClick.current = false;
        }, 0);
      }
      dragStart.current = null;
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [id]);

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
    dragStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      view: viewRef.current,
      moved: false,
    };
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
    <section aria-label="نقشهٔ تعاملی جهان" className="w-full">
      {loading && (
        <p
          role="status"
          className="bg-geo-sea text-geo-ink rounded-xl px-4 py-3"
        >
          نقشهٔ محلی در حال بارگذاری است…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-900"
        >
          <p>نقشه بارگذاری نشد: {error}</p>
          <button
            type="button"
            className="bg-geo-ink rounded-lg px-4 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => setRetry((value) => value + 1)}
          >
            تلاش دوباره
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
              onWheel={(event) => {
                event.preventDefault();
                zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2);
              }}
            >
              <title id={`${id}-title`}>نقشهٔ تعاملی جهان</title>
              <desc id={`${id}-description`}>
                برای انتخاب کشور از نشانگر یا صفحه‌کلید استفاده کنید. پس از
                بزرگ‌نمایی می‌توانید نقشه را با کشیدن جابه‌جا کنید.
              </desc>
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
              className="absolute end-3 top-3 flex flex-col gap-2"
              aria-label="کنترل‌های بزرگ‌نمایی"
            >
              <button
                type="button"
                aria-label="بزرگ‌نمایی نقشه"
                className="size-10 rounded-lg bg-white text-xl font-bold shadow focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => zoom(1.5)}
              >
                +
              </button>
              <button
                type="button"
                aria-label="کوچک‌نمایی نقشه"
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
                ? `انتخاب‌شده: ${selected.label} · رکورد مرجع هنوز تأیید نشده است.`
                : `انتخاب‌شده: ${selected.label} · در مجموعهٔ مرجع فعلی رکورد کشوری ندارد.`
              : "برای انتخاب، روی یک کشور بزنید یا با صفحه‌کلید روی نام آن بروید."}
          </p>
          <p className="text-geo-ink/70 mt-2 text-xs">
            مرزها: Natural Earth 4.1.0 · بسته‌بندی TopoJSON: world-atlas 2.0.2
            (Michael Bostock).
          </p>
        </>
      )}
    </section>
  );
}
