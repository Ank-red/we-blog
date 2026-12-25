# 更新履歴

## [1.0.0-pre.7] - 2026-12-26

### 🛠️ 変更・改善

- 結果型を共通化し記事管理・Markdown 処理モジュールを責務分割 ([`7817ddc`](https://github.com/Ank-red/we-blog/commit/7817ddc))

## [1.0.0-pre.5] - 2026-12-11

### 🛠️ 変更・改善

- 編集中の内容を捨てる前の確認を、ブラウザ標準の確認窓から画面内の確認ダイアログに変更 ([`435ecfa`](https://github.com/Ank-red/we-blog/commit/435ecfa))

### 🗑️ 削除

- 他のブログ用の変換機能をなくし、代わりに独自テーマの作り方ガイドを追加 ([`819721d`](https://github.com/Ank-red/we-blog/commit/819721d))

## [1.0.0-pre.4] - 2026-12-08

### ✨ 追加

- 全 13 Svelte コンポーネントのコンパイル・SSR 検証およびセキュリティ回帰テストを追加 ([`66e0537`](https://github.com/Ank-red/we-blog/commit/66e0537))

### 🛠️ 変更・改善

- toolkit-dev を v1.0.0-pre.7 へ更新し svelte-check を bun --bun 実行へ統一 ([`2e248a5`](https://github.com/Ank-red/we-blog/commit/2e248a5))

### 🐛 修正

- Urara unlisted 保護・.mdx 維持・CMS 安全ガード・テーマ UI の XSS/A11y/レスポンシブ修正 ([`53f49af`](https://github.com/Ank-red/we-blog/commit/53f49af))
- CSS/HTML/URL サニタイズ強化・PAT 再帰マスク・Markdown/SEO/Astro 互換を修正 ([`134fef8`](https://github.com/Ank-red/we-blog/commit/134fef8))
- .gitignore のログ除外ワイルドカード破損を修復し worktree やローカル秘匿除外を拡充 ([`34caa72`](https://github.com/Ank-red/we-blog/commit/34caa72))

## [1.0.0-pre.3] - 2026-12-07

### 🛠️ 変更・改善

- CMS 画像 D&D/ペースト・下書き復元・未知 frontmatter 保持・BeerCSS 5 テーマ反映を実装 ([`d7e28e9`](https://github.com/Ank-red/we-blog/commit/d7e28e9))
- astro:content を @ankred/we-blog/astro へ完全隔離し draft 除外・ヘルパーを拡充 ([`e38ec8f`](https://github.com/Ank-red/we-blog/commit/e38ec8f))

### 🐛 修正

- sanitizeCustomCss のコメント・エスケープ難読化および外部 url(...) 遮断を強化 ([`2c07fb9`](https://github.com/Ank-red/we-blog/commit/2c07fb9))
- siteThemePath 変更時に旧 siteThemeSha と既定値フラグを即時リセット ([`8944dc1`](https://github.com/Ank-red/we-blog/commit/8944dc1))
- 上書き防止・mediaDir/mediaPublicPath 注入・PAT マスク・下書き安全保存を実装 ([`6a2e348`](https://github.com/Ank-red/we-blog/commit/6a2e348))
- 未知 frontmatter 非破壊往復とプロトコル相対 URL XSS 遮断を実装 ([`b84bb77`](https://github.com/Ank-red/we-blog/commit/b84bb77))

## [1.0.0-pre.2] - 2026-12-07

### ✨ 追加

- UraraCMS 互換の Frontmatter 双方向変換と DaisyUI テーマアダプタを追加 ([`5d42990`](https://github.com/Ank-red/we-blog/commit/5d42990))
- 閲覧側内蔵デフォルトテーマ (beercss-default) とテンプレート優先オーバーライド機構を追加 ([`f063647`](https://github.com/Ank-red/we-blog/commit/f063647))
- テーマエンジンを実動化し CMS 記事一覧・編集・削除・プレビュー UI を整備 ([`c42608d`](https://github.com/Ank-red/we-blog/commit/c42608d))
- ブログ基盤ヘルパーと RSS 2.0・SEO メタ生成機能を追加 ([`262bdc0`](https://github.com/Ank-red/we-blog/commit/262bdc0))
- 標準コンテンツ契約を拡張し Markdown 双方向コアと安全プレビューを追加 ([`b6882e2`](https://github.com/Ank-red/we-blog/commit/b6882e2))
- 規約・ドキュメント・@ankred/toolkit-dev v1.0.0-pre.3 および Svelte 5 + BeerCSS CMS 基盤を整備 ([`70ca13c`](https://github.com/Ank-red/we-blog/commit/70ca13c))

### 🛠️ 変更・改善

- 管理画面テーマと公開サイトテーマの設定・GitHub 同期・CMS UI を完全分離 ([`807bd5e`](https://github.com/Ank-red/we-blog/commit/807bd5e))

### 🐛 修正

- GitHub クライアントの上書き更新 sha・競合処理と CRUD・画像送信・設定永続化を整備 ([`2c01b9c`](https://github.com/Ank-red/we-blog/commit/2c01b9c))
- パッケージの依存関係を修正し、正常にAstroが動作するよう変更、その他整理 ([`55b7ad1`](https://github.com/Ank-red/we-blog/commit/55b7ad1))
