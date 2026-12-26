# mypage

Hama Toshiya の個人ホームページ。Astro 7(静的出力)+ React islands 構成。Cloudflare Workers (static assets) にデプロイしています。

本番サイト: <https://toshi-page.mayabase.workers.dev/>

設計の詳細は [docs/design.md](./docs/design.md) を参照。
記事の追加・公開手順は [docs/article-authoring.md](./docs/article-authoring.md) を参照。

## 必要環境

- [Bun](https://bun.sh/) 1.5+(アプリの実行・依存管理・`bun lint` / `bun fmt`)
- Node.js 26.15.1 LTS（CI とローカル CLI・カバレッジ計測に使用。バージョンは `.node-version` を参照）

## セットアップ

```sh
bun install
```

## 開発

```sh
bun run dev        # 開発サーバー http://localhost:4321
bun run storybook  # Storybook http://localhost:6006
```

## チェック

```sh
bun run check      # lint / format / markdown / typecheck / test / build を一括実行
```

個別実行:

| コマンド                                  | 内容                                           |
| ----------------------------------------- | ---------------------------------------------- |
| `bun run lint`                            | `bun lint`                                     |
| `bun run lint:styles`                     | Stylelint                                      |
| `bun run format` / `bun run format:check` | `bun fmt`(`.astro` は Prettier プラグイン経由) |
| `bun run lint:md`                         | markdownlint-cli2                              |
| `bun run typecheck`                       | astro check + tsc                              |
| `bun run test`                            | Vitest                                         |

## サイト内検索 (Pagefind)

検索インデックスは `bun run build` 時に生成されます。dev サーバーで `/search/` を試す場合は、
先に一度 `bun run build` を実行してください(dev では `dist/pagefind` が配信されます)。

## ビルドとプレビュー

```sh
bun run build       # dist/ に静的サイトを出力
bun run preview     # ビルド成果物をプレビュー
bun run preview:cf  # wrangler で Cloudflare 互換配信(dist/ が必要)
```
