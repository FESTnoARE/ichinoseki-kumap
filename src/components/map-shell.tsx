"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";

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

export default function MapShell() {
  const [region, setRegion] = useState("all");
  const [period, setPeriod] = useState("30");
  const [showList, setShowList] = useState(false);
  const selected = useMemo(() => regions.find((item) => item.id === region) ?? regions[0], [region]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="一関くまマップ ホーム">
          <span className="brand-mark" aria-hidden="true">熊</span>
          <span><strong>一関くまマップ</strong><small>ICHINOSEKI BEAR WATCH</small></span>
        </a>
        <div className="topbar-meta"><span className="live-dot" />情報源の接続準備中</div>
      </header>

      <section className="intro">
        <div>
          <p className="eyebrow">LOCAL SAFETY MAP</p>
          <h1>地域のクマ情報を、<br className="mobile-break" />ひと目で確認。</h1>
          <p className="intro-copy">一関市内の出没情報を地域ごとに確認できるマップです。</p>
        </div>
        <a className="official-link" href="https://www.city.ichinoseki.iwate.jp/archive/contents-119728" target="_blank" rel="noreferrer">
          <span>市の公式情報</span><b aria-hidden="true">↗</b>
        </a>
      </section>

      <section className="filter-bar" aria-label="表示条件">
        <label className="filter-control">
          <span>表示する地域</span>
          <select value={region} onChange={(event) => setRegion(event.target.value)}>
            {regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="filter-control period-control">
          <span>期間</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="7">過去7日間</option>
            <option value="30">過去30日間</option>
            <option value="90">過去90日間</option>
            <option value="all">すべて</option>
          </select>
        </label>
        <button className={showList ? "view-toggle active" : "view-toggle"} onClick={() => setShowList(!showList)}>
          {showList ? "地図を表示" : "一覧について"}
        </button>
      </section>

      <section className="status-strip" aria-live="polite">
        <span className="status-icon">i</span>
        <p><strong>自動取得の準備中です</strong> — 現在、公式情報源との連携方法を確認しています。データが未接続のため、出没情報はまだ表示していません。</p>
      </section>

      <section className="content-grid">
        <div className="map-panel">
          <div className="panel-heading">
            <div><h2>{selected.name}</h2><p>出没情報マップ</p></div>
            <span className="map-label">MAP</span>
          </div>
          <MapView center={selected.center} zoom={selected.zoom} />
          <div className="map-legend">
            <span><i className="legend-dot sighting" />公式確認情報</span>
            <span><i className="legend-dot approximate" />概略位置</span>
            <span className="legend-note">※情報連携後に表示</span>
          </div>
        </div>

        <aside className="side-panel">
          <div className="side-heading"><h2>出没情報</h2><span className="count">— 件</span></div>
          {showList ? (
            <div className="empty-state">
              <span className="empty-icon">≡</span>
              <strong>情報一覧はまだありません</strong>
              <p>公式情報源との接続が完了すると、ここに新しい情報から表示されます。</p>
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon">⌖</span>
              <strong>表示できる情報はありません</strong>
              <p>現在はデータ取得機能を準備しています。情報がないことを示すものではありません。</p>
            </div>
          )}
          <div className="source-card">
            <span className="source-kicker">DATA SOURCE</span>
            <strong>一関市・岩手県の公式情報</strong>
            <p>出典と更新時刻を明記し、確認できた情報のみ掲載します。</p>
          </div>
        </aside>
      </section>

      <section className="notice-card">
        <span className="notice-symbol">!</span>
        <div><strong>安全に関する重要なお知らせ</strong><p>この地図は情報確認を補助するものです。掲載されていない場所でもクマが出没する可能性があります。緊急時は警察（110番）へ、人身被害が発生した場合は消防（119番）へ通報してください。</p></div>
      </section>

      <footer className="footer">
        <span>一関くまマップ <span className="footer-muted">/ 地域の安全情報</span></span>
        <a href="https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html" target="_blank" rel="noreferrer">岩手県 Bears ↗</a>
      </footer>
    </main>
  );
}
