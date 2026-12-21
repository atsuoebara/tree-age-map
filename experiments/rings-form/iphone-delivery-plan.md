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
- RR_FORM_ENABLED=true、RR_FORM_HOST=専用workers.devホスト、RR_FORM_EXPIRES=UTC ISO形式（YYYY-MM-DDTHH:mm:ss.sssZ）の期限（7日以内）、RR_FORM_SECRET=暗号学的乱数32バイトのbase64url（43文字、パディングなし）。秘密はSecretとして登録し、GitHub・URL・ログ・文書へ残さない。Basic認証のIDはatsuo。資格情報を第三者と共有しない本人限定の暫定方式で、既存ユーザー認証とは別物。認証はすべての配信ファイルに必要。欠落/期限切れ/停止で閉じる。秘密を資産バインディングへ転送しない。
- 資産はゲートの固定一覧のみ。モデルとSDKのNOTICE・正確な第三者ライセンスを確認し、必要な表示ファイル/画面を整えてから資産一覧と監査を更新する。現段階ではバイナリの配布を許可しない。
- Workerのログ・観測機能・外部連携は無効とする。配信元には通常のHTTP接続情報が伝わり、端末内解析でもホスティング事業者にIPが伝わらないとは言えない。動画等を受けるAPIなし。CSP、no-store、GET/HEAD限定、照会文字列拒否。すでにブラウザで読み込んだ内容を遠隔消去できない点は明示する。
- まず合成資産だけで実環境の未認証・別ホスト・直接資産URL・期限切れ・停止・上限時の拒否を確認、再開と撤去も確認。ソース同一性とHTTPSを監査。商用配布条件を解決してからAtsuoに実機試験の承認を求める。実動画のアップロード・公開は行わない。
- 合成試験20項目はNodeでゲート関数のみを検証。Cloudflare実環境、Free契約、iPhone、共有シート、走行精度は未検証。

停止はRR_FORM_ENABLED=falseに変更し未認証・認証済みの新規GETが404になることを確認。必要に応じ秘密を失効させ、Workerと全資産を削除して外部から404を確認する。読み込み済みの画面は閉じる/端末の該当サイトデータを消去する。これらは実環境で未確認。

## 承認の順序
1. むせによる候補設計・ダミーテスト監査。
2. Cloudflare利用可否と無料プラン確認、実環境の合成試験についてAtsuo承認。新規アカウントや契約変更が必要ならその前に確認。
3. 第三者ライセンス・実資産一覧・実環境の停止確認 → 本人試験承認 → 普段のジョグ動画で実機確認。

## G3.1 合成配信の準備（2026-12-21、未配備）
- 期限はUTCの正規ISO文字列のみを認め、日付のみ・オフセット指定・ミリ秒なし・存在しない日付を拒否。32バイトbase64urlの正規末尾形式を確認（秘密のランダム性そのものを検証するものではない）。静的資産への内部要求はリダイレクトを追跡せず、成功応答でもredirectedを拒否。GET/HEADすべての許可経路で期限と明示停止を試す。
- 2026-12-21、公式Wrangler/Static Assets資料を再確認。合成試験の設定レビュー項目：assets.binding=ASSETS、assets.run_worker_first=true（全パス、例外なし）、assets.html_handling=none、assets.not_found_handling=none、preview_urls=false、観測無効、専用workers.devホストのみ、初期RR_FORM_ENABLED=false。実際の設定ファイル、資格情報、デプロイコマンド、課金契約はまだ作成しない。
- 合成試験では本物のモデル・WASM・SDK・動画を一切含めず、許可資産パスと同名の短い無害なダミー内容を用いる。認証成功時はパスごとの内容・SHA-256とGET/HEADを確認、認証なし・不正パス・停止・期限切れでは本文なし、認証情報が資産に渡らないことを確認。別名/preview URLの到達不能と公開キャッシュなしも外から検査。実Free契約や実環境での上限時の動作は別途確認し、上限を実際に消費する負荷試験は行わない。
- 次に必要：既存Cloudflareアカウントの有無、Workers Free契約状況の読み取り確認（有料移行や新規作成は別承認）。SDK 0.10.21の第三者通知は未解決、1.5.0は通信試行のため未採用。実バイナリはまだ配布不可。実機検証はこの合成フェーズの合格と配布条件の解決後のみ。

## G3.2 ダミー資産の作成・検査（2026-12-22）
- c3802ea6 run 50774316043/job 156684472766: 32/32単体（ゲート27＋角度5）及び現行Chromium/WebKit、MoveNet候補の試験成功。1.5.0候補は両ブラウザのCSP通信試行で不合格、全体FAIL。実環境は未配備。
- dummy-delivery-fixture.mjs は OS 一時ディレクトリに許可10資産と同名の無害な短い文字列のみ生成する。JS/CSSはコメント、モデル/WASMは実行できない単なるテキスト、HTMLは案内のみ。各パスのサイズ・SHA-256を assets 外の DUMMY-MANIFEST.json に記録。実ファイルの読み込み・クラウド接続・配信・設定ファイル・秘密情報なし。生成物は試験後に削除する。実物のモデルは絶対にコピーしない。
- ローカル試験：合成バインディングを通して全許可パスの GET/HEAD の内容・指紋・長さ、認証なし拒否、manifestやゲート/設定への到達拒否を確認。28/28ゲート試験成功。Cloudflare側の実際の認証・配信・課金は別途承認と実環境検査が必要。

## G3.3 実環境ダミー試験の承認と配備設定（2026-12-22）
- むせからHEAD a4102e6cの条件付き合格、Atsuoからダミーのみの実環境試験承認を受領。実モデル配信・公開・マージ・課金・iPhone/精度試験は未承認。
- dummy-deployment-preflight.mjs は新規ランダム名の停止状態の一時ディレクトリを生成する。10ダミー資産のみ、ゲート正本コピー、wrangler.jsonと照合用ハッシュ。assets.run_worker_first=true、html/not_found handling none、preview_urls=false、専用workers.devのみ（routes=[]）、observability/logs/traces/issues無効、初期RR_FORM_ENABLED=false。他のサービスbinding、アカウントID、秘密、期限、実モデルなし。実Cloudflare上での設定反映とWranglerスキーマ互換性は未確認。既存Worker名に上書きしない。生成器は配備・認証を全く行わない。
- 配備時にはまずFree契約を再確認し、専用ホスト・管理画面で全パスworker-first/previewなし/ログ設定を確認。秘密は32ランダムバイト、Cloudflare Secret以外に永続化せず、期限は1〜2日。停止状態で外部から拒否とダミー10件の配備指紋を照合し、確認後のみ短時間有効化。GET/HEAD/POST/未知パス、別ホスト、期限/停止/撤去を検査し、利用量・請求確認まで実施。上限負荷試験は行わない。管理画面認証未成立の場合は配備しない。
- ローカルゲート試験29/29合格。Cloudflare実環境試験は未実行。
