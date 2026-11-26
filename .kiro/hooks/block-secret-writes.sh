# PreToolUse guard for the block-secret-writes hook. Run as: sh .kiro/hooks/block-secret-writes.sh
# Kiro sends the tool call as JSON on stdin ({"cwd": ..., "tool_name": ..., "tool_input": {...}}).
# Exit 2 blocks the tool call and sends stderr to the agent; exit 0 lets it run.
# POSIX sh, no jq: the payload is scanned for path-like string fields with grep and sed.
# shortcut: paths containing a double quote are not parsed; switch to a JSON parser if that ever matters.

payload=$(tr '\n' ' ')

cwd=$(printf '%s' "$payload" |
  grep -oE '"cwd"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 |
  sed -E 's/^"cwd"[[:space:]]*:[[:space:]]*"//; s/"$//')

# The docs do not name the write tool's path field, so accept the common spellings.
paths=$(printf '%s' "$payload" |
  grep -oE '"(path|file_path|filePath|target_file|targetFile)"[[:space:]]*:[[:space:]]*"[^"]*"' |
  sed -E 's/^"[A-Za-z_]+"[[:space:]]*:[[:space:]]*"//; s/"$//')

[ -z "$paths" ] && exit 0

blocked=""
env_hit=""
meta_hit=""
while IFS= read -r p; do
  [ -z "$p" ] && continue
  rel=$p
  if [ -n "$cwd" ]; then
    case "$rel" in "$cwd"/*) rel=${rel#"$cwd"/} ;; esac
  fi
  rel=${rel#./}
  base=${rel##*/}

  case "$rel" in
    .env.example) continue ;; # the documented template stays editable
  esac
  case "$base" in
    .env | .env.*) blocked="$blocked $rel"; env_hit=1; continue ;; # .env, .env.local, supabase/.env, ...
  esac
  case "$rel" in
    drizzle/meta/*) blocked="$blocked $rel"; meta_hit=1 ;; # snapshots written by drizzle-kit
  esac
done <<EOF
$paths
EOF

[ -z "$blocked" ] && exit 0

{
  echo "Blocked by hook block-secret-writes:$blocked"
  [ -n "$env_hit" ] && echo "- Rule: no agent writes to .env files (only the root .env.example is editable); they hold secrets. Ask the owner to set the value. Env vars are read through src/shared/config/env.js, see AGENTS.md."
  [ -n "$meta_hit" ] && echo "- Rule: drizzle/meta/ snapshots are generated, never hand-edited. Edit src/server/db/schema.ts and run make db-generate, see AGENTS.md."
} >&2
exit 2
