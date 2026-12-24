# テキーラ！専用アプリ

バンドメンバー向けの運営ポータル。タスク管理・日程調整・ライブスケジュール・楽曲管理をモック環境で試せます。

## ローカル起動

Node.js 24.x で実行します。npm は Node.js に同梱のものを使用します。

```sh
npm ci
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開くと、サンプルタスクの確認と、追加・編集・削除・ステータス変更ができます。テーマの選択はブラウザーに保存されます。

- 担当者に「全員」を選ぶと、ヘッダーで選んだメンバーとしてチェックできます。全員がチェックを付けると、タスクは一覧から外れます。
- タスクには Google Drive などで共有した音源の URL を入力できます。保存したリンクはタスク一覧から開けます。
- タスクには「楽曲・企画・スケジュール・その他」のカテゴリを付けられます。タスク一覧の「メモ」から日時付きで追記し、新しい順・古い順を切り替えられます。
- 「JSONをインポート」でタスクを一括登録できます。項目と入力例は [タスク一括インポート仕様](docs/task-import.md) を参照してください。
- [日程調整](http://localhost:3000/schedules) では、スタジオ・ライブ・飲み会の予定を作成できます。仮押さえから確定に変更する際は候補から確定日時を選択します。場所や集合時間などは任意項目として追加できます。
- 全メンバーがすべての候補に回答すると、ヘッダーのベルにアプリ内通知が届きます。モックメンバーを切り替えると、各自の回答と通知の既読状態を試せます。
- 日程調整のライブ予定から「ライブ情報を追加」で紐づけると、「ライブ詳細・セットリスト」から演奏順や開催情報を確認できます。紐づけたライブの開催日は日程調整の確定日に連動します。ライブを単独で登録することもできます。
- 期限・候補日時・開催日は日本時間の曜日を表示し、土曜は青、日曜は赤で表示します。
- ライブ詳細の「チケット管理」から「予約を追加」で、メンバーがよみかた・枚数・紹介メンバー・メンバー用のメモを直接登録できます。
- 公演のチケット管理画面から、来場者向け受付リンクを任意で発行・停止できます。初期状態は受付停止です。来場者はログインせず、よみかたと枚数（1〜10枚）を入力します。
- よみかたはひらがなに統一し、空白や中点を除いて公演ごとに重複を判定します。キャンセル済みの予約も重複判定に含むため、同じよみかたで再度予約を受ける場合は管理画面で元の予約を更新します。
- チケット管理では紹介メンバー・受取・精算の状況を更新できます。
- ライブの追加・編集でチケット単価とノルマ金額を入力できます。予約売上見込は有効な予約枚数×単価、差引収益は精算済みのチケット売上−ノルマ金額です。打ち上げ代はこの集計に含みません。
- 打ち上げを開催する場合はメンバーと来場者それぞれの1人あたりの料金を入力します。以前の共通料金は、来場者料金を設定するまで両方に使われます。
- チケット管理ではライブ来場と打ち上げ代の支払状況をチェックで更新できます。ライブのチケット枚数と打ち上げ参加人数は個別に指定でき、来場者の打ち上げ代は「来場者の単価×参加人数」を初期値とします。
- [楽曲管理](http://localhost:3000/songs) では、曲名、BPM、キー、パート別メモを登録できます。「共有URLを追加」から音源・譜面・歌詞を選び、バンド内に共有した Google Drive のURLを入力してください。楽曲一覧のリンクから各ファイルを開けます。
- 「Drive モックから選ぶ」で、サーバーが返すサンプルを利用できます。サンプルの共有URLにはダミーIDが入っています。
- 「メンバー」で表示名・パートの登録と編集、無効化・再有効化ができます。無効化から6か月経つと削除ボタンが有効になります。全員タスクと日程調整の完了判定は有効なメンバーで行います。

## API

管理 API は `Authorization: Bearer <ID token>` を要求します。Firebase Admin SDK がトークン、失効状態、許可リスト、有効なプロフィールを検証します。各管理ページもセッション Cookie の JWT とメンバー資格をサーバーで検証します。Firebase に接続できない場合は管理画面とデータへのアクセスを拒否します。

- `GET /api/tasks` はタスクと担当者候補を返します。`POST /api/tasks`、`PATCH /api/tasks/{id}`、`DELETE /api/tasks/{id}` でモックを更新できます。
- `PUT /api/tasks/{id}/checks` で「全員」タスクの自分のチェックを更新します。
- `POST /api/tasks/{id}/notes` に `{"text":"追記内容"}` を送ると、日時付きでメモを追加します。
- `GET /api/schedules` と `POST /api/schedules` で予定の取得・作成、`PUT /api/schedules/{id}` と `PUT /api/schedules/{id}/responses` で予定の編集・回答を行います。通知の取得と既読の更新には `GET` と `PUT /api/schedule-notifications` を使います。
- `GET /api/lives`、`POST /api/lives`、`GET /api/lives/{id}`、`PUT /api/lives/{id}` でライブの一覧・作成・詳細・編集を行います。
- `GET /api/lives/{id}/tickets` で予約を取得し、`POST /api/lives/{id}/tickets` で登録、`PATCH /api/lives/{id}/tickets/{ticketId}` で更新します。リンクは `PUT /api/lives/{id}/tickets/link` に `{"enabled":true}` または `{"enabled":false}` を送って管理します。
- 来場者は共有リンクから予約画面を開けます。公開予約 API は GET・POST ともに `TEQUILA_PUBLIC_ORIGIN` と一致するサイトからの同一オリジン通信を要求し、フォーム送信では Origin と CSRF ヘッダー・Cookie の一致も検証します。受付停止後に再開すると新しいリンクになります。
- 楽曲の一覧・登録は `GET` と `POST /api/songs`、編集・削除は `PUT` と `DELETE /api/songs/{id}` で行います。`GET /api/drive` は音源・譜面・歌詞のモック一覧を返します。
- `DELETE /api/members/{id}` は無効化から6か月を経過したプロフィールを削除します。未経過または有効なプロフィールには `409` を返します。

## Firebase の構成

`TEQUILA_BACKEND` に `mock` または `firebase` を指定します。本番起動と Vercel では Firebase が必須です。開発サーバーのモックは localhost、127.0.0.1、::1 のログイン画面から利用できます。モックデータはサーバープロセス内に保存され、再起動で初期化されます。

`src/types/firebase.ts` の `Collections` が Firestore のコレクションと TypeScript 型の対応を定義します。日付・時刻は既存の日本時間の文字列を保存します。

| コレクション | ドキュメントID | 保存する型・項目 |
| --- | --- | --- |
| `users` | メンバー UID | `TaskMember`。ログイン用の `email` は必須。無効化したメンバーは `disabledAt` を持つ |
| `memberHistory` | メンバー UID | 削除後も履歴に表示する UID と表示名 |
| `memberAllowlist` | Firebase Auth の UID | ドキュメントの存在で許可を判定。メンバー登録時にサーバーが作成 |
| `tasks` | タスク ID | `Task` |
| `taskImports` | インポート ID | リクエスト内容と登録件数 |
| `schedules` | 予定 ID | `Schedule` |
| `scheduleNotifications` | 通知 ID | `ScheduleNotification` の `read` を `readBy`（UID の配列）として保存 |
| `lives` | 公演 ID | `LiveInput` と ID。表示用の日付と日程調整の詳細は取得時に組み立て |
| `tickets` | 予約 ID | `Ticket` と `liveId` |
| `reservationLinks` | 公演 ID | 有効な受付リンクのトークン |
| `songs` | 楽曲 ID | `Song` |

アプリの書き込みでは表示順のために `_position` を付けます。管理 API の認可と更新はサーバーで行い、クライアントからの直接アクセスは `firestore.rules` で拒否します。

### 実 Firebase への切り替え

1. Firebase プロジェクトで Firestore と Authentication の Google プロバイダを有効にし、アプリのドメインを Authentication の承認済みドメインに登録します。
2. `firestore.rules` のルールを対象プロジェクトに反映します。Firebase Admin SDK 用に Application Default Credentials を設定します。Vercel でサービスアカウントを使う場合は、`FIREBASE_CLIENT_EMAIL` と `FIREBASE_PRIVATE_KEY` をサーバー専用の環境変数に設定できます。
3. 初期メンバーは Firebase Auth の UID をドキュメント ID として `memberAllowlist/{uid}` と `users/{uid}` を作成します。後者には `displayName`、`part`、`email`（Google ログイン用）、`disabled: false` を登録します。以降はメンバー管理の追加フォームで本人の Google ログイン用メールアドレスを登録してください。Firebase Auth は同じメールアドレスでアカウントをリンクする設定を使用します。
4. ローカルでは `.env.local` に設定値を入力します。Vercel では同じ項目を対象環境の環境変数に追加します。Web アプリと Admin SDK のプロジェクト ID を一致させ、`TEQUILA_BACKEND=firebase` に変更してから起動または再デプロイします。Google Drive の一覧 API は引き続きモックを返します。

```dotenv
TEQUILA_BACKEND=firebase
TEQUILA_PUBLIC_ORIGIN=https://your-app.example.com
FIREBASE_PROJECT_ID=your-firebase-project
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-firebase-project
NEXT_PUBLIC_FIREBASE_API_KEY=your-web-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-firebase-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_APP_ID=your-web-app-id
```

Admin SDK にサービスアカウントを指定する場合は、`FIREBASE_CLIENT_EMAIL` と `FIREBASE_PRIVATE_KEY` も設定します。Application Default Credentials を使う環境ではこの2項目は空欄のままで構いません。

`TEQUILA_PUBLIC_ORIGIN` には来場者向け予約で使用する公開サイトの HTTPS オリジンを設定します。発行する共有リンクもこのオリジンを使います。Vercel の別名ドメインやプレビュー URL で管理画面を利用する場合も、共有リンクの宛先は設定した公開サイトです。

Google の本人確認後に、アプリのサーバーがメンバー資格を判定します。登録のない UID、許可リストにない UID、無効化されたプロフィールは管理セッションを取得できません。メンバー管理から追加すると、サーバーが Firebase Auth でアカウントを作成または取得し、その UID でプロフィールとログイン許可を同一トランザクションに保存します。保存に失敗した場合は同じメールアドレスで再登録できます。メールアドレスはサーバーで形式を検証し、前後の空白を除去して小文字で保存します。プロフィール編集でログイン用メールアドレスの変更はできません。

LINE などのアプリ内ブラウザーでは、共有メニューから Safari または Chrome でログインページを開きます。アプリ内ブラウザーと判定した場合、ログイン画面に外部ブラウザーの案内と URL を表示します。

### Firebase 側でのログイン制限

`functions/` のブロッキング関数は、クライアントからの新規登録およびログイン時に Firebase が渡す UID を `memberAllowlist/{uid}` と `users/{uid}` に照合します。許可リストにあり、有効なメールアドレスを持つ有効なプロフィールに対応する UID だけログインできます。Admin SDK によるメンバー登録と、Vercel 側の JWT・メンバー照合は引き続き使用します。すでに発行されたトークンでアプリにアクセスする場合も、サーバー側で有効状態を確認します。

1. 対象 Firebase プロジェクトの Authentication を Identity Platform に切り替えます。Cloud Functions のデプロイには Blaze プランが必要です。Google プロバイダと同じメールアドレスでアカウントをリンクする設定を有効にし、匿名認証は無効にします。ブロッキング関数が実行されないカスタム認証は、このアプリでは使用しません。
2. 初期ユーザーの Firebase Auth の UID と、有効な `users/{uid}` および `memberAllowlist/{uid}` を同じプロジェクトで確認します。Cloud Functions の実行サービスアカウントには Firestore の読み取り権限が必要です。
3. Node.js 24 で次のコマンドを実行します。デプロイ先には `FIREBASE_PROJECT_ID` と同じ値を指定します。

```sh
npm ci --prefix functions
npm test --prefix functions
npx firebase-tools@latest login
npx firebase-tools@latest deploy --only functions:tequila-auth --project YOUR_FIREBASE_PROJECT_ID
```

4. Authentication の設定で新規作成とログインのブロッキング関数が登録されたことを確認します。初期ユーザー、メンバー管理で追加した有効ユーザー、未登録ユーザー、無効化済みユーザーでログインを確認します。

ブロッキング関数を削除する場合は、先に Authentication の設定から該当トリガーを解除します。Firebase の関数は Vercel と別にデプロイします。 [Firebase のブロッキング関数](https://firebase.google.com/docs/auth/extend-with-blocking-functions) · [Firebase の料金プラン](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)

### Firebase Admin と Vercel の実行設定

Vercel の Production と、Firebase を使う Preview 環境に `NODE_OPTIONS=--experimental-require-module` を追加してから再デプロイします。既存の `NODE_OPTIONS` があれば、その値にこのフラグを追加します。現在の Firebase Admin の間接依存 `jwks-rsa` が `jose` を読み込むために、Vercel の公式設定で Node.js の `require(esm)` を有効にします。ビルドは標準の `npm run build` を使います。 [Vercel の Node.js 実行設定](https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration)

`package.json` と `.nvmrc` で Node.js のメジャーを揃え、`npm ci` で `package-lock.json` の依存バージョンを再現します。Firebase Admin や直接依存を更新する場合は、対象を指定して更新し、ロックファイルを一緒に更新します。Node.js 24 で下記の検証を実行し、Vercel の Preview で Google ログインと管理画面のデータ取得を確認してから本番へ反映します。

### 無効化したメンバーの削除

無効化した日時から日本時間で暦の6か月が経過すると削除できます。6か月後の月に同じ日がない場合は月末を使います。再有効化すると無効化日時が解除されます。無効化日時の記録がない既存メンバーは、更新後に名簿を初めて読み込んだ日時から数えます。

確認ダイアログで削除を確定すると、Firestore のトランザクションで `memberHistory` に UID と表示名を保存し、`users` のプロフィールを物理削除します。担当・回答・出欠・支払いなどは履歴として残ります。自動削除は行いません。

以前の `users.purgeAfter` の TTL ポリシーを有効にした環境では、切り替え前に Google Cloud コンソールでそのポリシーを無効化してください。既存プロフィールの `purgeAfter` は、更新後の名簿取得時に除去します。 [Firestore の TTL を無効化する手順](https://firebase.google.com/docs/firestore/ttl#disable_a_ttl_policy)

## 検証

```sh
npm test
npm run typecheck
npm run lint
npm run build
```
