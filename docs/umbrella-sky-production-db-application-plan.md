# Rings Umbrella Sky 本番DB適用手順案

> **状態：再監査の残り1点を修正済み・再確認待ち。実行禁止。**  
> 非テスト参加者の有無をUID棚卸しし、該当者がいればデータを削除せず停止する手順と、初回更新完了後から共有停止まで点がログイン利用者に表示されることを追記しました。再確認合格とAtsuoの本番適用判断が揃うまで、本番DBへのSQL実行、共有ON、アプリ入口の追加を行いません。追加費用は発生させません。

## 1. 現在の段階

- **実装・マージ：完了**（PR #407、PR #409）
- **隔離DBでの架空データ確認：完了**（共有ON表示、同一区画の統合、OFF時の全削除、認証拒否、ページング、停止時の後始末）
- **本番DB適用：未実施**
- **アプリ入口：未実施**
- **実際の参加・点表示、本番確認：未実施**

したがって、現時点で「完成」ではありません。

## 2. 対象と実行順序

対象ファイルは main の `umbrella-sky-setup.sql`（確認時のblob SHA: `ba943dd336f58998f8ec1d3294e839ebecddaec3`）です。実行時には main が進んでいないか確認し、むせが監査したSHAと一致しなければ中止します。

実行する場合は次の順序にします。

### 0. 事前ゲート（読み取り専用）

本書の「3. 適用前確認」をすべて満たすこと。いずれかが不一致・不明なら進みません。

### 1. runs 部分索引（単独ステートメント）

SQLファイル先頭の **6〜8行だけ**を、次のSQLに置き換えて実行します。再実行の衝突を避けるため、このSQLに `IF NOT EXISTS` は付けません。

```sql
CREATE INDEX CONCURRENTLY runs_umbrella_sky_refresh_idx
  ON public.runs (user_id, id)
  WHERE deleted_at IS NULL;
```

**実行接続の条件案：** Supabase Dashboardの対象プロジェクトのSQL Editorで、`CREATE INDEX CONCURRENTLY` 1文だけを実行する案です。明示的な `BEGIN` / `COMMIT` や他の文を含めません。SQL Editorには1分の時間制限があります。長時間の処理には直接接続の `psql` が必要です（[Supabaseの時間制限説明](https://supabase.com/kb/troubleshooting/avoiding-timeouts-in-long-running-queries-6nmbdN)）。

**見込みの根拠と限界：** 2026-12-16の読み取り確認では `runs` 本体は18,915,328 bytes、対象26,472件でした。索引対象列の読み取り走査は13.493msで、全ブロックがキャッシュにありました。記録に残る同じ表の索引作成は通常方式で最大485.9msでした。1分以内を見込む材料にはなりますが、今回の索引構築時間を実測した値ではありません。並行作成では複数回走査や既存トランザクション待ちが発生し、時間は保証できません。実行直前に対象件数・容量・負荷・長時間トランザクション・他の索引作成の有無を確認し、余裕を持って1分以内と判断できる場合だけ画面経路を使います。判断できない場合は最初から下記の `psql` 経路に切り替え、利用できる実行者がいなければ適用を保留します。

**切り替え先：** DashboardのConnectからSession poolerの接続先を確認し、権限を持つ実行者が `psql` のautocommitで1文ずつ実行します。パスワードは入力プロンプトだけに渡し、記録やチャットに貼りません。現在の作業環境ではこの接続を利用できません。

**存在確認と再試行規則（この規則だけを使う）：**

1. 実行直前に同名索引をカタログで確認します。
2. 同名索引がなく、過去の作成処理も動いていないと確認できた場合だけ、上の `CREATE INDEX CONCURRENTLY` を実行します。
3. 同名索引があり、列順・述語・対象表が完全一致し、`indisvalid=true` かつ `indisready=true` なら、このステップは完了済みとしてスキップします。
4. 同名索引が無効、または定義が異なる場合は、作成を試さず中止します。現在の作成処理が終了したことを確認し、監査承認を得て当該索引だけを単独で削除し、カタログ上で名前が完全に消えたことを確認してから、改めて2に戻ります。別定義の索引を無断削除しません。
5. 作成失敗後は `pg_stat_progress_create_index` / `pg_stat_activity` で処理が終了したことを確認します。無効な索引が残っていれば、原因（負荷、容量、接続切断等）を記録して解消し、承認後にのみ削除・再試行します。

当該索引を削除するときは、状態と対象定義を確認した後、上記のpsql経路で次の1文だけを実行します。SQL Editorで実行中の作成がタイムアウトした場合、まず別クエリで進行中処理と索引状態を確認します。処理中なら重ねて実行せず、無効索引が残った場合だけ、監査済みの削除手順で処理します。

```sql
DROP INDEX CONCURRENTLY IF EXISTS public.runs_umbrella_sky_refresh_idx;
```

作成・削除のどちらも `BEGIN` / `COMMIT` の中で実行しません。PostgreSQLの `CREATE INDEX CONCURRENTLY` は通常の読み書きをブロックするテーブルロックを避けますが、通常作成より時間がかかり、複数回の走査と既存トランザクション待ちが発生し得ます。トランザクションブロック内では実行できず、失敗時に無効索引が残ることがあります（[PostgreSQL 17 CREATE INDEX](https://www.postgresql.org/docs/17/sql-createindex.html)）。

### 2. テーブル・RLS・関数・権限（1トランザクション）

索引が有効と確認できた後、同じファイルの **10〜262行**を、SQL本文を変更せず1トランザクションで実行します。つまり以下を含みます。

- 4つの新規テーブル（profiles / cells / refresh_jobs / staging_cells）
- 新規 `umbrella_sky_cells_viewport_idx`（新しく空の機能テーブル上の索引）
- RLS有効化と4テーブルへの `PUBLIC`・`anon`・`authenticated` の直接権限取り消し
- 8関数の作成・更新（補助関数、更新開始・処理、参加・停止、本人プロフィール、地図点取得）
- RPC実行権限の取り消しと `authenticated` への必要な6 RPCの付与

SQL Editorが明示トランザクションを保つことを確認したうえで、対象部分を `BEGIN;` と `COMMIT;` で囲みます。実行前にSQL全体を再取得し、対象SHA・行範囲・関数のドル引用符（全8関数が `$$`）を確認します。途中で1文でも失敗したら `COMMIT` せず中止します。エディタが失敗時に自動ロールバックしたか確認し、曖昧なら次の確認SQLで部分適用がないことを確認するまで再実行しません。

**1と2を別にする理由：** `CREATE INDEX CONCURRENTLY` はトランザクション不可です。一方、機能オブジェクトはまとめて原子的に作成し、失敗時に一括ロールバックできるようにします。1だけ成功して2が失敗した場合、新しい部分索引だけが残ります。

## 3. 適用前確認（すべて読み取り専用）

### 対象・差分

- Supabaseの対象が project ref `fhwvntpzwyenendhcgbw`（runners-rings）であることを、実行者と監査者が画面上で相互確認します。確認済みの読み取り情報ではACTIVE、ap-northeast-2、Postgres 17.6でした。実行日に再確認し、異なれば中止します。
- `public.runs` の `id bigint`、`user_id uuid`、`route jsonb`、`deleted_at timestamptz` を含む必要列、型、NULL条件を再確認します。現在読み取り確認済みですが、実行直前に再取得します。
- 4つの `umbrella_sky_*` テーブル名と8つの関数名・シグネチャが未使用であることを確認します。1つでも既存なら自動上書き・`IF NOT EXISTS` 任せにせず、中止して差分監査します。`runs_umbrella_sky_refresh_idx` は前節の規則に従い、完全一致かつ有効なら完了済みとしてスキップ、存在しなければ作成、無効・不一致なら中止します。`umbrella_sky_cells_viewport_idx` は対象テーブルが新規であるため未作成を確認し、同名オブジェクトがあれば中止します。既存の部分適用がないことも確認します。
- `anon` と `authenticated` ロールが存在すること、`public.runs` のRLS設定・ポリシー・権限が現在の状態と同じであることを記録します。
- `umbrella-sky-setup.sql` が現在のmainにある版と一致し、変更範囲がこの計画の範囲だけであることを確認します。

確認時の読み取り専用カタログ照会では、`runs` のRLSは有効、今回の部分索引とUmbrella Skyのテーブル・関数は未作成でした。テーブルサイズの値（約191 MB）と `reltuples`（約24,629）は概算で、最新状態や正確な行数を示しません。実行直前の再確認が必要です。

### 既存データ・復旧準備

- 既存の `public.runs` に対する `ALTER TABLE`、`UPDATE`、`DELETE`、RLSポリシー変更、トリガー作成は対象SQLにありません。部分索引作成は有効なランを読み取って新しい索引を作ります。4機能テーブルは新規・空で作成されます。
- 適用前に、Supabase Dashboardの **Database → Backups** で直近の成功済みバックアップ日時を確認し、復旧担当者・手順が使える状態であることを確認します。バックアップが確認できなければ適用を延期します。
- 現在のProプランで利用できる日次バックアップの有無・保持期間は実行時のDashboardで確認します。PITRは有料アドオンのため有効化しません。バックアップ復元はプロジェクト停止や復元点以降の変更喪失を伴い得るため、通常のロールバック手段にはしません（[Supabase Backups](https://supabase.com/docs/guides/platform/backups)）。
- 実行直前にストレージ残量、DB負荷、長時間トランザクション、インデックス作成進行中の処理を確認します。余裕が不十分、または負荷が高ければ延期します。
- 適用直前の記録として、対象テーブルの列・RLS・ポリシー・索引一覧、4機能名の不存在、対象ラン件数（件数だけ。経路データは取得しない）、ランキング等の既存機能の代表的な読み取り結果を保存します。秘密鍵・JWT・ルート座標は文書やログに保存しません。

## 4. 適用後確認（入口追加より先に実施）

### スキーマ・既存機能の確認

1. 4テーブル、RLS、直接アクセス権、8関数、RPC grant、2索引をカタログで照合します。runs部分索引は有効で、定義が計画どおりであることを確認します。
2. `public.runs` の列・RLS・ポリシー・既存索引が適用前記録と同じであることを再確認します。
3. 既存のラン記録・ランキング経路を読み取り中心のスモーク確認で確認します。機能テーブル作成前後の自分のラン件数・代表的なランキング表示が変化していないことを確認します。ラン記録を新規作成・編集・削除するテストはしません。

### 認証・PostgREST確認

通常のAtsuo所有アカウントと、必要ならAtsuoが管理する別の一時テストアカウントBを使います。認証トークンを共有・ログ保存しません。

- Supabase DashboardのAuthentication設定で匿名ログインの現在状態を読み取り確認します。**確認のためだけに匿名ログイン設定を有効化・変更しません。**
- 匿名ログインが既に有効で、許可された試験用セッションを安全に作れる場合のみ、実際のAnonymous Sign-InセッションのJWTをローカルでデコードし、`is_anonymous: true` が実在することを確認します。トークン本文・署名は記録しません。
- 匿名ログインが無効、または適切な試験セッションがない場合は、設定を変更せず「本番匿名セッション確認は未実施」と記録して止めます。隔離DBで確認済みの匿名拒否結果と、実際の匿名セッション確認を混同しません。匿名ケースを未確認のまま本番確認合格とはしません。必要なら設定変更とは別の判断・監査を求めます。
- ブラウザの開発者ツール等から、実際のPostgREST `/rest/v1/rpc/…` を使い、通常ログイン、未ログイン、（上記の条件を満たす場合のみ）匿名認証のRPC挙動を確認します。資格情報を含むcurlコマンドは共有資料に残しません。
- ログイン時は本人プロフィール取得が成功し、バックテーブルへの直接読み書きは拒否されることを確認します。未ログインと試験可能な匿名認証はRPCの成功・データ取得・変更がなく、4xx相当で拒否されることを確認します。
- Bは別の正規ログインユーザーとして使い、B自身のプロフィール取得と無断作成を確認します。BにAのプロフィール・更新処理を指定する `user_id` RPC引数はありません。またBの停止RPCがAのデータを削除しないこと、直接テーブル操作が拒否されることを確認します。**Aが共有ONにした点はログイン利用者全員に見える仕様**なので、Bから同意済み点が見えることは拒否失敗ではありません。Atsuo自身のUIDを偽装したトークンは作成せず、正規の別UIDによる境界確認を行います。
- SQL EditorのGUC偽装だけでは実JWTクレームやPostgREST挙動の確認の代わりにしません。

### 共有ON/OFFと5,636件相当の更新

**DB適用による即時有効化の注意：** すでに本番配信されている `rings-umbrella-sky.html` は、アプリ内の入口がなくてもURLを知っている人が直接開けます。ログインした利用者はDB適用直後から参加操作を行えます。noindexや入口未設置はアクセス制御ではありません。したがって本番DB適用は「DBだけの準備」ではなく、このURL上で機能を使える状態にする操作です。適用日時点から利用可能になることを理解し、想定外の利用者を受け入れられない場合は、DBを適用せず先に別の公開制御策を監査・承認します。

**位置情報の一時共有に関するゲート：** 5,636件相当の実時間測定には、実際の保存ランの経路が必要です。共有ONにすると、そのユーザーの約500m区画の点は**同意した本人だけでなく、ログイン利用者全員に見えます**。同意はこの範囲を正確に伝えたうえで、Atsuoから測定直前に明示的に得ます。測定後に停止すればサーバー上の点は消せますが、表示中に第三者が見たり保存した内容は取り戻せません。同意がない、またはこの可視範囲を受け入れられない場合、実データでの測定は行いません。テスト用アカウントでは認証・ON/OFFを先に確認できますが、実データ規模の所要時間の代替にはなりません。実行中に画面を閉じても、後述の停止処理を必ず行います。

1. アプリ入口追加前でも、監査済みの直接URL `https://runnersrings.com/rings-umbrella-sky.html` から操作できます。ただしDB適用後はURLを知るログイン利用者が直ちに参加可能です。通常のアカウントAで、実行直前に有効ラン件数を件数だけ確認し、経路を表示・出力しません。対象が5,636件から変わっていれば実件数を記録し、期待ページ数を計算し直します。
2. 実ランを所有するAtsuoの通常アカウントAを使います。適用前にAにUmbrellaプロフィールがないことを確認します。既存プロフィールがあれば上書き・削除を避けて中止し、別判断を得ます。新規プロフィールのニックネームはテスト用、個人を特定する情報なしとし、上記の全ログイン利用者への可視性を含めて明示同意を得た場合だけONにします。匿名用または通常ログインの別アカウントBを、5,636件測定に流用しません。
3. 5,636件ならRPCは最大10ランずつ処理するため、563回×10件と最後の6件、計564回のprocess呼出しで完了する想定です。開始RPCから最後のprocess応答までの実時間、各応答の成功・processed件数・done状態、エラー・再試行・総所要時間を記録します。座標や点の一覧は記録しません。実件数が異なれば `ceil(N/10)` 回を基準にし、10の倍数の場合は終端確認の0件呼出しを含む場合があります。
4. 地図の点表示、同一区画がユーザーごとに1点に統合されること、別ログインユーザーBからの表示を確認します。これは公開対象の確認でもあります。意図しない位置表示、エラー、長時間化があれば直ちに停止操作へ進みます。
5. 初回更新が完了するとAの点が表示され、共有停止が完了するまでログイン利用者全員から見える状態になります。測定後、同じ本人から `disable_umbrella_sky()` を実行し、共有点が地図から消え、profiles / cells / refresh_jobs / staging_cells のAの行がすべて0件であることを確認します。直接テーブル参照が拒否されるため、ゼロ件確認は管理者SQLの件数照会を監査者が行うか、認可済みの安全な確認手段で行い、ユーザーのラン経路は取得しません。
6. 失敗・タブ終了・通信断でもテストを打ち切ったら、本人セッションから `disable_umbrella_sky()` を再実行します。削除確認が取れるまで、次の作業や入口追加へ進みません。

一時テストアカウントBを作成した場合は、BのUmbrella行が0件であることを確認してからAuthユーザーを削除します。実ラン履歴は追加・編集・削除しません。AtsuoのアカウントAは、適用前にプロフィールがないことを確認できた場合だけ一時使用し、OFF後に全機能行が0件であることを確認します。表示中に第三者が保存した内容までは消去できません。

## 5. 失敗時の戻し方

| 失敗地点 | 残り得るもの | 戻し方 |
|---|---|---|
| 部分索引の作成に失敗 | 無効な当該索引 | 作成処理終了を確認。定義と状態を確認し、監査承認後に当該索引だけを単独の `DROP INDEX CONCURRENTLY` で削除。カタログで同名索引が消えたことを確認。原因が解決するまで再試行しない |
| 部分索引成功後、機能SQLのトランザクション失敗 | 有効な新しい部分索引のみ | 機能テーブル・関数が残っていないことを読み取り確認。再試行しないなら、監査・実行承認後に単独の `DROP INDEX CONCURRENTLY` で戻す |
| 機能SQLコミット後、検証失敗 | 4機能テーブル、関数、権限、runs部分索引 | まず公開RPCを止め、進行中RPCが終わるのを待つ。参加者UIDを棚卸しし、事前許可したテスト用UID以外があればデータを消さず停止。テスト用UIDだけの場合に限り、そのUIDのデータを消してからロールバック |
| 実データ共有後に検証失敗 | 参加者のプロフィール、点、staging、job | 直ちにRPC停止し、UIDを棚卸し。本人以外の参加者が1人でもいれば削除せず停止し、別途対応を決める。第三者が保存した表示内容は取り消せない |
| DB自体または無関係データに障害 | 復元点以後の変更を含む可能性 | 通常ロールバックに全体復元を使わない。Supabase復旧手順と損失範囲を別途判断 |

機能SQLを1トランザクションで適用している途中の失敗は一括ロールバックします。先行したCONCURRENTLY索引は別扱いで残ります。`public.runs` の行データを変更するSQLはなく、runsとランキングの通常データを戻す作業はありません。

**コミット後のロールバック順序：**

1. 新規RPC受付を止めるため、次の権限変更を管理者SQLでトランザクション実行します。
   ```sql
   BEGIN;
   REVOKE EXECUTE ON FUNCTION public.start_my_umbrella_sky_refresh() FROM authenticated;
   REVOKE EXECUTE ON FUNCTION public.process_my_umbrella_sky_refresh() FROM authenticated;
   REVOKE EXECUTE ON FUNCTION public.enable_umbrella_sky(text,text,boolean) FROM authenticated;
   REVOKE EXECUTE ON FUNCTION public.disable_umbrella_sky() FROM authenticated;
   REVOKE EXECUTE ON FUNCTION public.get_my_umbrella_sky_profile() FROM authenticated;
   REVOKE EXECUTE ON FUNCTION public.get_umbrella_sky_points(double precision,double precision,double precision,double precision) FROM authenticated;
   COMMIT;
   ```
   実行中RPCが終了したことを確認します。停止後は利用者本人もRPCで停止できなくなるため、ここから先はUID棚卸しを先に行います。
2. 次の読み取り専用SQLで4テーブルのUIDごとの行数だけを確認します。経路や座標は読みません。実測開始前に非公開の作業記録へ登録したテスト用UIDの許可リストと照合します。
   ```sql
   WITH feature_rows AS (
     SELECT user_id FROM public.umbrella_sky_profiles
     UNION ALL SELECT user_id FROM public.umbrella_sky_cells
     UNION ALL SELECT user_id FROM public.umbrella_sky_refresh_jobs
     UNION ALL SELECT user_id FROM public.umbrella_sky_staging_cells
   )
   SELECT user_id, count(*) AS feature_row_count
   FROM feature_rows
   GROUP BY user_id
   ORDER BY user_id;
   ```
   **許可リスト外のUID、判別できないUID、または想定外の参加者が1つでもあれば、ここで停止します。** 参加者の行を削除せず、4テーブル・関数・索引も削除しません。RPCは停止したままデータを保持し、むせとAtsuoが参加者への対応・データ扱いを別途決めます。第三者が表示中に保存した点は、どの削除手順でも取り戻せません。
3. 棚卸し結果が許可リストのテスト用UIDだけと確認できた場合に限り、そのUIDだけを条件に削除します。TEST_UID_1等は実測前に許可リストへ記録した正確なUUIDに置き換えます。全ユーザー一括削除やUID条件のないDELETEは禁止です。
   ```sql
   BEGIN;
   DELETE FROM public.umbrella_sky_staging_cells WHERE user_id IN ('TEST_UID_1'::uuid);
   DELETE FROM public.umbrella_sky_refresh_jobs WHERE user_id IN ('TEST_UID_1'::uuid);
   DELETE FROM public.umbrella_sky_cells WHERE user_id IN ('TEST_UID_1'::uuid);
   DELETE FROM public.umbrella_sky_profiles WHERE user_id IN ('TEST_UID_1'::uuid);
   COMMIT;
   ```
   複数の許可済みテストUIDがある場合だけ、各UUIDを明示してリストに加えます。4テーブルすべてで許可リストUIDの行が0件であることを確認します。異なるUIDの行が残る場合は削除やテーブル削除へ進みません。
4. 参加者行がないことを再確認した後に限り、機能オブジェクトを次の順で削除します。依存エラーが出た場合は CASCADE を付けず中止します。
   ```sql
   BEGIN;
   DROP FUNCTION IF EXISTS public.start_my_umbrella_sky_refresh();
   DROP FUNCTION IF EXISTS public.process_my_umbrella_sky_refresh();
   DROP FUNCTION IF EXISTS public.enable_umbrella_sky(text,text,boolean);
   DROP FUNCTION IF EXISTS public.disable_umbrella_sky();
   DROP FUNCTION IF EXISTS public.get_my_umbrella_sky_profile();
   DROP FUNCTION IF EXISTS public.get_umbrella_sky_points(double precision,double precision,double precision,double precision);
   DROP FUNCTION IF EXISTS public.rr_umbrella_sky_user_id();
   DROP FUNCTION IF EXISTS public.rr_umbrella_sky_cell(double precision,double precision);
   DROP TABLE IF EXISTS public.umbrella_sky_staging_cells;
   DROP TABLE IF EXISTS public.umbrella_sky_refresh_jobs;
   DROP TABLE IF EXISTS public.umbrella_sky_cells;
   DROP TABLE IF EXISTS public.umbrella_sky_profiles;
   COMMIT;
   ```
   `umbrella_sky_cells_viewport_idx` はcellsテーブルとともに削除されます。独立して削除しません。
5. runs部分索引は別途、Session poolerのpsql autocommitから `DROP INDEX CONCURRENTLY IF EXISTS public.runs_umbrella_sky_refresh_idx;` を単独実行し、名前が消えたことを確認します。
6. カタログで4テーブル・8関数・両索引がなく、runsの列・RLS・既存ポリシー・既存索引に変更がないことを確認し、既存ラン/ランキングの読み取りスモークを再実施します。

バックアップ全体復元は無関係な変更まで巻き戻す可能性があり、障害復旧としてのみ扱います。今回の機能オブジェクトだけを戻す通常手順では使いません。

## 6. アプリ入口は別作業

アプリ内入口はDB適用と分けて別PRにします。ただし、入口がないことはアクセス制御になりません。現行の公開済み直接URLはDB適用と同時に利用可能になるため、入口追加を後日に分ける場合でも、DB適用時点で直URL利用者が参加できる状態を受け入れる必要があります。入口PRの置き場所・文言・対象範囲は別途監査・承認します。入口追加後は画面から参加・地図表示・停止を別途確認します。

DB適用だけでは利用者が入口から開ける状態にならず、入口追加だけでもDB未適用なら動きません。両方と本番での実動作確認が揃うまで「完成」とは報告しません。

## 7. 承認後に残す実行記録

実施する場合は、適用日・承認対象SQLのSHA・対象Project ref・索引の所要時間と有効性・トランザクション結果・認証/RPCテスト結果・5,636件相当の所要時間・停止後の行数確認・既存機能スモーク結果・むせの本番監査判定を記録します。JWT、認証鍵、個人のルート、位置座標は記録しません。
