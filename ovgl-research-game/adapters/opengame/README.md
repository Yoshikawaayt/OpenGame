# OpenGameでの起動

対象は研究モード対応のOpenGame 0.6.0（変更前の基準コミット `43520e1`）です。独立版から呼ぶ場合は、環境変数 `OPENGAME_ROOT` に連携済みリポジトリの絶対パスを指定します。以下はリポジトリのルートから実行する例です。

## E　研究モード

Node.js 20以降とビルド済みのローカルCLIを使用します。新規環境では `npm ci`、本体変更後は `npm run bundle` を実行します。通常の[モデル・認証設定](../../../docs/users/configuration/api-keys.md) に加え、分類とGDD生成用のreasoning providerが必要です。鍵を依頼文に含めないでください。

```powershell
# 配置と検査だけを実行。APIを呼び出さず、依頼文も不要
node ovgl-research-game/adapters/opengame/launch.mjs --project ../case-01-E --prepare-only

# 初回は共通依頼文のUTF-8ファイルを指定
node ovgl-research-game/adapters/opengame/launch.mjs --project ../case-01-E --prompt-file ../case-01.md

# 終了後に同じ記録から再開する場合
node ovgl-research-game/adapters/opengame/launch.mjs --project ../case-01-E --resume
```

短い依頼文は `--prompt "依頼文"` でも指定できます。初回の依頼は `research/input.md` に保存し、そのまま対話型CLIに渡します。質問にはその対話で回答します。`--resume` は保存したファイルから作業を再開するためのもので、過去の会話履歴自体を復元する機能はありません。初期入力や指示が既存ファイルと異なる場合は新しいプロジェクトを使います。

起動時に `.qwen/system.md`、`.qwen/skills/ovgl-research-game/`、`research/distribution.json` を用意します。後者に共通本文、連携ファイルと統合システム指示のハッシュを保存します。研究モードの設定は子プロセスに限定します。

## D　通常モード

Eと別の空の作業先を使います。研究モードの環境変数、システム指示、Skillがないことを確認し、同じローカルCLIを通常起動します。

```powershell
$cli = (Resolve-Path ./dist/cli.js).Path
$request = Get-Content -Raw -Encoding utf8 ../case-01.md
New-Item -ItemType Directory ../case-01-D
Push-Location ../case-01-D
try { node $cli -i $request } finally { Pop-Location }
```

## 接続範囲と検査

[連携手順](integration.md) が保存先と設計の反映先を定めます。Eでは `generate_gdd` が草案を一度保存します。生成した草案、確定GDD、研究仕様書がそろい、仕様書の先頭行が「状態：実装可」または「状態：限定試作可」の場合に限り、アセット・マップ生成ツールが先へ進みます。シェル操作、設定・コードの編集、質問の適切さや限定範囲の遵守はエージェントへの指示に依存します。実験では対話とツール履歴を保存してください。

```sh
node ovgl-research-game/scripts/build.mjs --check
node --test ovgl-research-game/tests/package.test.mjs
npm run test --workspace=packages/core -- --coverage.enabled=false src/tools/ovgl-review.test.ts
```
