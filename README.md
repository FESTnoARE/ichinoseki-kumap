# 一関くまマップ

「開いたら、すぐ分かる。」一関市民向けの地域特化型クマ情報PWAです。自分の地域の最新情報を一覧で素早く確認し、必要なときだけ地図や詳細を開ける体験を目指します。

## プロダクト方針
- 対象: 一関市民。スマートフォン・PC対応PWA。
- 地域: 一関市全域、8地域、地区・町名。
- 情報: 公式発表、利用条件を満たす公開情報・報道、市民投稿。
- 初期画面: 前回選択した地域の最新一覧。地図はワンタップで切替。
- 通知: プッシュ通知なし。
- 閲覧: アカウント登録・位置情報許可なし。
- 一関メール: 現在配信されていないため情報源にしない。

## 差別化
- 地域を選べばすぐ最新情報が見える。
- 地図を操作しなくても一覧で状況を把握できる。
- 発生日・掲載日・取得日時を分けて表示。
- 公式・報道・市民投稿の確からしさを区別。
- 情報源の遅延・停止・未連携を明示。
- 情報がないことを「安全」と誤認させない。

## ドキュメント
- [Product specification](docs/product-spec.md)
- [UX design](docs/ux-design.md)
- [Architecture](docs/architecture.md)
- [Data source assessment](docs/data-sources.md)
- [Locality master](docs/locality-master.md)
- [Data access inquiry draft (not sent)](docs/data-source-access-request.md)
- [Deployment and environment](docs/deployment.md)

## 技術構成
- Next.js 16 / React 19 / TypeScript
- Leaflet / React Leaflet
- PostgreSQL + PostGIS（Supabase REST API）
- PWA manifest / service worker
- 許諾済み情報源のみ段階的にアダプターを追加

## 現在の実装状況
- 旧8地域のマスターをUI/API/DBで共通化。
- 公式の地域づくり計画を基本にした地区候補34件と旧町名prefixを実装。検索候補・表記正規化・明示的prefixによる地域推定に対応。
- 地域選択に連動して町字・地区の入力候補を絞り込み、全域では地域未確定の町字も検索できる。
- 地区候補34件とは別に、一関市の町字・字名148件（名称・読み仮名）を暫定検索マスターとして収録。デジタル庁ABRをもとにした全国Q地図掲載一覧から整理した非公式ミラー由来のデータで、町字ID・境界・地域対応は未確認。地域を確定できない地名は推測で割り当てない。
- 情報源レジストリと再利用許諾ゲートを実装。未許諾ソースの自動取得は無効。
- 出没カテゴリ・確認状態・位置精度をDBスキーマとTypeScript型で定義。
- Supabase接続設定がある場合にDBから出没情報を読むAPIを実装。未設定時は架空データを返さず空表示。
- DBに位置情報がある場合は地図上にマーカーを表示し、表示範囲を自動調整。
- CIでLint・単体テスト・依存脆弱性監査・Buildを検証。

## セットアップ
- Node.js 20.9以上
- `npm install`
- `.env.example` を `.env.local` にコピーし、必要な環境変数を設定
- `npm run dev`

データベース未接続でも画面は起動しますが、実際の出没情報は表示されません。DB接続・運用設定は [Deployment](docs/deployment.md) を参照してください。

## 安全上の注意
本アプリは情報確認の補助であり、緊急通報・避難判断の代替ではありません。表示情報がない場合も安全を意味しません。緊急時は警察・消防など公的機関へ連絡してください。
