#!/bin/sh
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
SOURCES=$HERE/../../ios
TESTS=$HERE/RNPaymentsNetworkOutcomeTests.m
SDK=$(xcrun --sdk macosx --show-sdk-path)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT INT TERM

FLAGS="-fobjc-arc -fmodules -Wall -Wextra -Werror -Wunguarded-availability-new -Wno-unused-parameter"

build_macos() {
    xcrun clang $FLAGS -isysroot "$SDK" -mmacosx-version-min=15.0 -DRNP_EXPECTS_RECENT_NETWORKS=0 \
        -I "$1" "$1/RNPaymentsNetworkOutcome.m" "$TESTS" -framework Foundation -framework PassKit -o "$2"
}

build_catalyst() {
    xcrun clang $FLAGS -isysroot "$SDK" -target "$(uname -m)-apple-ios15.0-macabi" -DRNP_EXPECTS_RECENT_NETWORKS=1 \
        -iframework "$SDK/System/iOSSupport/System/Library/Frameworks" \
        -I "$1" "$1/RNPaymentsNetworkOutcome.m" "$TESTS" -framework Foundation -framework PassKit -o "$2"
}

run_suite() {
    label=$1
    sources=$2
    echo "== $label: macOS SDK (Himyan and Jaywan excluded) =="
    build_macos "$sources" "$WORK/macos" || return 2
    "$WORK/macos" || return $?
    echo "== $label: Mac Catalyst (iOS 18.4 SDK branch compiled in) =="
    build_catalyst "$sources" "$WORK/catalyst" || return 2
    "$WORK/catalyst" || return $?
}

expect_failure() {
    name=$1
    pattern=$2
    replacement=$3
    mutant="$WORK/mutant-$name"
    mkdir -p "$mutant"
    cp "$SOURCES"/RNPaymentsNetworkOutcome.[hm] "$mutant/"
    if ! grep -q "$pattern" "$mutant/RNPaymentsNetworkOutcome.m"; then
        echo "mutation '$name' no longer matches RNPaymentsNetworkOutcome.m" >&2
        exit 2
    fi
    sed "s#$pattern#$replacement#" "$mutant/RNPaymentsNetworkOutcome.m" > "$mutant/RNPaymentsNetworkOutcome.m.tmp"
    mv "$mutant/RNPaymentsNetworkOutcome.m.tmp" "$mutant/RNPaymentsNetworkOutcome.m"
    status=0
    run_suite "mutant $name" "$mutant" >"$WORK/mutant-$name.log" 2>&1 || status=$?
    fails=$(grep -c '^FAIL' "$WORK/mutant-$name.log" || true)
    if [ "$status" -ne 1 ] || [ "$fails" -eq 0 ]; then
        cat "$WORK/mutant-$name.log" >&2
        echo "mutation '$name' was not killed by a failing check (status $status, $fails failing check(s))" >&2
        exit 1
    fi
    echo "mutation '$name' killed: $fails failing check(s)"
}

case "${1:-}" in
    --mutations)
        if ! run_suite baseline "$SOURCES" >"$WORK/baseline.log" 2>&1; then
            cat "$WORK/baseline.log" >&2
            echo "the unmutated suite fails, so mutants cannot be judged" >&2
            exit 1
        fi
        expect_failure skip-becomes-reject 'if (!\[himyan isEqual:name\] && !\[jaywan isEqual:name\])' 'if ((![himyan isEqual:name] \&\& ![jaywan isEqual:name]) || YES)'
        expect_failure exhausted-check-removed 'return !networks || (((NSArray \*)names).count && !networks.count);' 'return !networks;'
        ;;
    "")
        run_suite production "$SOURCES"
        ;;
    *)
        echo "usage: run.sh [--mutations]" >&2
        exit 64
        ;;
esac
