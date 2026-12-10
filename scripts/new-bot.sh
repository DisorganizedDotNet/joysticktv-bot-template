#!/bin/sh
# Turns a fresh copy of the template into a named bot. Run it once, right after creating the repository.
#   scripts/new-bot.sh <slug> <Name> <command> <emoji>
#   scripts/new-bot.sh banana-bot "Banana Bot" banana 🍌
#
#   slug      the bot's id: its package (joysticktv-bot-<slug>) and the image name. Lower case letters, digits and
#             dashes.
#   Name      what streamers see
#   command   the chat word: viewers type !<command> <verb>
#   emoji     the bot's emoji in chat
#
# It renames the example bot; the example's own code (the hellos, the overlay) stays for you to replace.
set -eu
cd "$(dirname "$0")/.."

[ $# -eq 4 ] || { sed -n '2,12p' "$0" >&2; exit 2; }
slug=$1 name=$2 command=$3 emoji=$4

echo "$slug" | grep -Eq '^[a-z][a-z0-9-]{1,30}$' || { echo "slug: lower case letters, digits and dashes, 2 to 31 long, starting with a letter" >&2; exit 2; }
echo "$command" | grep -Eq '^[a-z]{2,20}$' || { echo "command: 2 to 20 lower case letters" >&2; exit 2; }
case "$name$emoji" in *'"'* | *'\'* | *'/'* | *'&'*) echo 'Name and emoji may not contain " \ / or &' >&2; exit 2 ;; esac
[ "$(printf '%s%s' "$name" "$emoji" | wc -l)" -eq 0 ] || { echo "Name and emoji must be one line" >&2; exit 2; }
[ -n "$name" ] && [ -n "$emoji" ] || { echo "Name and emoji can't be empty" >&2; exit 2; }
grep -q '"name": "joysticktv-bot-example"' package.json || { echo "this copy has already been named" >&2; exit 1; }

# One replacement per line, only where the example names itself.
replace() { sed -i.bak "$1" "$2" && rm "$2.bak"; }
replace "s/\"name\": \"joysticktv-bot-example\"/\"name\": \"joysticktv-bot-$slug\"/; s/\"description\": \"Example: /\"description\": \"$name: /" package.json
replace "s/  name: \"Example\",/  name: \"$name\",/; s/  slug: \"example\",/  slug: \"$slug\",/; s/  emoji: \"👋\",/  emoji: \"$emoji\",/;" src/info.ts
replace "s/^export const WORD = \"example\";/export const WORD = \"$command\";/" src/commands.ts
for f in README.md src/bot.ts src/commands.ts src/docs.ts src/info.ts src/settings.ts web/src/pages/installed.astro test/bot.test.ts test/telemetry.test.ts; do
  replace "s/!example/!$command/g" "$f"
done
replace "1s/.*/# $name/" README.md
# The lock file names the package too.
replace "s/\"name\": \"joysticktv-bot-example\"/\"name\": \"joysticktv-bot-$slug\"/" bun.lock

echo "Named: $name (joysticktv-bot-$slug, !$command). Next:"
echo "  - write the bot in src/ (or bring an existing one's code over), its tables in src/schema.ts, then bun run db:generate"
echo "  - scripts/checks.sh tests typecheck migrations site"
echo "  - your name and contact address in src/info.ts (operatorName, contactEmail), and a Joystick app (see the README)"
