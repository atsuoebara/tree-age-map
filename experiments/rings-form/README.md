# Rings Form / 独立ローカル試作

Runner's Ringsの有料追加機能候補。GPS / Garmin / Strava / Intervals.icu / Supabase / 決済 / 既存アプリとは完全分離。既存の本番ページ、DB、サイトマップ、Service Workerを変更しない。本フォルダは公開用ではなく、隔離したローカル検証用のみ。

## 起動 (開発環境)
1. このフォルダで `npm ci --ignore-scripts` (MediaPipe tasks-vision 0.10.21固定)。
2. 公式の [Pose Landmarker Lite モデル](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) をダウンロードし `pose_landmarker_lite.task` としてこのフォルダに置く。実行時は外部CDNに接続しない。モデルおよびWASMの商用配布条件・NOTICEの確認はリリース前に必須。
3. `npm test`、`npm start`、PCで http://127.0.0.1:8765/ を開く。ループバック専用で、動画や結果を受け取るAPIは存在しない。サーバーは固定ファイルのみ返し、POST等は拒否。CSPで外部通信・フォーム送信等を禁止。動画はblob URLでメモリ内のみ、クリア時と離脱時破棄。利用者が明示的に操作すると結果レポートPNGを生成・保存し、対応ブラウザではOSの共有シートから宛先を本人が選べる。動画・顔・名前・位置は含めない。宛先や送信はアプリで管理せず、動画の共有は別途端末側で本人の同意のもと行う。
4. 真横から撮影した、1人の全身が見える3–20秒・50MB以内の動画を選ぶ。進行方向、カメラ側の身体を指定し分析する。左右の指定は撮影者目線ではなく本人の左右。計測は10Hzのサンプルから。撮影条件の校正は未実装。

## 指標
- 画像座標をピクセル座標に変換した2D体幹前傾角度 (鉛直から進行方向へ正)、肘・膝の内角。各指標は独立した有効率・平均・範囲を表示。
- 低信頼点(visibility <0.65)、画面外、縮退ベクトルは欠損扱い。10フレーム未満または60%未満の有効率で集計を抑止。閾値は仮の工学的ガードで、臨床的な精度保証ではない。
- 練習ラベルは任意、理想角度・総合評価・個人への指導は未実装。動画の方向・撮影水平を自動判定しない。
- 角度の精度を実動画・手動計測で確認し、iPhone Safari動作、動画形式、速度、端末負荷、ネットワーク通信、モデル商用ライセンスを検証してから公開可否を判断。

## 次の工程
iPhoneの本人限定試験、計測精度と操作性確認、日英UI、必要な分析コメントの根拠整備、本人への共有機能のiPhone実機検証、購入権限と決済の独立設計。価格・課金開始は未決定。既存機能の無料提供維持。モデルを端末内で実行するため従量AI APIは不要だが、商用配布やホスティング費用0円は未確認。モデル・依存パッケージ・動画はGitへコミットしない。

公式技術資料: https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web

## 有料機能の方針（Atsuo・2026-12-17）
有料でも使いたくなるフォーム分析を目指す。今後の新規追加機能は原則有料、既存の無料機能は維持する。購入後は分析回数を極力制限しない方針。権限・体験回数のみ最小限のアカウント情報として別途管理し、動画・分析データ・GPS記録を課金管理と紐付けない。

### 確定事項（Atsuo・2026-12-18）
- Rings Crew（隊長：ドッティー）は毎月3回無料。報告ありクルーは月1回以上の報告が条件。初回のみではなく毎月更新する。
- 報告あり・報告なしのクルー区分を管理者が容易に切り替えられる設計とする。報告なしクルーの割当回数、未報告時の停止・復帰方法、月の境界等の詳細は未確定。
- 一般利用者の無料体験は初回1回または月1回の候補であり、Crewの確定条件とは別。価格・決済方式・課金開始は未決定。

この試作には権限管理・利用回数制限・報告管理・決済・課金は未導入。

## G2 preflight — 2026-12-20（公開・課金は未承認）

### 依存ライセンス・配布境界
- Google公式の [Pose Landmarker ガイド](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?hl=en) が案内する [Liteモデルカード](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) は Apache-2.0 と明記。カードのSHA-256 `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` は既存試作の Google Storage version 1 ダウンロード実物と一致。CIもこのハッシュを検証する。
- npm実物 @mediapipe/tasks-vision@0.10.21 の package.json は Apache-2.0。別個の LICENSE/NOTICE ファイルはインストール物に見当たらない。[公式リポジトリのLICENSE](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) と [開発者回答 #6306](https://github.com/google-ai-edge/mediapipe/issues/6306) に加え、配布する正確な WASM/JS の第三者表示義務を確認し、必要な帰属・ライセンス一式を添付するまでは商用配布可とは判定しない。モデル/SDKバイナリはリポジトリに追加しない。
- [GoogleのPrivacy Notice](https://developers.google.com/edge/mediapipe/solutions/privacy) は端末内入力処理と利用統計の扱いを区別している。Rings Formの外部通信遮断はSDKの一般説明ではなく、固定取得物・CSP・実ブラウザの通信記録・GETのみのサーバーで確認する。更新時に再検査する。

### iPhoneに向けた段階
1. 既存の Chromium VP8 と新規 WebKit H.264 MP4 の隔離試験。WebKitはLinux版であり、iPhone実機合格とは異なる。どちらも公式の静止画を連続フレームにした正例と無人の負例で、走行精度の証明ではない。
2. 実機限定配信の方式を別途審査。既存本番への追加・GPS/会員DB/決済を変更せず、公開URLだけで本人限定とみなさない。HTTPS、所有者に限定できる入口、停止・撤去、費用上限0円を確認してからAtsuo承認。現時点ではPCループバックのみ。共有シートは実機のHTTPS環境で検証し、利用できない場合はPNG保存を確認する。
3. Atsuoの普段の走りを真横から10秒程度、水平・全身・1人・50MB以内（3〜20秒）。iPhoneで1080p/30fps、横向きは推奨で未確定。進行方向と本人のカメラ側の身体を選ぶ。まず動画1本で、分析・中止・再試行・PNG共有/保存・離脱時破棄・時間/端末負荷を確認。
4. 精度は同じ動画の同じフレームを手動で肩/腰/肘/膝/足首に印を付けて、画像平面上の角度と照合（10以上の有効フレームを候補）。各指標の差、有効率、誤差の大きい場面を記録する。測定値が良い/悪いの判定や故障診断は行わない。許容誤差は試験前に別途合意する。動画を保存・公開・送信する試験は本人の追加承認なしに行わない。
