#!/usr/bin/env bash
# Build the site, upload dist/ to UMD static hosting over SFTP, then remove
# files on the server that are no longer part of the site.
#
#   scripts/upload-umd.sh             # pull main, build, upload, clean up
#   scripts/upload-umd.sh --dry-run   # build and show the upload plan, don't connect
#   scripts/upload-umd.sh --no-pull   # upload the current checkout as-is
#   scripts/upload-umd.sh --keep-old  # upload, but don't delete anything
#   scripts/upload-umd.sh --yes       # delete stale files without asking
#
# Asks for your UMD directory ID and password, unless UMD_SFTP_USER and
# UMD_SFTP_PASS are set or saved in ~/.config/umd-sftp. Once sign-in succeeds,
# any directory ID or password you typed is saved in plaintext (chmod 600) to
# ~/.config/umd-sftp so future runs won't ask again. Other prompts, such as Duo,
# are shown as-is.
# Needs bash, git, node >= 20 and OpenSSH >= 8.4 (WSL Ubuntu 22.04+).
set -euo pipefail

# A directory ID or password set for this run wins over the saved one. A mistake
# in the file stops an upload, which could otherwise go to the wrong folder. It
# doesn't stop --help, which skips the file, or --dry-run, which takes only the
# server and folder from it.
env_user=${UMD_SFTP_USER-} env_pass=${UMD_SFTP_PASS-}
if [ -f ~/.config/umd-sftp ]; then
  case " $* " in
    *" --help "*|*" -h "*) ;;
    *" --dry-run "*)
      saved=$(bash -euo pipefail -c '. ~/.config/umd-sftp >&2
        printf "UMD_SFTP_HOST=%q UMD_SFTP_DIR=%q" "${UMD_SFTP_HOST-}" "${UMD_SFTP_DIR-}"') && eval "$saved" ||
        echo "Could not read ~/.config/umd-sftp; ignoring it." >&2 ;;
    *) . ~/.config/umd-sftp ;;
  esac
fi
[ -z "$env_user" ] || UMD_SFTP_USER=$env_user
[ -z "$env_pass" ] || UMD_SFTP_PASS=$env_pass

HOST="${UMD_SFTP_HOST:-sftp.it-prod-webhosting.aws.umd.edu}"
PORT="${UMD_SFTP_PORT:-22}"
REMOTE_DIR="${UMD_SFTP_DIR:-electricboat}"
SITE_URL="${UMD_SITE_URL:-https://electricboat.it-prod-webhosting.aws.umd.edu/}"

DRY_RUN=0 PULL=1 PRUNE=1 ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --no-pull) PULL=0 ;;
    --keep-old) PRUNE=0 ;;
    --yes) ASSUME_YES=1 ;;
    -h|--help) awk 'NR>1{if(/^#/){sub(/^# ?/,""); print} else exit}' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

if [ -t 1 ]; then B=$'\e[1m'; G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'; else B='' G='' Y='' R='' N=''; fi
step() { printf '\n%s==> %s%s\n' "$B" "$*" "$N"; }
info() { printf '    %s\n' "$*"; }
ok()   { printf '%s    %s%s\n' "$G" "$*" "$N"; }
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

work=$(mktemp -d)
ctl="${TMPDIR:-/tmp}/umd-sftp-$$.sock"
askpass="$work/askpass"
save_tmp=""
cleanup() {
  ssh -o ControlPath="$ctl" -O exit "$HOST" >/dev/null 2>&1 || true
  rm -rf "$work" "$ctl"
  [ -z "${save_tmp:-}" ] || rm -f "$save_tmp"
}
trap cleanup EXIT

# Quote a path for an sftp batch line.
q() { local s=${1//\\/\\\\}; printf '"%s"' "${s//\"/\\\"}"; }
# Run sftp commands (from stdin) over the signed-in connection.
sftp_run() { cat >"$work/batch"; sftp -b "$work/batch" -o ControlPath="$ctl" "$user@$HOST"; }

# One sftp command per top-level entry ('put -r' creates missing folders and
# reuses existing ones). Any failure stops the upload.
{
  echo "lcd $(q "$PWD/dist")"
  echo "cd $(q "$REMOTE_DIR")"
  for entry in dist/*; do
    name=${entry#dist/}
    if [ -d "$entry" ]; then echo "put -r $(q "$name")"; else echo "put $(q "$name")"; fi
  done
} >"$work/upload"

step "Upload plan ($HOST:$REMOTE_DIR)"
sed 's/^/    sftp> /' "$work/upload"
[ "$PRUNE" -eq 1 ] && info "Then: delete server files that aren't in dist/ (asks first; --keep-old skips)."
if [ "$DRY_RUN" -eq 1 ]; then
  info "Dry run: not connecting."
  exit 0
fi

step "Signing in"
if ! timeout 8 bash -c "exec 3<>/dev/tcp/$HOST/$PORT" 2>/dev/null; then
  die "Can't reach $HOST on port $PORT. Off campus? Connect to the UMD VPN. If the VPN is on in Windows and WSL still can't connect, set networkingMode=mirrored in %UserProfile%\\.wslconfig and run 'wsl --shutdown'."
fi
save_creds=0
user="${UMD_SFTP_USER:-}"
if [ -z "$user" ]; then
  read -rp "    UMD directory ID: " user || die "No directory ID given."
  save_creds=1
fi
[ -n "$user" ] || die "No directory ID given."
export UMD_SFTP_LOGIN="$user"

save_login() {
  local file=~/.config/umd-sftp
  [ ! -d "$file" ] || return 1
  mkdir -p "${file%/*}" || return 1
  save_tmp=$(umask 077 && mktemp "${file}.XXXXXX") || { save_tmp=""; return 1; }
  if { [ ! -f "$file" ] || awk '!/^[[:space:]]*(export[[:space:]]+)?UMD_SFTP_(USER|PASS)=/' "$file" >"$save_tmp"; } \
     && printf 'UMD_SFTP_USER=%q\nUMD_SFTP_PASS=%q\n' "$1" "$2" >>"$save_tmp" \
     && chmod 600 "$save_tmp" \
     && mv -f "$save_tmp" "$file"; then
    save_tmp=""
    return 0
  fi
  rm -f "$save_tmp"
  save_tmp=""
  return 1
}

# ssh hands every login prompt to this helper. The first password prompt gets
# the password you typed. If the server asks again, the password was wrong:
# say so and let you retype it. Other prompts (Duo etc.) are shown as-is.
cat >"$askpass" <<'EOF'
#!/usr/bin/env bash
prompt="$1"
prompt_tail="${prompt#*"$UMD_SFTP_LOGIN"@}"
say() { { printf '%s' "$1" >/dev/tty; } 2>/dev/null; }
if [[ "$prompt" =~ [Pp]assword ]] && [[ ! "$prompt_tail" =~ (^|[^[:alpha:]])([Oo]ne-?[Tt]ime|[Oo][Tt][Pp]|[Dd]uo|[Vv]erification|[Tt]oken)([^[:alpha:]]|$) ]]; then
  if [ ! -e "$0.used" ]; then
    : >"$0.used"
    printf '%s\n' "$UMD_SFTP_PASS"
    exit 0
  fi
  say $'\e[31m    x Wrong password (the server asked for it again).\e[0m\n'
  say "    Password for $UMD_SFTP_LOGIN (Ctrl-C to quit): "
  if IFS= read -rs reply </dev/tty; then
    (umask 077; printf '%s\n' "$reply" >"$0.pass")
  else
    reply=""
    rm -f "$0.pass"
  fi
  say $'\n'
else
  say "    Server asks: $prompt"
  if [[ "$prompt" =~ ([Pp]asscode|[Pp]assword|[Oo]ne-?[Tt]ime|[Oo][Tt][Pp]) ]]; then IFS= read -rs reply </dev/tty; say $'\n'; else read -r reply </dev/tty; fi
fi
printf '%s\n' "$reply"
EOF
chmod 700 "$askpass"

# Log in once and keep the connection open, so sftp's batch mode (which stops
# on the first error) can reuse it without asking for a password again.
while :; do
  if [ -z "${UMD_SFTP_PASS:-}" ]; then
    IFS= read -rsp "    Password for $user: " UMD_SFTP_PASS || { echo; die "No password given."; }
    echo
    [ -n "$UMD_SFTP_PASS" ] || die "No password given."
    save_creds=1
  fi
  export UMD_SFTP_PASS
  rm -f "$askpass.used" "$askpass.pass" "$work/ssh.err"
  info "Connecting as $user (approve any Duo prompt that appears)..."
  if SSH_ASKPASS="$askpass" SSH_ASKPASS_REQUIRE=force \
     ssh -fN -M -p "$PORT" -o ControlPath="$ctl" -o StrictHostKeyChecking=accept-new \
         -o ConnectTimeout=15 -o ServerAliveInterval=15 \
         "$user@$HOST" </dev/null \
         2> >(tee "$work/ssh.err" | grep --line-buffered -v 'Permission denied' | sed -u 's/^/    /' >&2); then
    break
  fi
  sleep 0.2  # let tee finish writing the error
  msg=$(grep -v '^[[:space:]]*$' "$work/ssh.err" 2>/dev/null | tail -n 1)
  printf '%s    x Sign-in failed: %s%s\n' "$R" "${msg:-ssh exited with an error}" "$N"
  case "$msg" in
    *"Permission denied"*) info "Wrong directory ID or password, or your account isn't in the webhosting-static-electricboat group." ;;
  esac
  [ -t 0 ] || exit 1
  read -rp "    Try again? [Y/n] " again
  case "$again" in [nN]*) exit 1 ;; esac
  unset UMD_SFTP_PASS
  read -rp "    UMD directory ID [$user]: " new_user
  user=${new_user:-$user}; UMD_SFTP_LOGIN=$user
done
if [ -f "$askpass.pass" ]; then
  if IFS= read -r UMD_SFTP_PASS <"$askpass.pass"; then
    save_creds=1
  else
    warn "Couldn't read the retyped password; keeping going without saving it."
    unset UMD_SFTP_PASS
  fi
  rm -f "$askpass.pass"
fi
ok "Signed in."
if [ "$save_creds" -eq 1 ] && [ -e "$askpass.used" ] && [ -n "$user" ] && [ -n "${UMD_SFTP_PASS:-}" ]; then
  if save_login "$user" "$UMD_SFTP_PASS"; then
    info "Saved sign-in to ~/.config/umd-sftp."
  else
    warn "Couldn't save sign-in to ~/.config/umd-sftp."
  fi
fi
unset UMD_SFTP_PASS

step "Uploading"
start=$SECONDS
if ! sftp_run <"$work/upload" 2>&1 | sed 's/^/    /'; then
  die "Upload stopped on an error (see above). Files uploaded before it are already live. Nothing was deleted."
fi
ok "Uploaded in $((SECONDS - start))s."

if [ "$PRUNE" -eq 1 ]; then
  step "Removing stale files"
  # Walk the server folder one directory level per sftp call, hidden files
  # included. Everything found that isn't in dist/ gets deleted.
  : >"$work/remote_files"; : >"$work/remote_dirs"
  frontier=(.)
  for _ in $(seq 1 30); do
    [ "${#frontier[@]}" -gt 0 ] || break
    {
      echo "cd $(q "$REMOTE_DIR")"
      for d in "${frontier[@]}"; do
        if [ "$d" = . ]; then echo "ls -an"; else echo "ls -an $(q "$d")"; fi
      done
    } | sftp_run >"$work/ls.out" 2>&1 || { sed 's/^/    /' "$work/ls.out"; die "Couldn't list the server folder. Nothing was deleted."; }
    frontier=()
    while IFS=$'\t' read -r kind path; do
      path=${path#./}
      case "/$path" in */.|*/..) continue ;; esac
      if [ "$kind" = d ]; then echo "$path" >>"$work/remote_dirs"; frontier+=("$path")
      else echo "$path" >>"$work/remote_files"; fi
    done < <(sed -nE 's/^([-dl])[^ ]+ +[^ ]+ +[^ ]+ +[^ ]+ +[^ ]+ +[^ ]+ +[^ ]+ +[^ ]+ (.*)$/\1\t\2/p' "$work/ls.out" | sed 's/^[-l]/f/')
  done
  (cd dist && find . -mindepth 1 -type f | sed 's|^\./||' | sort) >"$work/local_files"
  (cd dist && find . -mindepth 1 -type d | sed 's|^\./||' | sort) >"$work/local_dirs"
  sort -o "$work/remote_files" "$work/remote_files"; sort -o "$work/remote_dirs" "$work/remote_dirs"
  comm -23 "$work/remote_files" "$work/local_files" >"$work/stale_files"
  comm -23 "$work/remote_dirs" "$work/local_dirs" | sort -r >"$work/stale_dirs"
  missing=$(comm -13 "$work/remote_files" "$work/local_files" | wc -l)
  n_stale=$(wc -l <"$work/stale_files"); n_dirs=$(wc -l <"$work/stale_dirs"); n_local=$(wc -l <"$work/local_files")
  info "Server: $(wc -l <"$work/remote_files") files. Site: $n_local files."

  if [ "$missing" -gt 0 ]; then
    warn "$missing site files weren't found on the server after the upload, so the listing looks wrong. Not deleting anything."
  elif [ "$n_stale" -eq 0 ] && [ "$n_dirs" -eq 0 ]; then
    ok "Nothing stale."
  else
    info "On the server but not in the site (will be deleted):"
    sed 's/^/      /' "$work/stale_files"
    [ "$n_dirs" -eq 0 ] || sed 's/^\(.*\)$/      \1\/  (folder)/' "$work/stale_dirs"
    answer=n
    if [ "$ASSUME_YES" -eq 1 ]; then answer=y
    elif [ ! -t 0 ]; then warn "Not a terminal and --yes not given; skipping."
    elif [ "$n_stale" -gt "$n_local" ]; then
      # A cleanup bigger than the site itself is either a first big cleanup or
      # the wrong folder, so make it a deliberate choice.
      warn "That's $n_stale files, more than the whole site ($n_local). Make sure $REMOTE_DIR is the right folder."
      read -rp "    Type the folder name ($REMOTE_DIR) to delete them all, or press Enter to keep them: " typed
      [ "$typed" = "$REMOTE_DIR" ] && answer=y
    else
      read -rp "    Delete $n_stale file(s) and $n_dirs folder(s) listed above from the server? [y/N] " answer
    fi
    if [[ "$answer" =~ ^[yY] ]]; then
      {
        echo "cd $(q "$REMOTE_DIR")"
        while IFS= read -r f; do echo "rm $(q "$f")"; done <"$work/stale_files"
        while IFS= read -r d; do echo "-rmdir $(q "$d")"; done <"$work/stale_dirs"
      } | sftp_run 2>&1 | sed '/^sftp> /d; s/^/    /' || die "Deleting stopped on an error (see above)."
      ok "Deleted $n_stale stale files."
    else
      info "Kept them."
    fi
  fi
fi

step "Checking $SITE_URL"
if command -v curl >/dev/null; then
  for path in "" team/ sponsors/ contact/; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITE_URL$path") || true
    [ "$code" != 000 ] || code="no response"
    if [ "$code" = 200 ]; then info "$code  $SITE_URL$path"; else warn "$code  $SITE_URL$path"; fi
  done
else
  info "curl not installed; open $SITE_URL to check."
fi
