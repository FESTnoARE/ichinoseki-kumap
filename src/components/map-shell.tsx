"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { LOCALITY_PREFIX_OPTIONS, REGION_OPTIONS } from "@/lib/regions";
import { useEffect, useMemo, useState } from "react";

const MapView = dynamic(() => import("@/components/map-view"), {
  ssr: false,
  loading: () => <div className="map-loading">地図を読み込んでいます…</div>,
});

const regions = [
  { id: "all", name: "一関市全域", center: [38.934, 141.126] as [number, number], zoom: 10 },
  { id: "ichinoseki", name: "一関", center: [38.934, 141.126] as [number, number], zoom: 12 },
  { id: "hanaizumi", name: "花泉", center: [38.832, 141.176] as [number, number], zoom: 12 },
  { id: "daito", name: "大東", center: [39.027, 141.327] as [number, number], zoom: 12 },
  { id: "senmaya", name: "千厩", center: [38.927, 141.338] as [number, number], zoom: 12 },
  { id: "higashiyama", name: "東山", center: [38.993, 141.249] as [number, number], zoom: 12 },
  { id: "murone", name: "室根", center: [38.923, 141.454] as [number, number], zoom: 12 },
  { id: "kawasaki", name: "川崎", center: [38.899, 141.281] as [number, number], zoom: 12 },
  { id: "fujisawa", name: "藤沢", center: [38.858, 141.352] as [number, number], zoom: 12 },
];

const periods = [
  { id: "24h", label: "24時間" },
  { id: "7", label: "7日間" },
  { id: "30", label: "30日間" },
  { id: "90", label: "90日間" },
  { id: "all", label: "すべて" },
];

type Source = { id: string; name: string; status: "not_integrated" | "permission_pending" | "unavailable" | "stale" | "current"; lastFetchedAt: string | null; note: string };
type Sighting = { id: string; category: string; summary: string; locality: string | null; observedAt: string | null; publishedAt: string | null; fetchedAt: string; verification: "official" | "media" | "unverified" | "corroborated"; sourceName: string; sourceUrl: string | null; locationPrecision: string };
type FeedResponse = { sightings: Sighting[]; sources: Source[]; coverage: { complete: boolean; message: string }; message: string };

const categoryLabels: Record<string, string> = { sighting: "目撃", trace: "痕跡", damage: "被害", advisory: "注意情報", other: "その他" };
const verificationLabels: Record<string, string> = { official: "公式発表", media: "報道・公開情報", unverified: "未確認", corroborated: "複数情報で確認" };
const sourceStatusLabels: Record<string, string> = { not_integrated: "未連携", permission_pending: "許諾確認中", unavailable: "取得不可", stale: "更新遅延", current: "取得中" };

function formatDate(value: string | null) {
  if (!value) return "不明";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "不明";
  return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function MapShell() {
  const [region, setRegion] = useState("all");
  const [period, setPeriod] = useState("7");
  const [locality, setLocality] = useState("");
  const [category, setCategory] = useState("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const selected = useMemo(() => REGION_OPTIONS.find((item) => item.id === region) ?? REGION_OPTIONS[0], [region]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("kumap-preferences");
      if (saved) {
        const parsed = JSON.parse(saved) as { region?: string; period?: string; locality?: string; category?: string; view?: "list" | "map" };
        if (parsed.region && REGION_OPTIONS.some((item) => item.id === parsed.region)) setRegion(parsed.region);
        if (parsed.period && periods.some((item) => item.id === parsed.period)) setPeriod(parsed.period);
        if (typeof parsed.locality === "string") setLocality(parsed.locality);
        if (parsed.category) setCategory(parsed.category);
        if (parsed.view === "list" || parsed.view === "map") setView(parsed.view);
      }
    } catch {
      window.localStorage.removeItem("kumap-preferences");
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("kumap-preferences", JSON.stringify({ region, period, locality, category, view }));
    } catch {
      // Browsing remains available when local storage is disabled.
    }
  }, [region, period, locality, category, view]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ region, period, category });
    if (locality.trim()) params.set("locality", locality.trim());
    setLoading(true);
    setLoadError(false);
    fetch(`/api/sightings?${params.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("feed request failed");
        return (await response.json()) as FeedResponse;
      })
      .then((data) => setFeed(data))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setLoadError(true);
        setFeed(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [region, period, locality, category, reloadToken]);

  const count = feed?.sightings.length ?? 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="一関くまマップ ホーム">
          <span className="brand-mark" aria-hidden="true">熊</span>
          <span><strong>一関くまマップ</strong><small>ICHINOSEKI BEAR WATCH</small></span>
        </Link>
        <a className="topbar-source-link" href="#sources">情報源の状況 <span aria-hidden="true">↓</span></a>
      </header>

      <section className="intro">
        <div>
          <p className="eyebrow">LOCAL BEAR INFORMATION</p>
          <h1>地域のクマ情報を、<br className="mobile-break" />すぐ確認。</h1>
          <p className="intro-copy">見たい地域の新しい情報を、一覧から手早く確認できます。</p>
        </div>
        <a className="official-link" href="https://www.city.ichinoseki.iwate.jp/archive/contents-119728" target="_blank" rel="noreferrer">
          <span>市の公式情報</span><b aria-hidden="true">↗</b>
        </a>
      </section>

      <section className="filter-panel" aria-label="情報の絞り込み">
        <div className="filter-row">
          <label className="filter-control region-control">
            <span>地域</span>
            <select value={region} onChange={(event) => setRegion(event.target.value)}>
              {REGION_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="filter-control locality-control">
            <span>地区・町名</span>
            <input list="locality-prefix-options" value={locality} onChange={(event) => setLocality(event.target.value)} placeholder="例：山目、花泉町…" aria-label="地区・町名で絞り込む" />\n            <datalist id="locality-prefix-options">{LOCALITY_PREFIX_OPTIONS.map((item) => <option key={item} value={item} />)}</datalist>
          </label>
          <label className="filter-control category-control">
            <span>情報の種類</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">すべて</option>
              <option value="sighting">目撃</option>
              <option value="trace">痕跡</option>
              <option value="damage">被害</option>
              <option value="advisory">注意情報</option>
            </select>
          </label>
        </div>
        <div className="period-row" aria-label="表示期間">
          <span className="period-label">期間</span>
          <div className="period-options">
            {periods.map((item) => (
              <button key={item.id} type="button" className={period === item.id ? "period-chip selected" : "period-chip"} aria-pressed={period === item.id} onClick={() => setPeriod(item.id)}>{item.label}</button>
            ))}
          </div>
          <button type="button" className="view-toggle" onClick={() => setView(view === "list" ? "map" : "list")} aria-label={view === "list" ? "地図を表示" : "一覧を表示"}>
            <span aria-hidden="true">{view === "list" ? "⌖" : "☷"}</span>{view === "list" ? "地図で見る" : "一覧で見る"}
          </button>
        </div>
      </section>

      <section className="feed-heading">
        <div><p className="eyebrow">LATEST UPDATES</p><h2>{selected.name}の情報</h2></div>
        <div className="feed-count"><strong>{loading ? "…" : loadError ? "—" : count}</strong><span>件</span></div>
      </section>

      {loadError ? (
        <section className="empty-state error-state" role="alert">
          <span className="empty-icon">!</span><strong>情報を読み込めませんでした</strong>
          <p>通信状態を確認して、もう一度お試しください。情報源の状態は下部からも確認できます。</p>
          <button type="button" className="retry-button" onClick={() => setReloadToken((value) => value + 1)}>再読み込み</button>
        </section>
      ) : loading ? (
        <section className="loading-state" aria-live="polite">情報を確認しています…</section>
      ) : view === "map" ? (
        <section className="map-panel">
          <div className="panel-heading"><div><h2>{selected.name}</h2><p>出没情報マップ</p></div><span className="map-label">MAP</span></div>
          <MapView center={selected.center} zoom={selected.zoom} />
          <p className="map-empty-note">現在、地図に表示できる情報はありません。情報源の未連携・取得状況をご確認ください。</p>
        </section>
      ) : count > 0 ? (
        <section className="sighting-list" aria-label="出没情報一覧">
          {feed?.sightings.map((item) => (
            <article className="sighting-card" key={item.id}>
              <div className="sighting-card-top"><span className={`category-tag category-${item.category}`}>{categoryLabels[item.category] ?? "その他"}</span><span className={`verification-tag verification-${item.verification}`}>{verificationLabels[item.verification] ?? "確認状態不明"}</span></div>
              <h3>{item.summary}</h3>
              <p className="sighting-locality">{item.locality ?? "場所の詳細は不明"}</p>
              <div className="sighting-meta"><span>発生日：{formatDate(item.observedAt)}</span><span>出典：{item.sourceName}</span></div>
              {item.sourceUrl && <a className="record-source-link" href={item.sourceUrl} target="_blank" rel="noreferrer">元の情報を確認 ↗</a>}
            </article>
          ))}
        </section>
      ) : (
        <section className="empty-state" aria-live="polite">
          <span className="empty-icon">⌕</span>
          <strong>{locality.trim() ? "この条件に一致する掲載情報はありません" : "表示できる出没情報はまだありません"}</strong>
          <p>{feed?.coverage.message ?? "情報源の収録範囲を確認してください。情報がないことは安全を意味しません。"}</p>
          <a className="empty-official-link" href="https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html" target="_blank" rel="noreferrer">岩手県の公式情報を確認 ↗</a>
        </section>
      )}

      <section className="coverage-note">
        <span className="coverage-icon">i</span>
        <p><strong>情報の見方</strong>　掲載情報がない場合も、クマがいない・安全であることを意味しません。情報源によって公開までの時間や収録範囲が異なります。</p>
      </section>

      <section className="sources-section" id="sources">
        <div className="sources-heading"><div><p className="eyebrow">DATA SOURCES</p><h2>情報源の状況</h2></div><span>取得・利用条件を確認して順次連携します</span></div>
        {feed?.sources.map((source) => (
          <div className="source-row" key={source.id}>
            <div className="source-main"><strong>{source.name}</strong><p>{source.note}</p></div>
            <span className={`source-status status-${source.status}`}>{sourceStatusLabels[source.status] ?? "未確認"}</span>
          </div>
        ))}
        {!feed && <p className="source-unavailable">情報源の状態を取得できません。</p>}
      </section>

      <section className="notice-card">
        <span className="notice-symbol">!</span>
        <div><strong>安全に関する重要なお知らせ</strong><p>このアプリは情報確認を補助するものです。クマを見かけても近づかず、刺激しないでください。差し迫った危険は警察（110番）、けが・救急は消防（119番）へ通報してください。</p></div>
      </section>

      <footer className="footer">
        <span>一関くまマップ <span className="footer-muted">/ 地域の安全情報</span></span>
        <a href="https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html" target="_blank" rel="noreferrer">岩手県 Bears ↗</a>
      </footer>
    </main>
  );
}
