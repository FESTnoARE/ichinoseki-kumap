"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { REGION_OPTIONS, type RegionId } from "@/lib/regions";
import { getLocalityOptions } from "@/lib/address-localities";
import type { FeedResponse } from "@/lib/sightings/types";
import { loadPublicFeed, type PublicFilters } from "@/lib/sightings/public-client";
import { getSafeMapCoordinates, isMappablePrecision } from "@/lib/sightings/location-precision";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

const MapView = dynamic(() => import("@/components/map-view"), {
  ssr: false,
  loading: () => <div className="map-loading">地図を読み込んでいます…</div>,
});

const periods = [
  { id: "24h", label: "24時間" },
  { id: "7", label: "7日間" },
  { id: "30", label: "30日間" },
  { id: "90", label: "90日間" },
  { id: "all", label: "すべて" },
];

const categoryLabels: Record<string, string> = { sighting: "目撃", trace: "痕跡", damage: "被害", advisory: "注意情報" };
const verificationLabels: Record<string, string> = { official: "公式発表", media: "報道・公開情報", unverified: "未確認", corroborated: "複数情報で確認", corrected: "訂正済み", withdrawn: "取り下げ" };
const sourceStatusLabels: Record<string, string> = { not_integrated: "未連携", permission_pending: "許諾確認中", unavailable: "取得不可", stale: "更新遅延", current: "稼働中", freshness_unconfigured: "鮮度基準未設定" };

type Preferences = {
  region: string;
  period: string;
  locality: string;
  category: string;
  view: "list" | "map";
};

const PREFERENCES_KEY = "kumap-preferences";
const PREFERENCES_EVENT = "kumap-preferences-change";
const DEFAULT_PREFERENCES: Preferences = {
  region: "all",
  period: "7",
  locality: "",
  category: "all",
  view: "list",
};
const DEFAULT_PREFERENCES_SNAPSHOT = JSON.stringify(DEFAULT_PREFERENCES);

function getPreferencesSnapshot() {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES_SNAPSHOT;
  try {
    return window.localStorage.getItem(PREFERENCES_KEY) ?? DEFAULT_PREFERENCES_SNAPSHOT;
  } catch {
    return DEFAULT_PREFERENCES_SNAPSHOT;
  }
}

function getServerPreferencesSnapshot() {
  return DEFAULT_PREFERENCES_SNAPSHOT;
}

function subscribePreferences(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(PREFERENCES_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(PREFERENCES_EVENT, onStoreChange);
  };
}

function parsePreferences(snapshot: string): Preferences {
  try {
    const parsed = JSON.parse(snapshot) as Partial<Preferences>;
    return {
      region: REGION_OPTIONS.some((item) => item.id === parsed.region) ? parsed.region! : "all",
      period: periods.some((item) => item.id === parsed.period) ? parsed.period! : "7",
      locality: typeof parsed.locality === "string" && parsed.locality.length <= 100 && !/[\\u0000-\\u001F\\u007F-\\u009F]/.test(parsed.locality)
        ? parsed.locality
        : "",
      category: ["all", "sighting", "trace", "damage", "advisory"].includes(parsed.category ?? "")
        ? parsed.category!
        : "all",
      view: parsed.view === "map" ? "map" : "list",
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferences(patch: Partial<Preferences>) {
  const next = { ...parsePreferences(getPreferencesSnapshot()), ...patch };
  try {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(PREFERENCES_EVENT));
  } catch {
    // Browsing remains available when local storage is disabled.
  }
}

function formatDate(value: string | null) {
  if (!value) return "不明";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "不明";
  return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function MapShell() {
  const preferenceSnapshot = useSyncExternalStore(
    subscribePreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot,
  );
  const preferences = useMemo(() => parsePreferences(preferenceSnapshot), [preferenceSnapshot]);
  const { region, period, locality, category, view } = preferences;
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [errorQuery, setErrorQuery] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const selected = useMemo(
    () => REGION_OPTIONS.find((item) => item.id === region) ?? REGION_OPTIONS[0],
    [region],
  );
  const localityOptions = useMemo(
    () => getLocalityOptions(region === "all" ? undefined : region as RegionId),
    [region],
  );
  const request = useMemo(() => {
    const params = new URLSearchParams({ region, period, category });
    if (locality.trim()) params.set("locality", locality.trim());
    return {
      key: `${params.toString()}::${reloadToken}`,
      url: `/api/sightings?${params.toString()}`,
      filters: {
        region,
        locality: locality.trim(),
        period: period as PublicFilters["period"],
        category: category as PublicFilters["category"],
      },
    };
  }, [region, period, locality, category, reloadToken]);
  const loading = loadedQuery !== request.key && errorQuery !== request.key;
  const loadError = errorQuery === request.key;

  useEffect(() => {
    const controller = new AbortController();
    const feedRequest = process.env.NEXT_PUBLIC_STATIC_SITE === "true"
      ? loadPublicFeed(request.filters, controller.signal)
      : fetch(request.url, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("feed request failed");
        return (await response.json()) as FeedResponse;
      });
    feedRequest
      .then((data) => {
        setFeed(data);
        setLoadedQuery(request.key);
        setErrorQuery(null);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorQuery(request.key);
        setFeed(null);
      });
    return () => controller.abort();
  }, [request]);

  const setRegion = (value: string) => {
    const nextRegion = REGION_OPTIONS.find((item) => item.id === value);
    const availableLocalities = nextRegion && nextRegion.id !== "all"
      ? new Set(getLocalityOptions(nextRegion.id))
      : new Set<string>();
    savePreferences({
      region: value,
      locality: value === "all" || availableLocalities.has(locality) ? locality : "",
    });
  };
  const setPeriod = (value: string) => savePreferences({ period: value });
  const setLocality = (value: string) => savePreferences({ locality: value });
  const setCategory = (value: string) => savePreferences({ category: value });
  const setView = (value: "list" | "map") => savePreferences({ view: value });

  const mapPoints = useMemo(
    () => (feed?.sightings ?? []).flatMap((item) => {
      if (!isMappablePrecision(item.locationPrecision)) return [];
      const coordinates = getSafeMapCoordinates(item.coordinates, item.locationPrecision);
      if (!coordinates) return [];
      return [{
        id: item.id,
        summary: item.summary,
        locality: item.locality,
        sourceUrl: item.sourceUrl,
        coordinates,
        locationPrecision: item.locationPrecision,
      }];
    }),
    [feed],
  );
  const count = feed?.sightings.length ?? 0;

  return (
    <main className="app-shell">
      <a className="skip-link" href="#main-content">本文へスキップ</a>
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
        <a className="official-link" href="https://www.city.ichinoseki.iwate.jp/genre/shisei-jouhou/e-map/" target="_blank" rel="noreferrer">
          <span>市の公式eマップ</span><b aria-hidden="true">↗</b>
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
            <span>地区・町字</span>
            <input list="locality-prefix-options" value={locality} onChange={(event) => setLocality(event.target.value)} placeholder="例：山目町、字相去、花泉町涌津…" aria-label="地区・町字で絞り込む" />
            <datalist id="locality-prefix-options">{localityOptions.map((item) => <option key={item} value={item} />)}</datalist>
            <small className="locality-source-note">148件の町字名・読み仮名（暫定）。出典：<a href="https://www.digital.go.jp/policies/base_registry_address" target="_blank" rel="noreferrer">デジタル庁ABR</a>をもとに、<a href="https://qchizu.jp/data/addresses/pages/岩手県/一関市/" target="_blank" rel="noreferrer">全国Q地図</a>掲載一覧から検索用に整理。</small>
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
          <button type="button" className="view-toggle" onClick={() => setView(view === "list" ? "map" : "list")} aria-label={view === "list" ? "地図を表示" : "一覧を表示"} aria-pressed={view === "map"}>
            <span aria-hidden="true">{view === "list" ? "⌖" : "☷"}</span>{view === "list" ? "地図で見る" : "一覧で見る"}
          </button>
        </div>
      </section>

      <section className="feed-heading" id="main-content">
        <div><p className="eyebrow">LATEST UPDATES</p><h2>{selected.name}の情報</h2></div>
        <div className="feed-count" aria-live="polite" aria-atomic="true"><strong>{loading ? "…" : loadError ? "—" : count}</strong><span>件</span></div>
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
        <section className="map-panel" role="region" aria-label={`${selected.name}の出没情報マップ`}>
          <div className="panel-heading"><div><h2>{selected.name}</h2><p>出没情報マップ</p></div><span className="map-label">MAP</span></div>
          <MapView center={selected.center} zoom={selected.zoom} points={mapPoints} />
          {mapPoints.length > 0 && <p className="map-empty-note">円が大きいほど位置の範囲が広い概略表示です。正確な地点を示すものではありません。</p> }
          {mapPoints.length === 0 && (
            <p className="map-empty-note">
              {count > 0
                ? "一覧には情報がありますが、位置情報がないため地図には表示できません。"
                : "現在、地図に表示できる情報はありません。情報源の未連携・取得状況をご確認ください。"}
            </p>
          )}
        </section>
      ) : count > 0 ? (
        <section className="sighting-list" aria-label="出没情報一覧">
          {feed?.sightings.map((item) => (
            <article className="sighting-card" key={item.id}>
              <div className="sighting-card-top"><span className={`category-tag category-${item.category}`}>{categoryLabels[item.category] ?? "その他"}</span><span className={`verification-tag verification-${item.verification}`}>{verificationLabels[item.verification] ?? "確認状態不明"}</span></div>
              <h3>{item.summary}</h3>
              <p className="sighting-locality">{item.locality ?? "場所の詳細は不明"}</p>
              <div className="sighting-meta"><span>発生日：{formatDate(item.observedAt)}</span><span>掲載日：{formatDate(item.publishedAt)}</span><span>取得日：{formatDate(item.fetchedAt)}</span><span>出典：{item.sourceName}</span></div>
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

      <section className="sources-section" id="sources" aria-labelledby="sources-title">
        <div className="sources-heading"><div><p className="eyebrow">DATA SOURCES</p><h2 id="sources-title">情報源の状況</h2></div><span>取得・利用条件を確認して順次連携します</span></div>
        {feed?.sources.map((source) => (
          <div className="source-row" key={source.id}>
            <div className="source-main"><strong>{source.name}</strong><p>{source.note}</p><small>最終取得成功：{formatDate(source.lastFetchedAt)}</small></div>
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
