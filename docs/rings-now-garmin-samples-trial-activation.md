# Rings Now Garmin Activity Details 試験の有効化・停止手順

この手順書は PR #392 の監査と Atsuo の本番適用承認が終わった後に使う。記載した作業をこのPR作成中に実行してはならない。本番DBへのSQL適用、Edge Functionの配備、Garmin管理画面の変更は本書の監査完了まで行わない。

## 前提

- 対象はAtsuo本人だけ。本人の追加同意を取得し、接続中でActivity Exportの許諾が有効であることを別途確認する。
- Garmin機種、スマート記録／1秒記録、オートポーズの設定を本人に確認してから制御行へ記録する。
- 試験期間は最大7日、保存データは受信から最大8日、最大4アクティビティ。1件20,000サンプル・2MiB、合計本体8MiBを超えない。
- 試験テーブルは非公開の `garmin_private` スキーマに置く。匿名・一般ユーザーには公開しない。
- 既存の2分間隔Garmin workerが期限切れ行を削除する。新しい定期実行は追加しない。
- 手順はSupabase管理者が実施し、管理画面の値、ユーザーID、接続世代、同意情報、ログをGitHub・チャット・公開資料へ貼り付けない。

## 適用手順

### 1. 当月利用量と費用を確認する

SupabaseのBilling/Usage画面で当月のDatabase、Edge Functions、転送量等の実使用量と、現在の契約枠・残量を確認する。試験による追加DB容量・関数実行・転送が契約枠内で追加請求0円になることを確認し、確認日時と結論だけを非公開の作業記録に残す。

0円を確認できない、または追加請求の可能性を排除できない場合は、以降へ進まず試験を開始しない。利用量は変動するので、本番適用直前にも再確認する。

### 2. SQLを適用する

監査済みのPR #392に含まれる `supabase/garmin-samples-trial.sql` を、先に既存の `garmin-activity-inbox.sql` と `garmin-activity-reliability.sql` が適用済みであることを確認してから、本番DBへ一度だけ適用する。適用後、制御行の `enabled` が `false` であり、試験データが0件であることを管理者用SQL画面で確認する。

この段階で `RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED` と `RR_GARMIN_SAMPLES_TRIAL_OWNER_ID` は未設定のままにする。

### 3. 関数を配備し、停止状態を確認する

監査済みコードを既存の `garmin-activity-push` Edge Functionに配備する。初回配備では試験用環境値を設定しない。

SupabaseのFunction Secrets/Environment画面で、次の2項目が未登録であることを確認する（値を画面からコピー・記録しない）。

- `RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED`
- `RR_GARMIN_SAMPLES_TRIAL_OWNER_ID`

管理者用SQL画面から、対象本人のUUIDを使って次を実行し、結果が `false` であることを確認する。

```sql
select public.garmin_samples_trial_enabled('<本人のUUID>'::uuid);
```

制御行がOFFのため、結果は `false` になる。関数が見つからない、権限エラーになる、または結果がtrueの場合は作業を止め、保存処理を有効化しない。

### 4. 本人・接続・試験条件を設定する

Atsuoの本人確認と追加同意を確認し、管理者だけが制御行を更新する。まず以下を正確に設定し、`enabled=false` のまま保存する。

- `owner_user_id`：本人のRunner's Rings user ID
- `connection_version`：現在のGarmin接続世代
- `consented_at`：追加同意を得た時刻
- `starts_at`、`expires_at`：同意後の試験期間（最大7日）
- `recording_mode`：`smart` または `one_second`
- `auto_pause_enabled`：本人が確認した設定

対象の接続が1件だけで、接続が有効、Activity Exportの許諾が有効であることも再確認する。Garminアカウント識別子や接続世代を記録に転記しない。

### 5. 環境値を設定し、最後に有効化する

制御行の内容を二人で照合した後、Supabase Function Secrets/Environmentに以下を設定する。

- `RR_GARMIN_SAMPLES_TRIAL_OWNER_ID`：本人のRunner's Rings user UUID
- `RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED=true`

値を設定しただけではデータ保存は始めない。管理者が制御行の対象・期間・同意・接続世代をもう一度確認し、最後に `enabled=true` とする。

管理者用SQL画面で同じpreflight確認SQLを実行し、結果が `true` であることを確認する。trueでない場合は試験を開始せず、制御行・接続・同意・期間・環境値を確認する。trueになった後、試験開始時刻と同意記録を非公開の運用記録へ残す。

### 6. 初回データを確認する

有効化後に最初の対象ランの通知が保存されたら、次のランや比較に進む前に、管理者用SQL画面で最新行だけを確認する。

```sql
select activity_id, device_name, recording_mode, auto_pause_enabled,
       numeric_sample_key_names, sample_field_presence, sample_field_units,
       input_sample_count, missing_timestamp_sample_count
from garmin_private.rings_now_samples_trial
order by created_at desc
limit 1;
```

実際のキー名、許可リスト各項目の存在数・割合・単位、機種、記録方式、オートポーズが事前確認した内容と合っているかを見る。未知の数値項目は名前だけで、値は保存されない。GPSの数値がサンプルに入っていないことも確認する。出力・サンプル値・識別情報はチャットやGitHubへ貼らない。

距離・開始時刻・時計時間など比較に必要な項目名が見つからない、存在率が想定と合わない、単位や機種設定に疑問がある、GPS値が含まれるなどの不一致があれば、すぐ制御行をOFFにし、handler環境スイッチを無効化または削除する。比較や次のランへ進まず、原因を調べてコード／許可リストを監査付きで修正してから再取得する。

ケイデンス項目が見つからない場合は、値を生成せず「Activity Detailsでは取得できない」と記録する。これは想定済みの結果として扱い、ケイデンスをFIT経路だけにするかはAtsuoが後で判断する。

### 7. 自動配備が起きた場合

再監査ではGitHubリポジトリ内に配備workflowやSupabase配備用トークンの記述がなく、Supabase GitHub連携も未接続と確認された。別経路の配備設定は確認範囲外である。

マージ直後に予期しない配備が起きた場合は、試験用環境値が未設定であることをFunction Secrets/Environment画面で確認する。SQL適用前ならDBゲートが存在しないため、preflight失敗は保存処理に閉じ込められる。SQL適用後なら制御行OFFのままpreflightが `false` であることを確認する。環境値が設定済み、preflightがtrue、または状態を確認できない場合は、すぐに環境値を削除し、制御行をOFFにして、本人限定試験を開始しない。値は記録・共有しない。

## 停止と撤去

1. 制御行の `enabled=false` にする。
2. `RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED` を無効化または削除する。
3. preflightがfalseで、新しい試験行が増えないことを確認する。接続解除・同意撤回時も同じ順で停止する。
4. 制御行の同意情報を解除し、試験専用テーブルの行を全削除する。
5. 試験行が0件であることを確認し、比較用一時データも削除する。
6. 通常のGarmin取り込み、重複判定、再処理が継続していることを確認する。
7. テーブル撤去時は worker関数の削除例外保護が残ることを確認する。保護を含まない関数へ戻す場合は、試験テーブルを削除する前に元のworker関数を復元する。
8. 個人を特定できない監査結果だけを残す。バックアップ内の試験行は通常のバックアップ保持期間まで残る可能性がある。
9. 試験コード・テーブルの撤去は、別PRで監査とAtsuoの承認を得てから行う。

## この手順書の範囲外

ここでは比較計算を定義しない。T0、停止をまたぐ区間、ケイデンス変換、心拍・ケイデンス平均の定義は、G4で比較結果を見る前に双方で固定する。Activity Detailsの実際の項目名・存在率・単位も実データ取得後に確認し、無い項目の値は推測して補わない。
