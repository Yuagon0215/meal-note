# Architecture

## Boundaries

Browserはprivate tableへ直接接続しません。Clientからの`user_id`は受け取らず、HttpOnly session cookieを検証したNext.js server layerが現在ユーザーを決定します。DB queryは全てserver-only moduleに置き、ユーザー所有recordの更新・削除には`id`と`user_id`の両方を条件にします。

## Runtime

認証、Argon2id、PostgreSQL accessを行うroute/pageはNode.js runtimeで動作します。Edge runtimeは使用しません。Password hashingにはRust native bindingのprebuilt binaryを提供する`@node-rs/argon2`を採用し、VercelのNode.js runtimeでcompile toolchainを必要としない構成にします。最終deployment前にもVercel相当環境で実行確認します。

## PostgreSQL connection

Productionの`DATABASE_URL`にはSupabase transaction pooler（port 6543）を使用します。Vercelの短命なserverless instanceからdatabaseへ直接connectionを大量生成しないためです。`postgres` clientはprocess内で再利用し、instanceごとの最大connectionを1、prepared statementsを無効にします。これはtransaction poolerとの互換性を保つためです。

Productionの`DATABASE_URL`は専用LOGIN role `meal_runtime`を使用します。これは`NOSUPERUSER`、`NOINHERIT`、`NOBYPASSRLS`、`NOCREATEDB`、`NOCREATEROLE`、table owner 0件で、`meal_app` membership以外のapplication権限を持ちません。Application queryはtransaction冒頭の`SET LOCAL ROLE meal_app`後だけ実行します。Supabase transaction poolerへ専用credentialで直接loginし、`session_user=meal_runtime`、effective `current_user=meal_app`、DDL拒否をlive確認しています。RLSは補助防御であり、security boundaryはsession由来user IDを使う全private queryのownership条件です。

Mutation UXではServer Actionのform pending状態を共通buttonへ反映し、送信直後からlabel変更・spinner・disabledを表示します。食品作成とmeal item追加はform描画時にUUID request IDを発行し、owner単位のpartial unique indexと`ON CONFLICT DO NOTHING`で同じ送信の再試行を冪等化します。新しいform描画では別IDになるため、ユーザーが後から意図して同じ食品・mealを登録する操作は妨げません。Sessionのrolling refreshは有効性検証とexpiry更新を単一の`UPDATE ... RETURNING` transactionへ統合し、全authenticated requestからDB transactionを1回削減しています。

Daily画面は5 meal区分で同じ初期食品候補をserverから受け取ります。各pickerは空queryのmount時に再検索せず、その候補を再利用します（以前は同じ空検索を5回発行）。Favorite・recent・featured・frequent amountの初期取得も1つのDB transaction内で行い、transaction poolerのsetup往復を重複させません。

認証済みapp shellはidle時に、MEXT約2,538件と現在ユーザーだけの食品を含む軽量search indexを`/api/foods/index`からbackground取得します。Responseは`private, no-store`かつcookieでvaryし、browser memory内でもuser IDごとにproviderを作り直すため、user-specific食品・Favorite・frequent amountを別ユーザーへ共有しません。Index準備後はNFKC正規化、alias、公式名、featuredを使う同順位規則で入力ごとにclient検索し、server往復を発生させません。Index準備前だけ初期候補を即時filterし、120ms debounceのauthenticated server検索をfallbackにします。食品辞書の変更後はbackground indexを再取得します。

Mobile navigationはNext.js `Link`によるclient transitionと共有app shellを維持し、Daily表示後のidle時間にCalendar、Summary、前日、翌日をRouter Cacheへprefetchします。Calendarは選択日（未選択時は今日）と隣接日だけをprefetchし、月内全日を一括取得しません。Cacheはbrowser session内のprivate RSC payloadであり、cookieを変更するlogin/logout Server Actionで無効化されます。`getCurrentUser`はReact `cache`で同一RSC request内だけmemoizeし、layoutとpageの重複session refreshを除去します。永続・cross-user shared cacheは使用しません。

Daily readはsession検証後、current/previous meal items・photo metadata・weightを1 statementへまとめ、初期食品候補・template queryと同じ`withDb` transaction clientで実行します。従来はDailyだけで6つの独立transactionを開始していましたが、read bundleは1 transaction・3 statementsです。Summaryは必要なmeal items・photo metadata・weightだけを同じownership条件付き1 statement・1 transactionで返します。SQLはread modelのduplicate tableやPostgreSQL functionに固定せず、既存repository型と単一のbundle moduleに留めています。

Vercel FunctionsはSupabase Tokyo poolerとのnetwork distanceを短くするため`vercel.json`でTokyo (`hnd1`)をprimary regionにします。HTML/RSCのdynamic compute配置だけを変更し、static assetは引き続きVercel Edge CDNから配信します。Loginはrate-limit更新とuser lookupを同じtransaction clientで実行し、password verification中はtransactionを保持しません。Session発行はraw token生成後の独立transactionとして維持します。

Calendarは日付gridのshellを先にstreamし、記録dotだけをSuspense boundary内で取得します。Dailyのfood pickerは初期候補dataを一度だけ受け取りますが、閉じた5区分の候補DOMを事前生成せず、ユーザーが開いた区分だけclient-sideでmountします。Login成功時のrate-limit counter cleanupはresponse-scoped `after` taskへ移し、認証・session発行後の画面遷移を待たせません。Mutation後の`revalidatePath`は引き続き該当日のRouter Cacheを無効化します。

Migration、role setup、MEXT importだけが別のadmin credentialを使用します。Admin URLと一時runtime passwordはVercelへ設定しません。`scripts/setup-runtime-role.ts`はpasswordを出力せずrole属性を検証します。

Direct connectionはmigrationなど長時間動く管理処理に限定します。DB passwordやservice-role keyはserver secretとしてのみ保持します。写真操作にはサーバーから `@supabase/supabase-js` を使用します。

## Authentication and sessions

Usernameは2〜32文字のASCII英数字・`.`・`_`・`-`を受け付け、表示値を保持しつつ検索用にNFKC + lowercaseの`normalized_username`を保存します。DB unique constraintが大文字小文字違いの重複を防ぎます。Passwordは新規登録15〜128文字、既存ログイン5〜128文字を受け付け、Argon2id hashだけを保存します。128文字上限は異常に大きいhash inputを避けるserver-side safety limitです。

Session tokenは256 bit random値です。Browserにはraw tokenをHttpOnly cookieで渡し、DBにはSHA-256 hashだけを保存します。Idle expirationは30日、absolute expirationは180日です。利用中はidle期限をabsolute期限まで延長します。Logoutは現在sessionをrevokeします。Password変更実装時はユーザーの既存sessionを全revokeします。

## Historical snapshots

Meal item作成時に`schemaVersion: 1`を含む食品snapshotと計算済み栄養値を保存します。数量変更は現在の食品masterではなくsnapshotを基準に再計算します。`meal_items.food_id`と`foods.source_food_id`は`ON DELETE SET NULL`です。

## Date

食事日はPostgreSQL `date`です。V1の「今日」は`APP_TIME_ZONE`（default `Asia/Tokyo`）で求めます。Timestampから食事日を逆算しません。

正式なdaily routeは`/day/YYYY-MM-DD`です。`/day/today`はapplication timezoneの当日へredirectします。Route parameterはserverで`YYYY-MM-DD`形式だけでなく、月ごとの実在日数と閏年まで検証します。前日・翌日・月移動はUTCのcalendar arithmeticで行い、browser/serverのlocal timezoneによる日付ずれを避けます。

Web App Manifestの固定`start_url`は`/launch`です。Launch routeは既存sessionを検証し、未認証なら`/login`、認証済みなら`APP_TIME_ZONE`の具体的な当日routeへ送ります。Today contextのDailyだけが`pageshow`、`visibilitychange`、`focus`でforeground復帰時の日付跨ぎを検出し、新しい具体日へclient navigationします。Calendarや前日・翌日から明示的に開いた過去日はこの監視を有効化せず、閲覧中の日付を維持します。

未来日はcalendarで選択・閲覧できますが、実績記録というproduct boundaryを守るため書き込み不可です。追加actionは入力日を検証し、編集・削除actionはsession由来user IDで取得した既存itemの`eaten_on`を検証します。Clientからfuture判定やuser IDを信用しません。

Calendarの記録indicatorは、対象月の開始日以上・翌月開始日未満を条件に、`select distinct eaten_on`を1 queryで取得します。日ごとのqueryは行いません。Daily pageも対象日のmeal itemsを1 queryでまとめて取得し、daily totalは保存せず取得結果から算出します。

## MEXT master and search

Production runtimeは専用LOGIN role `meal_runtime`でSupabase poolerへ接続し、全application queryをtransaction内で`meal_app`へ降格して実行します。MEXT importはruntimeから分離したadmin credentialを明示的に使います。`food_aliases`にも同じRLSと最小CRUD権限を適用します。

公式XLSXはimmutable rawとして保存し、parse、正誤overlay、normalized JSON、validation report、DB upsertを分離します。`MEXT`食品は`source_type + source_version + source_code`で一意です。Reimportは同じfood rowを更新しますが、既存meal snapshotには触れません。

検索indexは巨大なJavaScript bundleへ埋め込まず、authenticated routeからbackground取得します。NFKC-normalized display/official namesと、人手で確認した少数aliasを検索対象にし、rankingはdisplay exact、alias exact、featured、display prefix、alias prefix、display partial、official-name matchの順です。Index未準備時のserver fallbackにはprefix用B-tree indexとpartial search用`pg_trgm` GIN indexを使用し、最大20件を返します。

食品の入力単位は`g / 個 / 本 / 杯 / パック / 枚 / 食`に限定します。`1個あたり`や`1本あたり`のユーザー食品は、その単位をbasis/defaultの両方へ設定してg換算なしで比例計算します。100g基準では`g`と、ユーザーが`grams_per_unit`を登録した1つのdefault unitだけを表示します。換算値のない単位はUIに出さず、server actionでもsnapshotから許可単位を再検証します。MEXT masterへ推測換算値は書かず、必要なユーザーはMEXT食品を自分用食品へcopyして`1個=50g`等を登録します。既存meal itemは作成時snapshotを保持するため、後から換算値を編集しても変化しません。

`DEVELOPMENT_FIXTURE`は`INCLUDE_DEVELOPMENT_FIXTURES=true`の場合だけ検索対象にでき、production相当のdefaultでは除外します。特殊値によりP/F/C/kcalが完全でないMEXT食品は出典確認用に検索可能ですが、meal追加とuser foodへのcopyは禁止します。

## Fast food logging

Favoriteは`food_favorites(user_id, food_id)`だけを永続化します。Recent foodsはユーザーの`meal_items`をfoodごとにまとめた最終利用時刻、frequent amountsはfood・quantity・unitごとの利用回数と最終利用時刻から導出します。学習結果のduplicate tableは作りません。

検索前候補はFavorite、Recent、MEXT featuredの順にサーバーで取得し、food IDを重複排除します。候補に対するFavoriteとfrequent amountの付与はID集合を使うまとめqueryで行い、食品ごとのN+1を避けます。すべての履歴・Favorite queryはsession由来のuser IDを条件にします。

Dailyの食品pickerからは、食品辞書と同じschema・form fields・food INSERT queryを使って自分用食品を作成できます。Inline actionはsession由来user IDで、custom food INSERT、schemaVersion 1 snapshot生成、meal item INSERTを1 transaction内で行います。Foodとmeal itemは同じsubmission UUIDをそれぞれの既存unique constraintでclaimするため、retryやdouble tapでも両方が1件に留まり、途中失敗時は双方をrollbackします。作成formは開いた時だけclient chunkを読み込み、成功後にだけuser-private food search indexを再取得します。

自分用食品の削除はhard deleteではなく`foods.deleted_at`によるarchiveです。Session由来user IDと`source_type = USER`を同一updateで検証し、Favorite、参照するtemplate item、結果として空になったtemplateを同一transactionで整理します。Food Dictionary、server search、Recent、Favorite候補、client search indexはいずれもarchive済みrowを除外します。既存`meal_items.food_id`と保存済みsnapshot・計算値は変更しないため、過去DailyとSummaryは削除前の内容を維持します。Template本体の削除はowner条件付きでtemplate定義だけをcascade削除し、適用済みmealやfood rowには影響しません。

編集画面から自分用食品を削除した場合は、削除Server Action内でFood Dictionaryをrevalidateしてから`/foods`へredirectします。削除済みrowを除外する編集routeが先に再描画されて`notFound()`になる競合を避けます。一覧内削除は同じ画面に留まり、private client search indexも即時更新します。

## Meal copy and templates

Yesterday copyは前日の`meal_items`を新しい行へ複製し、JSON snapshotと計算済み栄養値を独立して保持します。対象日の同じmeal typeにある既存行は保持して追加します。各button submissionはUUIDで`meal_copy_requests`をatomicにclaimし、作成rowを`meal_copy_operations`のcopy batchへ紐付けます。同一request retryと、前回batchが1行でも残る間の新規copyは拒否します。Batchの全rowを削除した後は新しいrequest UUIDで再copyできます。User row lockにより異なるrequest UUIDのconcurrent copyも直列化し、business actionとnetwork idempotencyを分離します。

Template適用は`meal_items.source_template_item_id`でtemplate item単位のprovenanceを保持します。Template外の同じfoodや、同じfood/quantityを持つ別template itemとはidentityで区別します。再適用時は現在のtemplate definitionのうち同じ日・meal typeにprovenance rowがないitemだけをINSERTし、既存rowのquantityやsnapshotは変更しません。各明示操作は`meal_template_applications(user_id, request_id)`でnetwork retryをclaimし、user row lockとpartial unique indexで異なるrequest IDのconcurrent applyも重複させません。既存mealは曖昧な推測backfillをせずprovenance NULLのまま保持します。

Templateはuser-ownedな`meal_templates`とsnapshotを持つ`meal_template_items`で構成します。適用時はtemplate itemから新しい`meal_items`を作り、現在のfood masterには依存しません。すべての取得・更新・削除はsession由来のuser IDを条件にし、未来日制約もDB書き込み条件で再検証します。

Template内容の編集は`meal_template_items`だけを更新します。食品追加時にその時点のfood snapshotを作り、quantity/unit変更時は保存済みsnapshotで換算可否を検証します。過去に適用済みの`meal_items`へ更新を伝播させません。

## Meal photos and daily weight

写真はmeal typeごと・日付ごとに1枚とし、private Supabase Storage bucketへ保存します。BrowserはSupabaseへ直接接続せず、HEIC/HEIFを含むsourceをclient-sideでdecode・orientation補正し、長辺1600px・目標700KB（server上限1MB）のJPEGへ段階的に品質と解像度を調整してから、custom session cookieを検証するNode.js Route Handlerへ送信します。ServerはMIME、size、dimensionsを再検証し、object pathを`users/{session user id}/{date}/{meal type}/{random id}`として生成します。Client supplied user IDやobject pathは受け取りません。

`SUPABASE_SECRET_KEY`（legacy projectでは`SUPABASE_SERVICE_ROLE_KEY`）はserver-only moduleだけが読みます。このkeyはStorage RLSをbypassするため、RLSや`auth.uid()`はauthorization boundaryではありません。写真metadataを`meal_photos`からsession user ID・date・meal typeの複合条件で取得してから、private objectをserver proxy経由で返します。Bucketにはbrowser用policyを作らず、`anon`/`authenticated`の直接accessを許可しません。`npm run storage:setup`はprivate bucket、1MB上限、JPEG/WebP制限を再現可能に設定します。

写真replaceは新object upload後にmetadataを入れ替え、成功後に旧objectをStorage APIで削除します。Deleteもmetadataのowned rowを先に削除してからStorage APIでobjectを削除します。Metadata commit後・response前にDailyとSummaryをrevalidateし、clientも`router.refresh()`でupload前のprivate Router Cacheを破棄します。DBとStorageを跨ぐtransactionはないため、cleanup失敗時に非公開orphan objectが残る可能性はありますが、他ユーザーへの露出やmetadata破損を避ける順序にしています。

数人規模のV1ではcleanup cronを常設しません。Expired/revoked sessionと古いrate-limit rowは認証判定に使われず安全ですが蓄積するため、四半期または件数増加時にadmin maintenanceで削除します。Storageはmetadata pathとの集合差を同じmaintenanceで監査し、metadataなしobjectは十分なgrace period後だけ削除、objectなしmetadataは自動削除せず障害調査対象とします。Production監査時点では両方向のorphanは0件です。

体重は`daily_weights`にuser・日付ごと1件保存し、20〜500kg、0.01kg単位です。取得・upsert・deleteはすべてsession user IDを条件とし、未来日拒否はactionだけでなくrepositoryのSQL条件でも強制します。

## Production security

Session cookieはHttpOnly、SameSite=Lax、productionでは`__Host-` prefix・Secure・Path `/`です。MutationはOriginとforwarded Hostを照合します。React escapingを維持し、security headersでframe、object、base URI、外部script/connectを制限します。

Loginはclient addressとnormalized username、signupはaddress全体の緩い上限とaddress・normalized username単位の厳しい上限をSHA-256 key化したPostgreSQL fixed-window limiterで制限します。Vercelではplatformが保証する`x-vercel-forwarded-for`を優先します。IP headerがない環境ではHttpOnlyの端末別opaque tokenを使い、全利用者を`unknown` bucketへ集約しません。Serverless memoryに依存せず、login成功時だけcounterを削除します。Playwright E2Eはtimestamp付きuserでsignup、user food、meal永続化、再login、user isolationのcritical pathを検証し、実行ごとに新しいローカルPostgreSQLを作成し、終了時にテスト環境を破棄します。

## Daily summary

`/day/[date]/summary`は編集用daily画面と同じsession boundary、日付validation、repositoryを再利用するread-only viewです。栄養表示とdaily totalは`meal_items`へ保存済みの食品名・数量・単位・計算済みP/F/C/kcalから構築し、現在のfood masterは参照しません。このため元食品の更新・削除後もhistorical snapshotの表示結果は変化しません。

Summary取得は選択日に対してmeal items、meal photo metadata、daily weightをownership条件付き1 statementで取得します。Meal typeやmeal itemごとのqueryは発行せず、取得済み配列をapplication内で5つのmeal typeへgroup化します。写真本体は既存のprivate proxy routeを通じて必要なthumbnailだけbrowserから取得し、proxy側でもsession user IDと日付・meal typeによるownership確認を行います。

Desktopは7列の比較tableを維持し、mobileは同じdataを食品名・quantity・kcalの1行目とP/F/Cの2行目へ再配置するcompact ledgerを表示します。Weightとdaily totalは上部の1つのcompact overviewに集約し、0品mealは見出しと短い0品行だけ、写真は小型thumbnailだけを表示して縦方向のscroll量を抑えます。
