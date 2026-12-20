# G2.1 iPhone本人限定配信候補（未配備・未承認）
2026-12-20、チャッピー案。既存本番・DB・ログイン・GPS・決済とは異なるHTTPSオリジンで検証する。
GitHub Pagesの非公開リンクやnoindexだけでは本人制限にならない。既存認証基盤を流用しない候補としてCloudflare Workers Free + Static Assetsを選定した（アカウント/契約/権限未確認）。
公式資料:
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/wrangler/configuration/

FreeはWorker呼出し10万回/日、個別静的ファイル上限25MiB、run_worker_first対象で上限到達時429となり静的配信にフォールバックしないとされる。手元の固定SDKのWASM約9.2MiB、モデル約5.5MiBはサイズ上限内。実アカウントのFree契約、追加請求が発生しない状態、資産全件のサイズ・ハッシュ、配信権限は別途確認し、料金が増える場合は中止。アカウント作成・配備・秘密発行・変更は未実施。

## ゲートと必須の配備前条件
owner-gate.mjs はダミー資産だけで試す候補。実設定ファイル・配備ワークフローを置かない。未承認で起動しない。
- Workerの静的資産バインディングASSETSを使う場合、全パスでrun_worker_first: true（除外なし）、HTMLの自動変換・404フォールバック無効、preview URL無効、別名・公開資産直URLなし。資産を別のPages等にも配備しない。
- RR_FORM_ENABLED=true、RR_FORM_HOST=専用workers.devホスト、RR_FORM_EXPIRES=UTC ISO形式の期限（7日以内）、RR_FORM_SECRET=暗号学的乱数32バイトのbase64url（43文字、パディングなし）。秘密はSecretとして登録し、GitHub・URL・ログ・文書へ残さない。Basic認証のIDはatsuo。資格情報を第三者と共有しない本人限定の暫定方式で、既存ユーザー認証とは別物。認証はすべての配信ファイルに必要。欠落/期限切れ/停止で閉じる。秘密を資産バインディングへ転送しない。
- 資産はゲートの固定一覧のみ。モデルとSDKのNOTICE・正確な第三者ライセンスを確認し、必要な表示ファイル/画面を整えてから資産一覧と監査を更新する。現段階ではバイナリの配布を許可しない。
- Workerのログ・観測機能・外部連携は無効とする。配信元には通常のHTTP接続情報が伝わり、端末内解析でもホスティング事業者にIPが伝わらないとは言えない。動画等を受けるAPIなし。CSP、no-store、GET/HEAD限定、照会文字列拒否。すでにブラウザで読み込んだ内容を遠隔消去できない点は明示する。
- まず合成資産だけで実環境の未認証・別ホスト・直接資産URL・期限切れ・停止・上限時の拒否を確認、再開と撤去も確認。ソース同一性とHTTPSを監査。商用配布条件を解決してからAtsuoに実機試験の承認を求める。実動画のアップロード・公開は行わない。
- 合成試験20項目はNodeでゲート関数のみを検証。Cloudflare実環境、Free契約、iPhone、共有シート、走行精度は未検証。

停止はRR_FORM_ENABLED=falseに変更し未認証・認証済みの新規GETが404になることを確認。必要に応じ秘密を失効させ、Workerと全資産を削除して外部から404を確認する。読み込み済みの画面は閉じる/端末の該当サイトデータを消去する。これらは実環境で未確認。

## 承認の順序
1. むせによる候補設計・ダミーテスト監査。
2. Cloudflare利用可否と無料プラン確認、実環境の合成試験についてAtsuo承認。新規アカウントや契約変更が必要ならその前に確認。
3. 第三者ライセンス・実資産一覧・実環境の停止確認 → 本人試験承認 → 普段のジョグ動画で実機確認。
