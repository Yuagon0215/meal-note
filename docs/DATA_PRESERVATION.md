# Meal Note データ保全ガイド

Stage C-1.5の基準はProduction commit `a9985390f85770cf5606d1a2abe8b44aff192304`。データに関わるPRは、新機能テストに加えて、このガイドの保全比較と認可検証を公開条件とする。

## 何を比較するか

| 対象 | 比較する値 |
| --- | --- |
| 食事記録 | ユーザー別件数。日付・食事区分・数量・単位・栄養snapshot・保存済みカロリーとPFC・コピー／テンプレート由来の参照 |
| 日別カロリー・PFC | 保存済み食事行の合計と件数。現在の辞書値から再計算しない |
| 食品辞書 | 共有食品と所有者別の食品。名前、別名、出典、栄養値、基準量、換算値、削除状態 |
| お気に入り・最近使った食品 | お気に入りの参照と登録時刻。最近使用・頻出量の基礎になる食品別・数量別の使用数と最終使用時刻 |
| テンプレート | 定義、項目ID、食品参照、保存snapshot、順序と数量。食事行の参照消失も確認 |
| 写真 | 写真メタデータ、参照キー、private bucketカタログ、参照切れ・未参照行 |
| ストリーク | 基準日までの記録日数と記録・保存済みPFC達成の連続日数。今日に行がなければ昨日までを集計し、当日分の有無も比較 |
| PFC達成履歴・通知 | 保存済み目標／合計、メッセージ、モーション、通知・演出のclaim時刻 |

ストリークを比較する日付は `APP_TIME_ZONE` で決まり、再取得では初回と同じタイムゾーンと基準日を使う。PFCの集計は保存済み達成に基づく。現在の目標・未確定の今日の達成を推定せず、実表示との照合は既存のBeast履歴リポジトリのテストで行う。最近使用は元の食事行の保全と、利用可能な候補だけが表示されることを別々に検証する。

## 読み取り専用の取得と比較

Node.js 24で実行する。DB接続は既存の権限設定を使う。取得は `REPEATABLE READ READ ONLY`、`SET LOCAL ROLE meal_app`、15秒のstatement timeoutで実行し、ウェブアプリやServer Actionを呼び出さない。Storageの検証には必要なSELECT権限を持つ接続を `MEAL_NOTE_BASELINE_STORAGE_READER_URL` で明示する。別の読み取りトランザクションを使用するため、写真参照のダイジェストが両接続で一致したときだけカタログ比較を有効とする。既存のprivate bucketを確認し、写真ファイルの取得は行わない。ファイル本体の復旧試験は別途必要。

出力にはキー付きSHA-256、件数、基準日だけを保存する。ユーザーIDはキー付きの識別子に変換する。氏名、ユーザー名、認証情報、食品名、食事日付・写真パスなどの個別の値をファイルや標準出力に書かない。レポートと32バイトの乱数キーはGit管理外に置き、ディレクトリを0700、ファイルを0600に設定する。キーはレポートと分けて保管し、必要に応じて暗号化してバックアップする。PRには集計だけを記録する。

```sh
# リポジトリ外に作ったアクセス権0700のディレクトリを指定する
export MEAL_NOTE_BASELINE_KEY_FILE="/absolute/private-key-dir/hmac"
# 初回のみ。既存キーは上書きしない
node --input-type=module -e 'import {randomBytes} from "node:crypto"; import {writeFileSync} from "node:fs"; writeFileSync(process.env.MEAL_NOTE_BASELINE_KEY_FILE, randomBytes(32), {mode:0o600,flag:"wx"})'
export MEAL_NOTE_BASELINE_AS_OF="2026-11-25" # 比較する基準日に置き換える
node --env-file=/absolute/approved-runtime.env scripts/data-preservation.ts capture /absolute/private-reports/before.json
node --env-file=/absolute/approved-runtime.env scripts/data-preservation.ts capture /absolute/private-reports/after.json
node scripts/data-preservation.ts compare /absolute/private-reports/before.json /absolute/private-reports/after.json
```

比較コマンドは、互換性のある取得結果が完全一致した場合だけ終了コード0を返す。実ユーザーの通常の食事編集も差分になる。本番で差分が出た場合は原因を特定し、把握していない差分は公開判断から除外せず、解消まで保留する。実際の操作が許可されたデータを変える比較は、隔離fixtureで想定差分を明示して行う。HMAC比較は復元用バックアップとして使えない。

## 隔離環境の必須ケース

`npm test -- tests/integration/data-preservation.test.ts` を実行する。既存migrationを適用した合成データだけのPGliteで、実リポジトリの検索・候補、別ユーザーの拒否、栄養と履歴の保全、現行削除処理の副作用、既存リクエストの冪等性、テストDBのバックアップ復元を確認する。ブラウザーからの未認証SELECT権限と、実リポジトリのユーザー絞り込みを個別に確認する。`meal_app` の現行RLSポリシーはサーバー用ロールに行単位の所有者境界を提供しないため、Server Actionで認証済みセッションのIDを使用し、リポジトリでも所有権を照合する。

Stage C-2のデータ保護テストは、次の条件を実リポジトリとServer Actionで検証する。Fixture上の直接UPDATEは比較方法の動作確認に限定する。運用手順は[食品辞書の状態管理と復旧手順](FOOD_VISIBILITY_RECOVERY.md)を参照する。

| 操作 | 許容する差分 | 必須の確認 |
| --- | --- | --- |
| Aが公式食品を非表示／再表示 | Aの表示設定、検索・候補・キャッシュ | 共有食品・別名・Bの結果は一致。復帰後の検索・お気に入り・過去記録を確認 |
| Aが自分用食品をゴミ箱へ移動／復元 | Aの食品状態、検索・候補・キャッシュ | 同一ID・内容で復元。食事、日別栄養、関連リンク、写真、記録・達成履歴は操作前と一致 |
| BがAの食品を変更／削除する、または公式食品を書き換える | なし | Server Action／APIで拒否。比較結果は完全一致 |
| リトライ、二重送信、並行操作 | 正式に成功した1操作分 | 実PostgreSQLの別接続を使い、状態の食い違い・二重処理がないことを確認 |

旧アーカイブ処理は、お気に入り、テンプレート項目、FKにより過去行のテンプレート項目参照を消すことがあった。回帰テストは旧実装で失敗し、関連削除を取り除いた実装では成功する。

## Migrationの適用・復旧

1. 本番の公開前に担当者がSupabase Dashboardの Database → Backups とPITRでプラン・最新の復元点を確認する。Freeで自動バックアップを利用できない場合は、Supabase CLIの論理dumpを暗号化して保管する。既存Storageの写真バイトは別途バックアップし、参照キー・サイズ・チェックサムを照合する。DBバックアップだけでは写真本体を復元できない。[Supabase DB Backups](https://supabase.com/docs/guides/platform/backups)・[Storageのダウンロード](https://supabase.com/docs/guides/storage/management/download-objects)
2. 現行schemaと合成fixtureを別のPostgreSQL／Supabase環境へ復元する。適用前の比較を保存し、予定の順序と同じ方法でmigrationを適用。既存版／新版の両方で、読み書き、ロール権限、所有権、制約、索引、ロック時間、Storage参照を確認する。途中失敗と再実行、必要なら逆migrationまたは復元先の切り替えまで試す。
3. 環境を元へ戻す手順を検証し、DB復元・Storage照合・再開確認にかかった時間を合計して想定停止時間（RTO）とする。許容できる書き込み損失はRPOとして決める。全体復元では復元点以後の食事・写真・設定を失いうるため、復元先を別環境で検証し、復元点以後の差分を保全する。未測定のRTO／RPO、未確認の復元点、担当未確定がある場合は本番migrationを保留する。
4. アプリ側だけの不具合は、互換性を確認したうえでVercelの直前の正常版へ戻す。データが壊れた場合は追加書き込みを抑止し、影響と復元範囲を確定してDB担当が復元する。DBを古い時点へ戻す場合はStorageとアプリの対応版も照合する。Productionの復元は別途承認する。[Supabaseの別プロジェクトへの復元](https://supabase.com/docs/guides/platform/clone-project)

各PRは、新機能、既存機能、保全比較、認可とユーザー分離、実機PWAか模擬か、未検証事項とリスクを記載する。Migrationがある場合は適用と復元の計測を添える。今回のPGliteでの復元結果は、本番の復元時間や本番Storageの復旧を証明しない。
