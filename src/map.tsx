import React, { useEffect, useMemo, useRef, useState } from "react";
import { geoEqualEarth, geoPath } from "d3-geo";

// A local public/world.json wins; otherwise Natural Earth borders from the world-atlas package on a CDN.
const SOURCES = ["/world.json", "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json"];

function fromTopology(t: any) {
  const { scale, translate } = t.transform;
  const arcs = t.arcs.map((arc: number[][]) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
  const ring = (ids: number[]) => ids.flatMap((i, k) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return k ? a.slice(1) : a; });
  const features = t.objects.countries.geometries.filter((g: any) => g.arcs).map((g: any) => ({ type: "Feature", id: g.id, geometry: {
    type: g.type, coordinates: g.type === "Polygon" ? g.arcs.map(ring) : g.arcs.map((p: number[][]) => p.map(ring)) } }));
  return { type: "FeatureCollection", features };
}

let cache: Promise<any> | null = null;
function loadWorld() {
  cache ??= (async () => {
    for (const url of SOURCES) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) continue;
        const data = await res.json();
        return data.type === "Topology" ? fromTopology(data) : data;
      } catch { /* try next source */ }
    }
    cache = null;
    throw new Error("no map");
  })();
  return cache;
}

const BOXES: Record<string, [number, number, number, number]> = {
  asia: [28, -10, 150, 55], europe: [-12, 35, 50, 71], africa: [-20, -36, 52, 38],
  namerica: [-130, 7, -60, 62], samerica: [-85, -56, -33, 13], oceania: [112, -47, 180, 0],
};
const W = 900, H = 480;

type Props = { continent?: string; onPick?: (num: number) => void; marks?: Record<number, string> };
export function WorldMap({ continent, onPick, marks = {} }: Props) {
  const [world, setWorld] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  useEffect(() => { setFailed(false); loadWorld().then(setWorld, () => setFailed(true)); }, [retry]);
  useEffect(() => setView({ k: 1, x: 0, y: 0 }), [continent]);

  const paths = useMemo(() => {
    if (!world) return [];
    const projection = geoEqualEarth();
    const box = continent ? BOXES[continent] : undefined;
    if (box) {
      const [w, s, e, n] = box;
      const points: number[][] = [];
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) points.push([w + ((e - w) * i) / 8, s + ((n - s) * j) / 8]);
      projection.rotate([-(w + e) / 2, 0]).fitExtent([[10, 10], [W - 10, H - 10]], { type: "MultiPoint", coordinates: points } as any);
    } else projection.fitExtent([[5, 5], [W - 5, H - 5]], { type: "Sphere" } as any);
    const path = geoPath(projection);
    return world.features.map((f: any, i: number) => ({ key: i, num: Number(f.id), d: path(f) ?? "" }));
  }, [world, continent]);

  if (failed) return <div className="card notice" role="alert">نقشه بارگذاری نشد. اتصال اینترنت را بررسی کن یا فایل world.json را در پوشهٔ public بگذار.
    <button onClick={() => setRetry(retry + 1)}>تلاش دوباره</button></div>;
  if (!world) return <div className="card notice">در حال بارگذاری نقشه…</div>;

  const zoom = (f: number) => setView((v) => {
    const k = Math.min(12, Math.max(1, v.k * f)), r = k / v.k;
    return k === 1 ? { k, x: 0, y: 0 } : { k, x: W / 2 - (W / 2 - v.x) * r, y: H / 2 - (H / 2 - v.y) * r };
  });
  return <div className="mapbox">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="نقشهٔ تعاملی جهان"
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current; if (!d || !e.buttons) return;
        const s = W / e.currentTarget.getBoundingClientRect().width;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (Math.hypot(dx, dy) > 6) d.moved = true;
        if (d.moved) setView((v) => ({ ...v, x: d.vx + dx * s, y: d.vy + dy * s }));
      }}>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        {paths.map((p: any) => <path key={p.key} d={p.d} data-num={p.num} className={"land " + (marks[p.num] ?? "")}
          onClick={() => { if (!drag.current?.moved && Number.isFinite(p.num)) onPick?.(p.num); }} />)}
      </g>
    </svg>
    <div className="zoom"><button aria-label="بزرگ‌نمایی" onClick={() => zoom(1.6)}>+</button><button aria-label="کوچک‌نمایی" onClick={() => zoom(1 / 1.6)}>−</button></div>
  </div>;
}
