#!/usr/bin/env bash
# Build the site and upload dist/ to UMD static hosting over SFTP.
#
#   scripts/upload-umd.sh            # pull main, build, upload
#   scripts/upload-umd.sh --dry-run  # build and show the upload plan, don't connect
#   scripts/upload-umd.sh --no-pull  # upload the current checkout as-is
#
# Asks for your UMD directory ID and password (or reads UMD_SFTP_USER and
# UMD_SFTP_PASS). Other prompts, such as Duo, are shown to you to answer.
# Needs bash, git, node >= 20 and OpenSSH >= 8.4 (WSL Ubuntu 22.04+ has all
# of them; install node with nvm or apt).
set -euo pipefail

HOST="${UMD_SFTP_HOST:-sftp.it-prod-webhosting.aws.umd.edu}"
PORT="${UMD_SFTP_PORT:-22}"
REMOTE_DIR="${UMD_SFTP_DIR:-electricboat}"
SITE_URL="${UMD_SITE_URL:-https://electricboat.it-prod-webhosting.aws.umd.edu/}"

DRY_RUN=0
PULL=1
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --no-pull) PULL=0 ;;
    -h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

if [ -t 1 ]; then B=$'\e[1m'; G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'; else B='' G='' Y='' R='' N=''; fi
step() { printf '\n%s==> %s%s\n' "$B" "$*" "$N"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '%s    ! %s%s\n' "$Y" "$*" "$N"; }
die()  { printf '%s    x %s%s\n' "$R" "$*" "$N" >&2; exit 1; }

cd "$(dirname "$0")/.."

step "Checking tools"
for tool in git node ssh sftp; do
  command -v "$tool" >/dev/null || die "$tool not found. On WSL Ubuntu: sudo apt install git openssh-client, and Node.js 20+ (https://github.com/nvm-sh/nvm)."
done
node_major=$(node -p 'process.versions.node.split(".")[0]')
[ "$node_major" -ge 20 ] || die "Node.js $(node -v) is too old; need 20 or later."
ssh_ver=$(ssh -V 2>&1 | sed -n 's/^OpenSSH_\([0-9]*\)\.\([0-9]*\).*/\1 \2/p')
read -r ssh_major ssh_minor <<<"${ssh_ver:-0 0}"
if [ "$ssh_major" -lt 8 ] || { [ "$ssh_major" -eq 8 ] && [ "$ssh_minor" -lt 4 ]; }; then
  die "OpenSSH 8.4+ needed for password entry ($(ssh -V 2>&1)). Upgrade WSL Ubuntu to 22.04 or later."
fi
info "node $(node -v), $(ssh -V 2>&1 | cut -d, -f1)"

step "Updating the checkout"
branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$PULL" -eq 1 ]; then
  [ "$branch" = main ] || die "On branch '$branch'. Run 'git switch main' first, or pass --no-pull to upload this branch."
  [ -z "$(git status --porcelain)" ] || die "Uncommitted changes. Commit or stash them, or pass --no-pull."
  git pull --ff-only --quiet origin main || die "Couldn't fast-forward main from GitHub."
else
  warn "Skipping git pull (--no-pull). Uploading branch '$branch' as it is on disk."
  [ -z "$(git status --porcelain)" ] || warn "Uncommitted changes will be uploaded too."
fi
info "$branch @ $(git log -1 --format='%h %s')"

step "Building"
npm run --silent build
[ -f dist/index.html ] || die "Build produced no dist/index.html."
info "dist/: $(find dist -type f | wc -l) files, $(du -sh dist | cut -f1)"

# One sftp command per top-level entry. A leading '-' lets mkdir fail when the
# folder already exists; any other failure stops the upload.
batch=$(mktemp)
askpass=$(mktemp)
ctl="${TMPDIR:-/tmp}/umd-sftp-$$.sock"
cleanup() {
  ssh -o ControlPath="$ctl" -O exit "$HOST" >/dev/null 2>&1 || true
  rm -f "$batch" "$askpass" "$askpass.used" "$ctl"
}
trap cleanup EXIT
{
  echo "lcd \"$PWD/dist\""
  echo "cd $REMOTE_DIR"
  for entry in dist/*; do
    name=${entry#dist/}
    if [ -d "$entry" ]; then echo "-mkdir $name"; echo "put -r $name"; else echo "put $name"; fi
  done
  echo "ls -l"
} >"$batch"

step "Upload plan ($HOST:$REMOTE_DIR)"
sed 's/^/    sftp> /' "$batch"
if [ "$DRY_RUN" -eq 1 ]; then
  info "Dry run: not connecting."
  exit 0
fi

step "Signing in"
if ! timeout 8 bash -c "exec 3<>/dev/tcp/$HOST/$PORT" 2>/dev/null; then
  die "Can't reach $HOST on port $PORT. Off campus? Connect to the UMD VPN. If the VPN is on in Windows and WSL still can't connect, set networkingMode=mirrored in %UserProfile%\\.wslconfig and run 'wsl --shutdown'."
fi
user="${UMD_SFTP_USER:-}"
[ -n "$user" ] || read -rp "    UMD directory ID: " user
[ -n "$user" ] || die "No directory ID given."
if [ -z "${UMD_SFTP_PASS:-}" ]; then
  read -rsp "    Password for $user: " UMD_SFTP_PASS; echo
fi
[ -n "$UMD_SFTP_PASS" ] || die "No password given."
export UMD_SFTP_PASS

# ssh hands every login prompt to this helper. The first password prompt gets
# the password you typed. Every later prompt (Duo, a second factor, a retry)
# is shown to you exactly as the server worded it, for you to answer.
cat >"$askpass" <<'EOF'
#!/usr/bin/env bash
prompt="$1"
say() { { printf '%s' "$1" >/dev/tty; } 2>/dev/null; }
if [[ "$prompt" =~ [Pp]assword ]] && [ ! -e "$0.used" ]; then
  : >"$0.used"
  say "    Server asked \"${prompt%% }\" -> sent your password."$'\n'
  printf '%s\n' "$UMD_SFTP_PASS"
  exit 0
fi
if [[ "$prompt" =~ [Pp]assword ]]; then
  say $'    Server asked for a password again. Either the password was wrong, or\n    UMD wants a second factor here (a Duo code, or "push").\n'
fi
say "    Server asks: $prompt"
if [[ "$prompt" =~ [Pp]ass(word|code) ]]; then
  read -rs reply </dev/tty; say $'\n'
else
  read -r reply </dev/tty
fi
printf '%s\n' "$reply"
EOF
chmod 700 "$askpass"

# Log in once and keep the connection open, so sftp's batch mode (which stops
# on the first error) can reuse it without asking for a password again.
info "Connecting as $user (approve any Duo prompt that appears)..."
if ! SSH_ASKPASS="$askpass" SSH_ASKPASS_REQUIRE=force \
  ssh -fN -M -p "$PORT" -o ControlPath="$ctl" -o StrictHostKeyChecking=accept-new \
      -o ConnectTimeout=15 -o ServerAliveInterval=15 \
      "$user@$HOST" </dev/null; then
  die "Sign-in failed. Check your directory ID and password, and that you're in the webhosting-static-electricboat group. To see the login prompts yourself, run: sftp $user@$HOST"
fi
unset UMD_SFTP_PASS
printf '%s    Signed in.%s\n' "$G" "$N"

step "Uploading"
start=$SECONDS
if ! sftp -b "$batch" -o ControlPath="$ctl" "$user@$HOST" 2>&1 | sed 's/^/    /'; then
  die "Upload stopped on an error (see above). Files uploaded before it are already live."
fi
printf '%s    Uploaded in %ss.%s\n' "$G" "$((SECONDS - start))" "$N"

step "Checking $SITE_URL"
if command -v curl >/dev/null; then
  for path in "" team/; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITE_URL$path") || true
    [ "$code" != 000 ] || code="no response"
    if [ "$code" = 200 ]; then info "$code  $SITE_URL$path"; else warn "$code  $SITE_URL$path"; fi
  done
else
  info "curl not installed; open $SITE_URL to check."
fi
info "Old files on the server are not deleted; remove them by hand with sftp if needed."
