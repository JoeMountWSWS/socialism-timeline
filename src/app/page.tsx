"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

type Event = {
  id: string;
  title: string;
  summary?: string;
  type?: string;
  startDate: string;
  endDate?: string | null;
  minZoom?: number;
  maxZoom?: number;
  tags?: string[];
  location?: string;
};

type Entity = { id: string; type: string; name: string };
type Source = { id: string; title: string; url?: string; publication?: string };
type EventFull = Event & { _embedded?: { entities?: Entity[]; sources?: Source[] } };

type EventsResponse = { total: number; page: number; pageSize: number; items: Event[] };

const ZOOM_MIN = 0;
const ZOOM_MAX = 5;

function msPerPixelForZoom(z: number) {
  // Rough mapping:
  // 0: ~50 years per 100px => 50*365d -> ms/px
  // 5: ~1 day per 10px
  const table = [
    (50 * 365 * 24 * 3600 * 1000) / 100, // z0
    (10 * 365 * 24 * 3600 * 1000) / 200, // decades
    (5 * 365 * 24 * 3600 * 1000) / 300, // 5 years
    (365 * 24 * 3600 * 1000) / 300, // 1 year
    (30 * 24 * 3600 * 1000) / 300, // 1 month
    (24 * 3600 * 1000) / 10, // 1 day per 10px
  ];
  return table[Math.min(Math.max(z, 0), 5)];
}

function yearToDate(year: number) {
  return new Date(Date.UTC(year, 0, 1));
}

function formatYear(d: Date) {
  return d.getUTCFullYear();
}

function useEvents(range: { from?: string; to?: string; zoom: number; q?: string }) {
  const [data, setData] = useState<EventsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    if (range.q) params.set("q", range.q);
    params.set("zoom", String(range.zoom));
    params.set("pageSize", "500");
    setLoading(true);
    fetch(`/api/v1/events?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setData(j))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [range.from, range.to, range.zoom, range.q]);

  return { data, loading, error };
}

const TYPE_COLOR: Record<string, string> = {
  revolution: 'border-red-500/70',
  strike: 'border-amber-400/70',
  publication: 'border-sky-400/70',
  'party-formation': 'border-emerald-400/70',
};

function EventCard({ ev, x, w, y, onClick }: { ev: Event; x: number; w: number; y: number; onClick: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      onClick={onClick}
      className={`absolute cursor-pointer select-none rounded-md border bg-background/80 backdrop-blur px-2 py-1 shadow hover:shadow-md hover:bg-background ${TYPE_COLOR[ev.type || 'publication'] ?? 'border-white/20'}`}
      style={{ left: x, top: y, width: Math.max(160, w) }}
    >
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{ev.type}</div>
      <div className="text-sm font-medium leading-snug">{ev.title}</div>
      {ev.location ? <div className="text-xs text-muted-foreground">{ev.location}</div> : null}
    </motion.div>
  );
}

export default function HomePage() {
  const [zoom, setZoom] = useState(2);
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<EventFull | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Initial total range; broaden beyond dataset for future content
  const totalFrom = useMemo(() => yearToDate(1800), []);
  const totalTo = useMemo(() => yearToDate(2030), []);
  const mpp = msPerPixelForZoom(zoom);

  const totalWidth = Math.max(1200, Math.round((+totalTo - +totalFrom) / mpp));

  const { data } = useEvents({ from: totalFrom.toISOString().slice(0, 10), to: totalTo.toISOString().slice(0, 10), zoom, q });

  // Drag to pan
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let down = false;
    let startX = 0;
    let scrollStart = 0;
    const onDown = (e: MouseEvent) => {
      down = true; startX = e.clientX; scrollStart = el.scrollLeft;
    };
    const onMove = (e: MouseEvent) => { if (!down) return; el.scrollLeft = scrollStart - (e.clientX - startX); };
    const onUp = () => { down = false; };
    el.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { el.removeEventListener('mousedown', onDown); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  // Compute positions
  const events = data?.items ?? [];
  const positioned = useMemo(() => {
    // simple lane allocation to avoid overlap
    type Item = { ev: Event; x: number; w: number; lane: number };
    const items: Item[] = [];
    const lanes: number[] = []; // store rightmost x for each lane
    const sorted = [...events].sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
    const MIN_GAP = 12;
    for (const ev of sorted) {
      const s = new Date(ev.startDate);
      const e = ev.endDate ? new Date(ev.endDate) : s;
      const x = Math.round((+s - +totalFrom) / mpp);
      const w = Math.max(16, Math.round((+e - +s) / mpp));
      let lane = 0;
      while (lane < lanes.length && lanes[lane] > x - MIN_GAP) lane++;
      if (lane === lanes.length) lanes.push(x + w);
      else lanes[lane] = x + w;
      items.push({ ev, x, w, lane });
    }
    return items.map((it) => ({ ev: it.ev, x: it.x, w: it.w, y: 8 + it.lane * 64 }));
  }, [events, mpp, totalFrom]);

  const ticks = useMemo(() => {
    const yearsPerMajor = [50, 20, 10, 5, 1, 0.25][zoom] || 10;
    const ys: number[] = [];
    for (let y = formatYear(totalFrom); y <= formatYear(totalTo); y += yearsPerMajor) ys.push(y);
    return ys;
  }, [zoom, totalFrom, totalTo]);

  // Auto-scroll to the earliest event when data/zoom changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || positioned.length === 0) return;
    const minX = Math.min(...positioned.map((p) => p.x));
    el.scrollLeft = Math.max(0, minX - el.clientWidth * 0.2);
  }, [positioned.length, positioned]);

  // Load selected event details
  useEffect(() => {
    if (!selectedId) { setSelected(null); return; }
    const params = new URLSearchParams([['include','entities'],['include','sources']]);
    fetch(`/api/v1/events/${selectedId}?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setSelected(j))
      .catch(() => setSelected(null));
  }, [selectedId]);

  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(60%_50%_at_50%_0%,hsl(210_40%_10%)_0%,hsl(220_40%_6%)_40%,hsl(240_50%_4%)_100%)] text-foreground">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-black/30 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <div className="text-lg font-semibold tracking-tight">Workers' History Timeline</div>
          <div className="ml-auto flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Zoom</span>
              <Slider value={[zoom]} min={ZOOM_MIN} max={ZOOM_MAX} step={1} onValueChange={(v) => setZoom(v[0])} className="w-40" />
            </div>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search events..."
              className="rounded-md bg-white/5 px-2 py-1 text-sm outline-none ring-1 ring-white/10 focus:ring-white/30"
            />
            <Button variant="outline" size="sm" onClick={() => { setQ(""); }}>Clear</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-none flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <div className="mb-4 text-sm text-muted-foreground">Drag to pan • Scroll container horizontally • Use zoom slider</div>
          <div ref={containerRef} className="relative w-full overflow-x-auto overflow-y-hidden border rounded-lg bg-black/20">
            <div className="relative h-[240px]" style={{ width: totalWidth }}>
              {/* Axis */}
              <div className="absolute left-0 right-0 top-4 h-[1px] bg-white/20" />
              {/* Ticks */}
              {ticks.map((y) => {
                const x = Math.round((+yearToDate(y) - +totalFrom) / mpp);
                return (
                  <div key={y} className="absolute top-0 h-full" style={{ left: x }}>
                    <div className="h-4 w-[1px] bg-white/30" />
                    <div className="mt-1 text-[10px] text-white/60">{y}</div>
                    <div className="absolute left-0 top-4 h-[1px] w-[1px] bg-transparent" />
                  </div>
                );
              })}
              {/* Events */}
              {positioned.map(({ ev, x, w, y }) => (
                <EventCard key={ev.id} ev={ev} x={x} w={w} y={y} onClick={() => setSelectedId(ev.id)} />
              ))}
            </div>
          </div>
        </div>
      </main>
      {/* Details Drawer */}
      {selected && (
        <div className="fixed inset-0 z-20 flex items-stretch justify-end bg-black/40 backdrop-blur-sm">
          <div className="h-full w-full max-w-md overflow-y-auto border-l bg-background p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-base font-semibold">{selected.title}</div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>Close</Button>
            </div>
            <div className="text-xs text-muted-foreground mb-1">{selected.type}</div>
            <div className="text-sm mb-2">{selected.summary}</div>
            <div className="text-xs text-muted-foreground">
              <div><span className="font-medium text-foreground">Start:</span> {selected.startDate}</div>
              {selected.endDate && <div><span className="font-medium text-foreground">End:</span> {selected.endDate}</div>}
              {selected.location && <div><span className="font-medium text-foreground">Location:</span> {selected.location}</div>}
            </div>
            {selected._embedded?.entities?.length ? (
              <div className="mt-4">
                <div className="text-sm font-medium mb-1">Entities</div>
                <ul className="list-disc pl-5 text-sm">
                  {selected._embedded.entities.map((e: Entity) => (
                    <li key={e.id} className="mb-1">
                      <span className="font-medium">{e.name}</span> <span className="text-xs text-muted-foreground">({e.type})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {selected._embedded?.sources?.length ? (
              <div className="mt-4">
                <div className="text-sm font-medium mb-1">Sources</div>
                <ul className="list-disc pl-5 text-sm">
                  {selected._embedded.sources.map((s: Source) => (
                    <li key={s.id} className="mb-1">
                      <a href={s.url} target="_blank" className="text-sky-400 underline underline-offset-4" rel="noreferrer">{s.title}</a>
                      {s.publication ? <span className="text-xs text-muted-foreground"> — {s.publication}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      )}
      <footer className="border-t border-white/10 bg-black/20">
        <div className="mx-auto max-w-7xl px-4 py-3 text-xs text-white/60">
          Sources include WSWS and SEP Historical Foundations. This is an educational, non-commercial prototype.
        </div>
      </footer>
    </div>
  );
}
