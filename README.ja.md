# Meal Note

**日本食品標準成分表をオフラインで検索できるCLIと、自分のサーバーで運用できる食事記録アプリです。** 両方で同じ検索順位と分量計算を使います。記録時の栄養値と単位換算を保存するため、食品辞書を更新しても過去の集計は変わりません。

[![Verify Meal Note](https://github.com/Yuagon0215/meal-note/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Yuagon0215/meal-note/actions/workflows/ci.yml)
[![MIT for original code](https://img.shields.io/badge/code-MIT-087ea4)](LICENSE)
[![Node.js 24](https://img.shields.io/badge/Node.js-24.4%2B%20%2824.x%29-166534)](package.json)

[English](README.md) · [CLI仕様](docs/CLI.md) · [データ出典](DATA_SOURCES.md) · [貢献ガイド](CONTRIBUTING.md)

<p align="center">
  <a href="docs/screenshots/phone.png"><img src="docs/screenshots/phone.png" width="29%" alt="Daily log · 朝食と栄養の記録"></a>
  <a href="docs/screenshots/summary.png"><img src="docs/screenshots/summary.png" width="29%" alt="Daily summary · 食事ごとの内訳"></a>
  <a href="docs/screenshots/calendar.png"><img src="docs/screenshots/calendar.png" width="29%" alt="Calendar · 記録日の選択"></a>
</p>

日別記録、食事ごとの内訳、カレンダー。[PC版](docs/screenshots/daily.png)も含め、すべて同じ架空の1日を実際のアプリで撮影しています。

## まず食品検索を試す

Node.js 24系（24.4以降）を使います。取得後の検索はオフラインで動き、依存パッケージ、DB、APIキーは不要です。

```sh
git clone https://github.com/Yuagon0215/meal-note.git
cd meal-note
node scripts/food.ts ごはん 150
```

**白米（炊飯後、食品番号 `01088`）150 g は234 kcal、たんぱく質3.75 g**。食品番号・調理状態・出典の版・分量・栄養値がJSONで返ります。[Python](examples/food.py) と [TypeScript](examples/food.ts) の実行例があります。

出典　文部科学省「日本食品標準成分表（八訂）増補2023年」から引用・加工。2,538件のうち計算に必要な数値がそろった2,370件をCLIで検索できます。微量・未測定などの記号は元の意味を保って辞書に残しています。架空の食品は `node scripts/food.ts --sample デモ 150` で試せます。

## 一時DBで試す

> [!IMPORTANT]
> お試しには架空のデータを使ってください。写真の利用者間分離は模擬Storage APIで検証しました。実際のSupabaseのバケット権限と写真復元、iOS・Android実機でのPWAのインストールと単独起動は未検証です。実データを保存する前に、登録制限、匿名・2アカウントでのアクセス制御、復元を隔離した環境で確認してください。[配備前の確認手順](docs/SELF_HOSTING.md)

macOSまたはLinuxでPostgreSQL 16か17のサーバー一式と pgcrypto・pg_trgm を用意します。一般ユーザーでサーバーのbinディレクトリにPATHを通してください。Ubuntuの16系では `/usr/lib/postgresql/16/bin` です。

```sh
node --version
initdb --version
pg_ctl --version
npm ci
npm run demo
```

[ローカルの新規登録](http://127.0.0.1:3100/signup) から架空のIDと15〜128文字の使い捨てパスワードで登録します。「朝」の「＋ 食品を追加」から白米を選び、150 gを記録して「1日まとめ」を開きます。デモの白米は100 gあたり168 kcalの架空値なので、合計は252 kcalになります。

起動ごとに専用のPostgreSQLを作り、マイグレーションと合成食品3件を投入します。Ctrl+Cで終了すると一時データは破棄されます。写真保存には別途Storageが必要です。同じディレクトリでビルドやE2Eを実行する前にデモを停止してください。

画面例の再現にはカレンダーから2026年4月12日を選び、朝に白米150 gと卵2個、昼に白米200 g、夜に卵1個を入力してください。「1日まとめ」の合計は丸めて **815 kcal** です。

## 検証する

初回は文科省の配布元からExcelを取得し、SHA-256を確認します。取得済みの場合はローカルで再照合します。LinuxでChromiumのOS依存が足りないときは `npx playwright install --with-deps chromium` を使います。

```sh
npm run mext:fetch
npm run mext:prepare
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

取込結果の目安は正規化2,538行、スキップ0行です。VitestではDB復元と利用者間の分離を、E2Eでは新規登録、食事保存、再読み込み、再ログイン、別アカウントでの表示を検証します。E2E専用のポートは3101です。

## 継続利用・開発

永続DBと非公開写真の設定は[セルフホスト手順](docs/SELF_HOSTING.md)、権限と保存方式は[設計資料](docs/ARCHITECTURE.md)、復元時の確認は[データ保全ガイド](docs/DATA_PRESERVATION.md)にあります。記録の保存にはネットワーク接続が必要です。

写真のアカウント間分離テストはStorage APIをローカルで模擬します。実際のバケットの権限は配備先で確認してください。

## 開発に参加する

見つからなかった食品の検索語、調理状態、期待する食品番号を[Issue](https://github.com/Yuagon0215/meal-note/issues/new/choose)で募集しています。[貢献ガイド](CONTRIBUTING.md)にテストの追加先があります。架空の例を使い、機密性のある問題は[非公開窓口](SECURITY.md)にお寄せください。

Yuagon0215が権利を保有する独自コードには[MITライセンス](LICENSE)を適用します。食品データと第三者素材には[別の利用条件](DATA_SOURCES.md)があります。非公開時代を含む経緯は[変更履歴](CHANGELOG.md)にまとめています。
