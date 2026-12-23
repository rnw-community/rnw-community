#!/usr/bin/env bash
set -euo pipefail

mapfile -t package_dirs < <(bun -e '
    const { readFileSync } = require("node:fs");
    const { dirname } = require("node:path");
    for (const file of new Bun.Glob("packages/*/package.json").scanSync(".")) {
        if (!JSON.parse(readFileSync(file, "utf8")).private) console.log(dirname(file));
    }
' | sort)
if [ "${#package_dirs[@]}" -eq 0 ]; then
    echo "no publishable packages found" >&2
    exit 1
fi

turbo run build "${package_dirs[@]/#/--filter=./}"

for dir in "${package_dirs[@]}"; do
    echo ""
    echo "── ${dir} ──"

    attw_args=(--pack "${dir}" --profile node16)
    if [ "${dir}" = "packages/eslint-plugin" ]; then
        attw_args+=(--ignore-rules named-exports)
    fi

    # npm pack is what `lerna publish` sends; publint also misreads long paths in a `bun pack` tarball
    publint run "${dir}" --pack npm
    attw "${attw_args[@]}"
done
