# Architecture
更新日: 2026-12-12

## Goals
- 一関市民向けのレスポンシブPWA。
- 地域別一覧をデフォルト、地図を補助画面とする。
- 公開かつ再利用可能、または明示的に許諾された情報のみ取得。
- 出典、発生/掲載/取得日時、位置精度を保持。
- 欠落・遅延・取得不可を「出没なし」と誤認させない。
- プッシュ通知は実装しない。

## Components
1. Source adapters: 許諾済み情報源から取得し、出典情報を保持。
2. Ingestion pipeline: 検証、正規化、重複候補検出、取得状態記録。
3. Moderation pipeline: 市民投稿を公式情報の取込と分離して審査。
4. PostgreSQL/PostGIS: 事象、出典観測、情報源状態、監査履歴を保存。
5. Next.js API: 地域フィード、地図、地域マスター、情報源状態を提供。
6. PWA UI: 一覧優先、地図、詳細、出典と鮮度を表示。

## Conceptual domain model
- event: 正規化された目撃/痕跡/被害/注意情報。複数のsource_observationを持てる。
- source_observation: ある情報源に掲載された事象の記録。
- source: 発行元、正規URL、取得方式、許諾状態、想定更新間隔。
- ingestion_run: 取得試行、結果、件数、時刻、エラー概要。
- locality: 8地域と地区/町名の階層、必要なら許諾済み境界形状。
- moderation_case: 市民投稿の審査状態。
- audit_event: 訂正、撤回、統合、分割、審査履歴。

event fields:
- id, category, summary, locality_id, locality_label_original.
- observed_at nullable, published_at nullable, fetched_at, updated_at.
- verification: official / media / unverified / corroborated / corrected / withdrawn.
- location_precision: exact / block / area / region / unknown.
- latitude/longitude nullable。根拠と公開安全性がある場合のみ設定。
- status: active / corrected / withdrawn / merged.

source_observation fields:
- source_id, external_id, canonical_url, source_title, source_excerpt.
- source_published_at, source_updated_at, retrieved_at.
- raw_payload/raw_textは利用条件・保持条件が許す場合のみ。
- source_verification_class, parser_version.

citizen submission:
- category, locality/approximate locality, observed_at nullable, description, optional media.
- moderation_status, created_at。
- 投稿者連絡先/トークンは公開事象データと分離。正確な私有地座標・投稿者識別情報を公開しない。

## Initial API contract
- GET /api/sightings?region=&locality=&period=&category=: event cards, provenance, relevant source health and coverage metadata.
- GET /api/regions: 8地域と全域選択肢。
- GET /api/localities?region=: 地区/町名階層。
- GET /api/sources: 情報源状態、最終成功取得、次回確認予定。
- POST /api/submissions (P1): レート制限付き未確認投稿を受け付ける。

## Freshness and coverage
- observed_at / published_at / fetched_at を分離。
- stale閾値は情報源の更新頻度ごとに設定。
- 状態: current / stale / unavailable / permission_pending / not_integrated。
- 空結果には情報源カバレッジと状態を含める。
- 情報源の一部しか接続していない場合、無条件に「該当なし」と表示しない。

## Location and deduplication
- 8地域を第一階層、地区/町名を第二階層とする。
- 地区境界は利用許諾のある公的データのみ採用。
- 曖昧な文章を正確な座標にジオコーディングしない。
- エリア/地域情報は一般化したマーカーまたは地域ラベルで表示。
- 重複判定は情報源ごとの外部IDを優先し、外部IDがない場合は正規化内容ハッシュを使う。同一取得バッチ内では外部IDと内容ハッシュの両方で重複を除外する。異なる情報源間の同一事象統合は別工程とし、距離や文章類似だけで自動統合しない。
- 距離が近いだけで同一事象と断定しない。統合後も出典ごとの記録を保持。

## Security, privacy, safety
- Push subsystemなし。閲覧にログイン/位置情報許可は不要。
- 秘密情報はマネージドシークレットで管理し、リポジトリに保存しない。
- 市民投稿の公開前にレート制限、審査、EXIF除去、保存期間、削除方針を実装。
- 投稿者情報を公開事象から分離。
- 緊急通報サービスではない。

## Stack
Next.js App Router + TypeScript / Leaflet / PostgreSQL + PostGIS / 許諾済み情報源の定期ジョブ / PWA manifest + service worker (Web Pushなし)。

## Implemented foundation (2026-12-12)
- 旧8地域マスターと、公式の地域づくり計画を基本にした地区候補34件を実装。狐禅寺は市公式の市民センター一覧を根拠に候補へ追加。
- 旧町名・地区名の正規化と地域判定を実装。明示的な旧町名接頭辞または「地区」「地域」を伴う地区ラベルのみ地域判定し、裸の地区名など曖昧な地名は推測で分類しない。出没情報APIのフィルター解析・入力検証は純粋関数に分離し、既定値、地域推定、無効値、長すぎる地名入力を単体テストする。
- 地区候補とは別に、一関市の町字・字名148件（名称・読み仮名）をABR加工ミラーから暫定収録。正式ABRデータの町字ID・属性・CSVは未取得のため、地域対応が不明な地名は未割当とする。2027年1月下旬のCSV形式変更後に公式データと照合する。
- 出没カテゴリ・確認状態・位置精度の型とDBスキーマを定義。
- 出没情報APIは地名から推定した effectiveRegion をDB検索条件にも適用。
- アダプター出力の検証・正規化、URL/座標/日時検証、バッチ内重複除外を実装。ソース単位の実行許可ゲートとは分離し、未許諾ソースの実行は引き続き禁止。
- 取得件数・更新件数・拒否件数・部分取得警告を記録するDB項目と、出没情報の作成・訂正・撤回を記録する監査トリガーを追加。監査スナップショットにraw payloadや投稿者情報は含めない。
- サーバー専用の永続化サービスを実装。DB RPCで外部ID/内容ハッシュを原子的に照合し、PostGIS geographyをDB側で生成して追加/更新する。撤回済みレコードは通常更新で復活させない。
- 部分取得・レコード拒否がある場合は情報源を更新遅延（stale）として扱い、成功取得日時と状態をフィードAPI経由でUIに表示。DB状態の取得に失敗した場合は静的な許諾・未連携状態へフォールバックする。
- 情報源レジストリ、再利用許諾ゲート、fail-closedなアダプター契約を実装。すべてのアダプターは無効で、自動取得なし。
- 地域判定と情報源許諾ゲートの単体テストをCIで実行。

## Delivery stages
1. PWA shell and regional feed-first UX.
2. Region/locality master, feed API, source-health contract, DB model.
3. 許諾済み公式情報源アダプターを一つずつ実装。
4. 利用条件に沿ったニュース/公開情報のメタデータ・リンク連携。
5. 市民投稿と審査ワークフロー。
6. 地図改善、アクセシビリティ、監視、公開準備。
