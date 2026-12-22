# AGENTS.md

## 1. プロジェクト概要

テキーラ！専用アプリは、単一のバンドのメンバー（5〜10名）が使う運営ポータル Web アプリケーション。管理画面は許可されたメンバー向けとする。取り置き予約はメンバーがチケット管理画面で登録するか、公演ごとに発行した受付リンクから来場者が申し込む。

### 主な機能

1. **タスク管理** — ライブ準備、広報、機材手配などのタスクについて、担当者、期限、ステータス、音源URLを管理する。「全員」を担当者に選んだタスクは、全員がチェックすると一覧から外れる。
2. **ライブスケジュール** — 日程、会場、開場・開演時刻、対バン、持ち時間、セットリスト、詳細メモを管理する。日程調整のライブ予定に紐づけ、予定からライブ詳細と演奏順を確認できるようにする。
3. **日程調整** — スタジオ、ライブ、飲み会の候補日時を出し、メンバーが候補ごとに○・△・×で回答できるようにする。予定は仮押さえ・確定の状態と任意の項目を持ち、全員の回答がそろったときにメンバーに通知する。
4. **楽曲管理** — 音源、譜面、歌詞などのファイル本体は Google Drive に置く。アプリでは曲名、BPM、キー、パート別メモ、Drive の共有リンクを管理する。
5. **ライブチケット・打ち上げ管理** — メンバーは予約のよみかた、枚数、紹介メンバー、チケット受取状況、精算状況、内部メモを管理する。公演ごとに打ち上げの有無を選び、開催する場合は基本料金とメンバーの出欠、予約ごとの参加有無・人数・参加料・支払状況を管理する。

## 2. 技術スタック・インフラ構成

| 用途 | 採用技術 |
| --- | --- |
| フレームワーク | Next.js（App Router） |
| 言語 | TypeScript |
| スタイリング | Tailwind CSS |
| UI コンポーネント | shadcn/ui など |
| データ永続化 | Firebase / Cloud Firestore |
| 認証 | Firebase Authentication（Google ログイン、またはメールアドレスとパスワード） |
| ホスティング・デプロイ | Vercel |

## 3. 設計方針・制約

### 小規模運用

- データは単一バンドのものとして扱い、組織 ID による分離やマルチテナント化は行わない。
- 許可されたメンバーは原則としてすべてのデータを閲覧・編集できる。複雑なロールベースの権限管理は導入しない。
- 課金機能、利用規約への同意フロー、複雑なパスワード再設定の導線は実装しない。

### モバイルファースト

- スタジオ内や移動中のスマートフォン利用を想定し、タップ領域を十分に確保する。画面幅に応じてレイアウトを調整し、確認や入力がしやすい UI にする。

### Google Drive 連携

- Firestore には Google Drive の共有 URL と表示名・種別（音源、譜面、歌詞、動画など）を保存し、アプリから外部リンクとして開けるようにする。
- Drive 上でも、対象ファイルの閲覧権限をメンバーに限定する。初期段階では Drive API 向けの追加 OAuth 連携や、アプリからのファイルアップロードは実装しない。

### Firebase のアクセス制御とコスト

- 管理 API はサーバーで Firebase Auth の ID トークンと、UID が許可リストに登録された有効なメンバーであることを検証する。許可リストは運用者が管理する。
- Firestore はサーバー経由で読み書きし、クライアントからの直接アクセスはルールで拒否する。公開予約 API は有効な受付リンクと CSRF トークンを検証し、来場者向けの入力項目だけを処理する。
- 一覧やリアルタイム購読は画面で必要な範囲に絞り、不要な読み取りを避ける。

## 4. 推奨データモデル（Firestore コレクション案）

### `users`

- `uid`、`displayName`、`part`（Vo / Gt / Ba / Dr など）、`disabled`
- 無効化したプロフィールに `disabledAt` を保存する。日本時間で暦の6か月が経過すると確認ダイアログから手動削除できる。削除時に `memberHistory` に履歴表示用の UID と表示名を残し、プロフィールを物理削除する。

### `tasks`

- `title`、`assigneeId`（担当メンバー ID、または `all`）、`dueDate`、`status`（`todo` | `doing` | `done`）、`notes`
- `checkedBy`（チェック済みのメンバー ID の配列）、`archived`（全員のチェック完了時に一覧から除外）
- `audioUrl`（任意の音源URL）
- `category`（`music` | `planning` | `schedule` | `other`。省略時は `other`）
- `noteEntries`（日時付きのメモ追記。元のメモは `notes` に保持する）

### `lives`

- `title`、`date`、`venue`、`openTime`、`startTime`
- `coPerformers`（対バンの一覧）、`slotMinutes`（持ち時間、分）、`setlist`、`memo`
- `scheduleId`（任意の日程調整 ID）。紐づけ時は日程調整の確定日を開催日に使う。
- `afterParty`（開催有無、開催時に必須の1人あたりの料金、メンバー別の出欠・支払、内部メモ）。開催なしの公演では予約の打ち上げ情報を編集できない。

### `tickets`

ライブごとの取り置き予約。トップレベルの `tickets` または `lives/{liveId}/tickets` のサブコレクションとして管理する。

- `liveId` — 対象ライブ ID。サブコレクションの場合は親ドキュメントの ID を使える。
- `reading` — 予約者のよみかた。ひらがなに統一して空白・中点を除いた値を使い、キャンセル済みを含めて公演内で一意にする。
- `quantity` — チケット枚数。
- `invitedBy` — 紹介メンバー ID。
- `status` — 予約・精算状況（`reserved` = 予約済み・未精算、`paid` = 精算済み、`cancelled` = キャンセル）。
- `isCollected` — チケット受取済みかどうか（`boolean`）。精算状況とは独立して記録する。
- `memo` — 予約全体に関するメモ。
- `afterParty` — 打ち上げ参加情報。
  - `isAttending` — 参加するかどうか（`boolean`）。
  - `count` — 参加人数（`number`）。参加時の入力初期値にはチケット枚数を使ってよい。
  - `fee` — 予約全体の参加料（円、`number | null`）。参加時は入力必須で、`0` は無料。初期値は1人あたりの料金と人数から計算する。
  - `isPaid` — 打ち上げ代の支払状況（`boolean`）。
  - `memo` — 打ち上げに関するメモ（到着予定など）。

### `schedules`

- `title`、`type`（`studio` | `live` | `party`）、`status`（`tentative` | `confirmed`）
- `candidates` — 日本時間の候補日時の配列。モックでは日時文字列を候補のキーにも使う。
- `responses` — メンバーごとの候補 ID に対する回答（○・△・×）とコメント。
- `decidedDate` — 確定した日時。未確定の場合は `null`。
- `fields` — 任意の項目名と内容の配列。

### `songs`

- `title`、`bpm`、`key`、`status`（`idea` | `practicing` | `ready`）
- `driveFolderUrl`（共有フォルダ URL）、`links`（表示名・種別・URL の配列）
- `partNotes`（パートごとのメモ）、`memo`（楽曲全体のメモ）

## 5. コーディング規約

- Next.js App Router の規約に従う。データの取得・更新は Route Handler を経由し、サーバーで入力を検証する。Firestore と Auth の実装は同じ抽象クラスを使い、ローカルモックと実 Firebase を切り替える。
- ローカル環境の変数は `.env.local` で管理する。Firebase のクライアント設定値には `NEXT_PUBLIC_FIREBASE_*` のプレフィックスを付け、サーバー専用の認証情報には `NEXT_PUBLIC_` を付けない。`.env.local` はコミットしない。
- 共有する型定義は `src/types/` に集約し、`any` の使用を避ける。
- 日時の入力・表示は日本標準時（`Asia/Tokyo`）に統一し、`date-fns` などの軽量なライブラリを使う。時刻のない日付は、表示時のタイムゾーン変換で日付がずれないように扱う。
- 期限、日程の候補・確定日時、ライブ開催日の表示には曜日を添える。曜日の文字は土曜を青、日曜を赤で表示する。

## 6. エージェントへの作業指示

- 新機能を追加する前に、既存のディレクトリ構成と `src/types/` の型定義を確認する。
- Firebase のセキュリティルールや環境変数の追加・変更が必要な場合は、コード変更とあわせて設定手順を提示する。
- 仕様が曖昧な場合は、小規模バンドでの運用負荷が低いシンプルな案を採用し、実装後に判断した内容を報告する。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
