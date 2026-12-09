#!/bin/sh
# Runs a command with the Developer ID key in a temporary keychain.
#
# Given CSC_LINK (the .p12 as base64) and CSC_KEY_PASSWORD, this makes a
# keychain of its own, imports the key, runs the command with CSC_KEYCHAIN
# pointing at it, and deletes it afterwards. electron-builder 24 can do this
# itself, but it unlocks the key partition list with the .p12 password
# instead of the keychain's, which macOS 26 rejects ("The user name or
# passphrase you entered is not correct").
#
# Without CSC_LINK it just runs the command, and electron-builder looks in the
# login keychain.
set -eu

if [ -z "${CSC_LINK:-}" ]; then
  exec "$@"
fi
: "${CSC_KEY_PASSWORD:?password of the .p12 in CSC_LINK}"

dir=$(mktemp -d)
keychain="$dir/lightz-signing.keychain-db"
keychain_password=$(openssl rand -base64 32)
# The user's keychain search list, restored afterwards. Paths with spaces are
# not supported.
search_list=$(security list-keychains -d user | sed -e 's/^[[:space:]]*"//' -e 's/"$//')

cleanup() {
  # shellcheck disable=SC2086
  security list-keychains -d user -s $search_list || true
  security delete-keychain "$keychain" 2>/dev/null || true
  rm -rf "$dir"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

printf '%s' "$CSC_LINK" | sed 's/^data:.*;base64,//' | base64 -D > "$dir/cert.p12"
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security import "$dir/cert.p12" -k "$keychain" -P "$CSC_KEY_PASSWORD" \
  -T /usr/bin/codesign -T /usr/bin/productbuild
rm -f "$dir/cert.p12"
security set-key-partition-list -S apple-tool:,apple:,codesign: -s \
  -k "$keychain_password" "$keychain" > /dev/null
# shellcheck disable=SC2086
security list-keychains -d user -s "$keychain" $search_list

unset CSC_LINK CSC_KEY_PASSWORD
CSC_KEYCHAIN="$keychain" "$@"
