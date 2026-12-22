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

## 有料機能の方針（2026-12-17〜18の会話整理）
Atsuoの発言：「今回はお金を払ってでも使いたくなる機能」「これから増やすものは有料前提で行こう」。Rings Formは有料追加機能を前提に検討する。これは全新機能の個別価格・提供条件や課金開始の一括承認ではない。

チャッピーの設計案：既存無料機能を維持し、購入後は分析回数を極力制限しない。権限・体験回数のみ最小限のアカウント情報として別途管理し、動画・分析データ・GPS記録を課金管理と紐付けない。個別機能の有料化、購入後の利用条件、価格・決済等は別途Atsuoの判断を得る。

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


## G2.1 配信候補
本人限定HTTPS方式の選定・合成ゲート試験は [iphone-delivery-plan.md](iphone-delivery-plan.md) に記載。未配備・未承認。既存本番の変更なし。


## G2.2 SDKライセンス追加調査
[SDKライセンス調査記録](sdk-license-review.md)。旧版WASMの同一性を固定し、最新版候補は通知ファイルの存在のみ別枠で調べる。依存版の変更・新SDK実行・配備は行わない。


## G2.3 新版候補の隔離比較
固定アーカイブ1.5.0から通知内容・資産指紋・サイズを調査し、使い捨ての別ディレクトリで同じ合成動画の正負例を試験する。現行の依存版や配信ゲートは切り替えない。詳細はSDKライセンス調査記録を参照。

## G2.4 分析区間選択（2026-12-20）
- 元動画を切り出して保存することなく、真横・全身・単独人物の区間だけを指定可能にする。入力動画の3〜20秒、50MB上限は維持。1.2秒以上の区間・10Hz、集計の10有効フレームかつ60%条件は維持。時刻は元動画基準でグラフとレポートに明記する。短い区間の結果は走り全体を代表しない。人物の自動同一性確認と撮影角度自動判定は未実装。
- 実動画はチャット内で形式・適性を確認したのみで、解析精度は未検証。録画・画像・個人情報はGitやCIへ追加しない。
- HEAD d18d44f9 の Actions run 50626259044 は全体失敗。ジョブ 156214760094 の個別ステップでは現行 MediaPipe Chromium/WebKit、MoveNet geometry、MoveNet CPU候補の合成動画スモークは成功。新版SDK 1.5.0 の別ステップが失敗。MoveNet採用は未決定、速度・実動画・iPhone・配布条件は未検証。現行依存版は変更しない。

## G2.5 コマ送り表示
動画直下で分析済みサンプルの前後送り・スライダー・元動画時刻・骨格・各コマの前傾／肘／膝を確認。約10Hzの既存分析サンプルであり、30fps動画の全コマ解析ではない。シーク中・エラー・動画変更時には古い数値と骨格を表示しない。説明は測定した角度と欠損に限り、理想角度・フォームの良否・診断は示さない。レポート画像は従来の集計のみで、動画や個々のフレームは含めない。端末実機および実動画の精度確認は未実施。

## G2.6 実測時間の可視化
解析開始からモデル終了処理までの時間を端末内で実測し、モデル準備・動画シーク・推論・終了処理を内訳表示する。レポート生成や共有は含めない。進捗に経過時間を表示し、完了時のみ結果を表示する。動画変更・中止・失敗時は消去、サーバー送信・永続化なし。CIは公的静止画からの正例と黒画面の負例のみ統計をログに残す。各エンジンの正例画像は異なるため、厳密な同一素材比較ではない。Linuxのブラウザ測定値はiPhone実機速度・実走精度を保証しない。撮影中にスマホの傾きが変わる場合、画面の鉛直基準で測る前傾に誤差が生じる。撮影条件の自動判定・傾き補正は未実装。

## G2.7 連続利用の暫定安全策（本人限定試験前）
run 50633478502/job 156237362823: 現行MediaPipeの正例15サンプルでChromium 1.527秒、Linux WebKit 1.652秒。WebKitは2回目のSDK処理でout-of-bounds memory access、その後115秒ハードタイムアウト。全体不合格。SDK 1.5.0もCSP違反で不合格、MoveNet候補は別の静止画正例15サンプルで14.983秒 / 9.200秒、正負例の動作試験は合格。機種・動画や正例写真が異なるため、実走速度・精度の比較ではない。
SDKの再初期化不具合への暫定対応として、試作では1ドキュメントにつき1回のみ分析開始を許可する。完了・中止・失敗後も同一ドキュメントで再起動させず、「次の分析」で動画・レポート・計測値をクリアしページを再読み込みする。動画は再選択が必要。前後コマ送り・共有は結果表示中そのまま利用できる。再読み込み後の同じブラウザで正例→負例が実行できるか試験。これはSDKの根本修正ではなく、iPhone実機の安定性・ライセンス・本人限定配信はなお未確認。公開しない。

## G2.8 decoded frame staging
803a41be run 50638840214/job 156254147460: pinned Chromium positive→reload→negative passed (15 samples 1.127s); pinned Linux WebKit completed positive timing (1.207s) but all three metrics were missing, so negative was not reached. SDK 1.5.0 also failed privacy/positive, MoveNet Chromium passed and WebKit positive invalid despite completing negative. No claim that reload fixed WebKit. Both model families showed the WebKit positive dropout; test a separate 2D canvas containing the decoded frame instead of directly providing a live HTMLVideoElement to inference. Verify media ready state, seek completion and timestamp before copy; confidence/coverage thresholds unchanged. Candidate MoveNet adapter uses staged canvas dimensions; production/SDK/owner gate unchanged. This is a hypothesis, not established root cause. Real video, iPhone, license and hosted delivery remain pending.

## G2.9 decoder priming and dark-input guard
Diagnostic run 50682668994/job 156391572633: positive fixture first three 32x32 canvas probes all 1024 pixels nonzero in Chromium (mean ~180); all zero in Linux WebKit for MediaPipe and MoveNet (including SDK 1.5.0 trial). Empty black fixture all zero in both. This confirms black pixels reaching inference in this Linux setup, not whether iPhone Safari has the same fault. Try one bounded muted play/frame callback/pause before seeking. Independently sample staged canvas at 16x16; if sampled RGB all <=4 for every frame, fail closed with ambiguous darkness/decoding message, no result or report. Dark sampled frames are missing, not inferred, and confidence/coverage gates unchanged. No person nonblack gray fixture still expects missing metrics; separate all-black negative tests no report. This is a conservative guard, not a camera quality classifier; a small bright region may be missed and dark footage may be rejected. No model, CSP, hosting or personal video changes. Real iPhone remains unverified.

## G2.10–11 WebKitの動画表示位置（2026-12-21）
- run 50683682256: モデルなしの赤色動画はMP4/WebMとも初期・シーク後・再生中に1024/1024画素が赤。run 50684636115: 同一人物映像で画面内1024/1024有色→画面外0/1024→画面内1024/1024を再現。Linux WebKitの表示位置に起因する読み取り不具合であり、iPhone実機の証明ではない。
- 54ac8987 / run 50684979149 / job 156398883689: 現行MediaPipeのChromium/WebKitの合成動画、コマ送り、レポート保存、無人欠損、暗い動画の拒否、ローカルGETのみ、モバイル幅の試験に成功。MoveNet候補も今回の合成試験は成功したが採用未決定。SDK 1.5.0候補は両ブラウザで外部利用統計通信のCSP違反があり不合格、ジョブ全体はFAIL。旧版のライセンス上の未解決事項は変わらない。
- 分析開始時に動画全体を画面へ移動、サンプルごとに全体表示を確認。画面外の場合は中止し、分析結果を消去。リサイズやスクロールで中止する場合があり、再選択が必要。iPhone実機・精度・配布条件は未確認。
- 次の回帰試験: 初回のサンプル取得後に実際にスクロールし、分析が途中で中断され、結果・コマ表示・時間・共有・保存が残らず、再読み込みで再選択できることを検査する。


## G3.4 本人試験前のライセンス・合否基準（2026-12-22）
ダミー第4回開閉試験は独立監査受入可（run 50988927371、撤去完了）。現行SDKの上流LICENSE全文を試作画面に追加したが、組込み第三者通知は未解決。[SDK調査](sdk-license-review.md) と [iPhone試験基準案](iphone-trial-protocol.md) を参照。実資産配備は禁止継続、追加費用なし、iPhone試験・精度・課金は未承認。

## G3.5 手動参照比較（試作）
AI分析前に固定10コマに6点を入力し、欠損も固定分母に残す。手動の角度演算はAIの計測関数とは別。確定後編集不可、分析後の画面だけに比較結果を表示、データ送信や保存なし。速度/精度の合否は暫定案で、iPhone実機・手動入力精度は未検証。[試験手順](iphone-trial-protocol.md)。SDKの第三者通知不足による配布禁止は継続。


## G3.6 手動参照→AIのデコーダ再準備（2026-12-22）
27af17bc / run 50999918838: 両エンジンの手動参照固定は通過したが、WebKitではAIの最初のサンプル前にseekタイムアウト（本命・MoveNetとも）。原因は確定していない。手動測定終了後のデコーダ履歴を切り離すため、AI開始時に同一ローカルBlobを一度だけ再ロードし、動画の寸法・長さ・選択時刻が同一であることを確認してから再生準備する。参照値と欠測は保持、別動画への差替え不可、エラー時は結果を破棄。同一Blobのloadedmetadata一回を回帰テストで検査し、失敗時は段階名だけを記録する。通常分析ルート、CSP、モデル、ライセンス配布禁止、停止条件は変更なし。解消はCI完了後に判定する。
