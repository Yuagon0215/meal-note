# 食品辞書の状態管理と復旧手順

Stage C-2のデータ保護部分。食品辞書と、Dailyで保存した食事の管理は独立している。非表示・ゴミ箱・復元からDailyの行を作成・変更・削除する経路は存在しない。

## 保全する構造

- `meal_items` に食品名、数量、単位、換算後重量、カロリー、P/F/C、`food_snapshot` version 1が保存される。Daily表示、集計、数量の再計算は保存値とsnapshotを参照する。
- 食品を物理削除すると、既存FKによりお気に入りが消え、食事またはテンプレートの食品参照がNULLになる。旧処理は `foods.deleted_at` を更新した後にお気に入りとテンプレート項目をDELETEし、空になったテンプレートもDELETEしていた。テンプレートや項目のDELETEは過去の食事行の由来参照をNULLにする。調査対象に独自トリガーはなかった。
- ゴミ箱は所有者の `USER` 食品だけを `deleted_at` で管理する。関連テーブルをDELETEしない。既存の削除UIはこの経路を使用する。既に旧処理で失われたデータの補完は行わない。
- 非表示は `food_hidden_by_user(user_id, food_id)` に保存する。公式MEXTは個人の設定だけを変更する。自分用食品の非表示を保持したままゴミ箱に移動・復元できるため、復元で非表示が解除されることはない。保存済みテンプレートは引き続きsnapshotを使う。
- 表示用の辞書、直接選択、検索API、クライアント検索index、最近使用、お気に入り候補、Featuredに同じ表示条件を適用する。利用履歴とリンクは保存したまま候補から除外する。状態変更とユーザー別の検索indexリビジョンを同一トランザクションで更新し、保存成功後にサーバーキャッシュを無効化する。クライアントは同じアカウント・リビジョンの結果だけを採用する。別端末で開いたままの画面の同期は次回サーバー読み込み時に行う。
- 変更はサーバー側のセッションIDを使い、入力中のユーザーIDは使わない。公式食品のゴミ箱操作や別ユーザーの食品への変更は対象外。重複リクエストの状態更新は一度だけ行う。テンプレート由来参照、写真、達成履歴、通知、ストリークは同じデータを参照する。

## 公開前に用意するバックアップ

1. Supabase Dashboardで対象プロジェクト、利用できるバックアップ／PITR、最新復元点を確認し、RTO／RPOと責任者を記録する。バックアップへの接続は専用端末で、認証情報は権限0600の設定へ格納する。本番の変更ウィンドウを確保し、DBと写真で食い違いが生じないように食事・写真・辞書の書き込みを止めるか、DBスナップショット時点との照合を完了するまで適用を保留する。[Supabaseのバックアップ仕様](https://supabase.com/docs/guides/platform/backups)
2. 管理型Supabase間の移行は公式のCLI手順でロール、アプリschema、データを取得する。dumpの既定値ではデータやカスタムロールの両方が揃わないため、公式手順のroles／schema／dataを確認する。復元先では拡張・ロール・権限・RLS、migration履歴、runtimeの設定を照合する。標準PostgreSQLの練習では管理接続をlibpqのサービス名で選び、パスワードやURLを引数に渡さない。[SupabaseのCLIによる復元手順](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
3. 写真はprivate bucketからS3互換クライアントで専用の暗号化保管先へコピーする。記録するのはbucket、object key、Content-Type、サイズ、SHA-256のmanifest。バックアップは読み取り専用の権限を用いる。復元は別プロジェクトのprivate bucketへStorage APIまたはS3互換API経由で行い、photo key・サイズ・チェックサムと認証済み画像GETを検証する。DBの `storage.objects` 行だけではファイル本体を復元できない。[Supabase Storageの取得](https://supabase.com/docs/guides/storage/management/download-objects)・[S3経由での復元](https://supabase.com/docs/guides/self-hosting/copy-from-platform-s3)

辞書の削除が有効なまま現行Productionにmigrationだけ先行適用すると、旧アプリの関連削除が残る。公開時は関連削除を止めた互換版を先に使うか、アプリ差し替えまで辞書の書き込みを止める。C-2アプリは追加列と表を読むため、migrationを適用・比較してから起動する。

### 隔離PostgreSQLでの適用・復元コマンド

以下のサービス名は**別々の隔離DB**を指す。確実に別の接続先であることを確認し、保管先は暗号化して公開範囲を制限する。管理DBと本番の環境変数を継承しない。

```sh
umask 077
PGSERVICE=meal_note_rehearsal_source pg_dump --format=custom --no-owner --file="$REHEARSAL_BACKUP/pre-c2.dump"
PGOPTIONS='-c lock_timeout=5s' PGSERVICE=meal_note_rehearsal_source psql -X -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/202611250014_food_visibility.sql
pg_restore --dbname='service=meal_note_rehearsal_restore' --no-owner --exit-on-error --single-transaction "$REHEARSAL_BACKUP/pre-c2.dump"
```

適用前、途中失敗後、適用後、別DBへの復元後それぞれで、[保全比較](DATA_PRESERVATION.md)を同じキーと基準日で実行する。移行だけなら既存16項目に差分がないことを確認する。新規状態は別途、非表示レコードとユーザー別リビジョンが空／初期値から始まることを確認する。実際の状態操作は、非表示なら旧16項目の完全一致、ゴミ箱なら自分の食品の状態のみ、復元なら完全一致と元の非表示設定を確認する。

## 適用に失敗した場合

- SQLエラーやロック待ちでtransactionが失敗した場合は中断し、旧schema、アプリ応答、保全比較の一致を確認する。ログの再評価まで再適用しない。
- DDLの適用後にアプリが失敗した場合は、新しい表・列を残して、関連削除を止めた互換版（ローカルcommit `34ca088`）をコード切り戻し候補とする。現行Productionには関連削除が残っているため、移行後に現行Productionへ戻す場合は辞書の削除を再開する前に対策が必要。互換版は新しい非表示設定を読まないため、その間は食品管理を停止する。
- 既存の食事・関連データに差分が見つかった場合は新規書き込みを止め、影響範囲と復元点を固定する。まず別DB・別bucketでPG復元と写真復元を行い、元のHMAC比較と画像のチェックサムに合格してから接続先を切り替える。復元点以降に発生した操作を保全して照合する。本番への復元は別承認とする。

## Stage C-2の隔離リハーサル

PostgreSQL 17の専用ローカルDBで旧migration全件と合成データを準備した。意図的なSQLエラーをmigration末尾に発生させ、追加列と表が残らず、16項目がすべて一致することを確認した。正常適用後も全項目が一致した。別DBへの `pg_restore` と合成JPEGの別ディレクトリへの復元、SHA-256照合、16項目の比較まで成功した。小規模fixtureで観測した復元・比較は約1秒。管理型Supabaseの本番バックアップ取得、ホスト側Storage APIへの実復元、本番の復元所要時間は未検証。

独立した2接続で同時に非表示・ゴミ箱移動・復元を要求し、状態変更が一度だけ成立することを確認した。390pxの隔離ブラウザーで実Server Actionと検索コンポーネントを使用し、非表示を維持した復元、再ログイン、ユーザー切り替え、公式食品のユーザー別非表示、検索候補の更新を確認した。同じアプリの認証済み写真ルートで復元した32×32の合成JPEGを表示した。全操作後も既存16項目は開始時の値と一致した。
