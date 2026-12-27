# Source in the two database steps only. Never accept an unverified TLS session.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}"
[[ "$PGSSLMODE" == verify-full && "$PGHOST" == *.pooler.supabase.com ]]
export PGSSLROOTCERT=system
if [[ -n "${OPS_PG_CA:-}" ]]; then
  export PGSSLROOTCERT="$RUNNER_TEMP/supabase-root.pem"
  printf '%s\n' "$OPS_PG_CA" > "$PGSSLROOTCERT"
fi
