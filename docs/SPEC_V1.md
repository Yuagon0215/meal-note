# Specification V1

正確な食事情報を少ない操作で記録することを最優先とします。機能の優先順位は、正確性、入力速度、過去recordの安定性、data isolation、mobile usability、機能数です。

## Milestone 1

- Username/password signup・login・logout・persistent session
- Usernameは2〜32文字のASCII英数字・`.`・`_`・`-`（識別はNFKC + lowercase）、passwordは新規登録15〜128文字、既存ログイン5〜128文字
- 共通development fixture、ユーザー食品、共通食品の自分用customize
- ユーザー食品は`g / 個 / 本 / 杯 / パック / 枚 / 食`の任意の基準単位で登録可能。g基準と個数系単位を相互換算する場合だけg換算値を使用
- 今日の朝・昼・夜・サプリ・その他への食品追加
- 数量編集・削除・PFC/Calories計算・daily total
- Historical snapshotとuser ownership

Caloriesは保存値を独立に比例計算し、P×4 + F×9 + C×4から再計算しません。PFC表示は小数第1位、`.0`は省略し、Calories表示は整数へ丸めます。内部値は丸めません。

## Milestone 2

- 文部科学省「日本食品標準成分表（八訂）増補2023年」2,538食品を公式Excelから取り込む
- 2026年3月27日正誤表を照合し、採用列と食品名の該当修正を反映する
- MEXTの食品状態とofficial nameを統合せず保持する
- 人手確認したfeatured 13食品とaliasだけを短い表示名・検索補助として使用する
- 初期表示はFavorite・Recent・featuredを返し、idle時にauthenticatedな軽量indexを取得する。warm検索はclientで即時に最大20件、index未準備時はdebounced server searchをfallbackにする
- P/F/C/kcalにtrace・未測定を含む食品は出典表示のみとし、正確なmeal計算には使わない
- MEXT共通食品の直接編集は禁止し、自分用copyを作る

## Milestone 3

- 月calendarから過去・今日・未来の日付を選び、`/day/YYYY-MM-DD`へ移動する
- 今日、選択日、食事記録がある日を、それぞれ文字・輪郭・dotを併用して区別する
- 過去日と今日のmeal item追加・数量編集・削除、日次P/F/C/kcal合計を提供する
- 未来日は閲覧のみとし、UIとserver actionの両方で追加・編集・削除を禁止する
- 不正形式・存在しないcalendar dateはnot-found相当として拒否する
- 体重の保存・入力はMilestone 6まで実装しない

Milestone 6以降の機能は`docs/IMPLEMENTATION_PLAN.md`を参照してください。

## Milestone 4

- 食品pickerの検索前候補を、お気に入り、最近使った食品、featuredの順に表示する
- 最近使った食品とよく使う量はユーザー自身の`meal_items`から導出し、duplicate stateを作らない
- Favoriteだけを`food_favorites`へユーザー単位で保存する
- よく使う量をtapするとquantityとunitを入力欄へ反映する

## Milestone 5

- 選択日の前日から食事区分単位でmealを追加コピーする。対象区分の既存記録は保持し、同じcopy operationの再適用だけを拒否する
- 現在の食事区分をユーザー専用templateとして保存し、任意の日・食事区分へ適用できる
- template itemはfood snapshotを保持し、元foodの変更・削除後も適用可能にする
- template編集画面で食品の追加・削除とquantity/unit変更を行える。編集前に適用済みのmeal itemは変更しない
- 未来日へのcopy・template適用はserver側でも拒否する

## Milestone 6

- 食事区分ごとのprivate写真1枚と日次体重を保存・編集・削除する
- 写真・体重もsession ownershipと未来日write禁止を適用する

## Milestone 7

- Historical meal snapshot、写真、体重、daily totalを表形式でまとめる
- MobileでもP/F/C/kcalを削らずcard内scrollで表示する

## Milestone 8

- Production runtime DB credentialをmigration credentialから分離する
- Cleanup可能な主要flow E2Eとproduction security/operation文書を提供する

Password変更とrecovery email resetはV1必須範囲外です。登録済みrecovery emailは未確認情報で、自動resetには使用しません。
