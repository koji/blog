---
title: 'Fix Dependabot alerts for transitive dependencies in pnpm-lock.yaml'
seoTitle: 'Fix Dependabot alerts for transitive dependencies in pnpm-lock.yaml'
slug: 'solve-dependabot-alerts'
description: 'How to find and update a vulnerable transitive dependency that appears only in pnpm-lock.yaml, using pnpm why, pnpm update, and pnpm overrides.'
pubDate: '2026-12-30'
updatedDate: '2026-12-30'
tags: ['pnpm', 'dependabot', 'security', 'dependencies']
coverImage: './cover.png'
---

# Fix Dependabot alerts for transitive dependencies in pnpm-lock.yaml

Dependabot can report a package that no `package.json` lists. pnpm records the resolved version in `pnpm-lock.yaml`, so the alert points at a transitive dependency. Find which package pulls it in, then update that branch of the graph.

## Find the parent package

Run `pnpm why` across the workspace. Replace `<packageName>` with the package in the alert.

```shell
pnpm why <packageName> -r
```

The output is a reverse dependency tree. The reported package sits at the root, and the branches lead back to your workspace packages. Each branch names the parent that declares it.

Add `--ranges` to see the version range each parent declares.

```shell
pnpm why <packageName> -r --ranges
```

That range tells you whether a patched version fits. Pick one of the three options below.

## Option 1. Update the parent package

When a newer version of the parent drops the vulnerable dependency or moves it to a patched version, update the parent.

```shell
pnpm update <parentPackageName> -r
```

This command updates the parent inside the range its `package.json` declares. If the fix needs a newer major version of the parent, change that range in `package.json` first. Add `--no-save` to update `pnpm-lock.yaml` without rewriting declared ranges.

## Option 2. Re-resolve the transitive dependency

When the parent's range already allows a patched version, re-resolve the package across the dependency graph.

```shell
pnpm update <packageName> -r --depth Infinity
```

`pnpm update` normally covers direct dependencies. With `--depth Infinity`, pnpm walks transitive dependencies too, so it can move the locked version of `<packageName>` while the parent stays untouched. Add `--no-save` to leave `package.json` ranges alone.

If the lockfile does not change, no parent range allows a patched version. Move to Option 3.

## Option 3. Add an override

When parents declare ranges that exclude the fix, force a patched version from the workspace root. Add `pnpm.overrides` to the root `package.json`.

```json
{
  "pnpm": {
    "overrides": {
      "<packageName>@<x.y.z": ">=x.y.z"
    }
  }
}
```

The key is a selector. `<packageName>@<x.y.z` matches dependency edges whose declared range includes versions below `<x.y.z`. Parents that already request a patched version keep their own resolution. The value is the range pnpm resolves instead.

Replace `<x.y.z` with the first patched version from the advisory, as in `"qs@<6.14.1": ">=6.14.1"`. Then regenerate the lockfile.

```shell
pnpm install
```

You can put the same `overrides` map in `pnpm-workspace.yaml` instead. Overrides work only at the workspace root, so an entry in a nested package's `package.json` has no effect.

## Check the result

Confirm that pnpm resolves the patched version and that CI's frozen install passes.

```shell
pnpm why <packageName> -r
pnpm audit
pnpm install --frozen-lockfile
```

`pnpm audit` lists any advisories that remain. Commit the updated `pnpm-lock.yaml` and any manifest change you made.
