---
title: 'pnpm-lock.yaml にしかない推移的依存の Dependabot アラートを解消する'
seoTitle: 'pnpm-lock.yaml にしかない推移的依存の Dependabot アラートを解消する'
slug: 'solve-dependabot-alerts.ja'
description: 'どの package.json にも載っていない脆弱な推移的依存を、pnpm why、pnpm update、pnpm overrides で特定して更新する手順を紹介します。'
pubDate: '2026-12-30'
updatedDate: '2026-12-30'
tags: ['pnpm', 'dependabot', 'security', 'dependencies']
coverImage: './cover.png'
---

# pnpm-lock.yaml にしかない推移的依存の Dependabot アラートを解消する

Dependabot が報告するパッケージが、どの `package.json` にも載っていないことがあります。pnpm は解決したバージョンを `pnpm-lock.yaml` に記録するため、アラートは推移的依存を指します。まず依存元を特定し、その経路を更新します。

## 依存元を特定する

ワークスペース全体に対して `pnpm why` を実行します。`<packageName>` をアラートのパッケージ名に置き換えます。

```shell
pnpm why <packageName> -r
```

出力は逆方向の依存ツリーです。報告されたパッケージがルートに置かれ、そこからワークスペースのパッケージへ向かう枝に依存元が並びます。

各依存元が宣言しているバージョン範囲を確認するには `--ranges` を付けます。

```shell
pnpm why <packageName> -r --ranges
```

修正版がその範囲に収まるかどうかで、次の3つの方法を選びます。

## 方法1. 親パッケージを更新する

親パッケージの新しいバージョンが脆弱な依存を外したり、修正版へ上げたりしている場合は、親を更新します。

```shell
pnpm update <parentPackageName> -r
```

このコマンドは、各 `package.json` が宣言する範囲内で親を更新します。修正に親のメジャーアップデートが必要なら、先に `package.json` の範囲を変更します。`package.json` を書き換えずに `pnpm-lock.yaml` だけ更新したい場合は `--no-save` を付けます。

## 方法2. 推移的依存を再解決する

親の宣言範囲がすでに修正版を許可している場合は、依存グラフ全体で対象パッケージを再解決します。

```shell
pnpm update <packageName> -r --depth Infinity
```

通常 `pnpm update` は直接依存を対象にします。`--depth Infinity` を付けると推移的依存までたどります。親を変えずに `<packageName>` のロック済みバージョンを上げられます。`package.json` の範囲を保つ場合は `--no-save` を付けます。

実行しても `pnpm-lock.yaml` が変わらない場合は、どの親の範囲も修正版を許可していません。方法3へ進みます。

## 方法3. overrides で修正版に固定する

親が修正版を含まない範囲を宣言している場合は、ワークスペースルートからバージョンを上書きします。ルートの `package.json` に `pnpm.overrides` を追加します。

```json
{
  "pnpm": {
    "overrides": {
      "<packageName>@<x.y.z": ">=x.y.z"
    }
  }
}
```

キーはセレクタです。`<packageName>@<x.y.z` は、宣言範囲に `<x.y.z` 未満のバージョンを含む依存エッジに一致します。すでに修正版以降だけを要求している親はそのままです。値は pnpm が代わりに解決する範囲です。

`<x.y.z` にはアドバイザリの修正版を入れます。例えば `"qs@<6.14.1": ">=6.14.1"` のように書きます。その後、lockfile を再生成します。

```shell
pnpm install
```

`overrides` は `pnpm-workspace.yaml` に書くこともできます。ルートにのみ効くため、下位パッケージの `package.json` に書いても反映されません。

## 結果を確認する

修正版が解決されていることと、CI の frozen install が通ることを確認します。

```shell
pnpm why <packageName> -r
pnpm audit
pnpm install --frozen-lockfile
```

`pnpm audit` で残っている警告を確認します。更新された `pnpm-lock.yaml` と、変更した場合は `package.json` をコミットします。
