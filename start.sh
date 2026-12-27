#!/bin/sh
# Starts RP Card Vault on a Mac or on Linux. In a terminal, from this folder:
#
#     ./start.sh
#
# On a Mac, double-clicking "Start RP Card Vault.command" runs this for you.
# It does what "Start RP Card Vault.bat" does on Windows: it stops any vault
# server already running on this copy's port and starts a fresh one, so you
# always get the serve.js that is on disk right now. Leave the window open
# while you use the vault; Ctrl+C stops the server.
#
# Anything after the name is passed on to serve.js: ./start.sh --no-open
# starts the server without opening a browser.

cd "$(dirname "$0")" || exit 1
DIR=$(pwd)

# The port the vault runs on. Browser storage is keyed to the address, so
# every port is a separate vault: its own database and folder permissions.
# To run a second copy side by side, give it its own port in a file named
# vault.local next to this one (see HOW TO RUN.txt), e.g.  port=8791
#
# Read the same way as the Windows launchers read it: spaces around a name or
# value are dropped, a name with a space in it is no setting, and a port that
# isn't a number means 8790.
# --- vault.local ---
VAULT_PORT=8790
VAULT_LABEL=
if [ -f "$DIR/vault.local" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line=$(printf '%s' "$line" | tr -d '\r')
    case "$line" in *=*) ;; *) continue ;; esac
    key=$(printf '%s' "${line%%=*}" | tr 'A-Z' 'a-z' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
    val=$(printf '%s' "${line#*=}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
    case "$key" in
      port) [ -n "$val" ] && VAULT_PORT=${val%%[[:space:]]*} ;;
      label) VAULT_LABEL=$val ;;
    esac
  done < "$DIR/vault.local"
fi
case "$VAULT_PORT" in ''|*[!0-9]*) VAULT_PORT=8790 ;; esac
# --- end vault.local ---

# The window's title, where there is a window.
if [ -t 1 ]; then
  if [ -n "$VAULT_LABEL" ]; then printf '\033]0;RP Card Vault (%s, port %s)\007' "$VAULT_LABEL" "$VAULT_PORT"
  else printf '\033]0;RP Card Vault (port %s)\007' "$VAULT_PORT"; fi
fi

if [ ! -f "$DIR/RP_Card_Vault.html" ]; then
  echo
  echo "  RP_Card_Vault.html is not in this folder:"
  echo "    $DIR"
  echo
  echo "  Put start.sh next to RP_Card_Vault.html and run it again."
  echo
  exit 1
fi

# A portable Node kept with the vault comes first (node/bin/node, as Node's
# own download unpacks, or a node program next to this file), so the vault
# can run from a USB drive on a computer that has no Node installed.
NODE=
if [ -x "$DIR/node/bin/node" ]; then NODE=$DIR/node/bin/node
elif [ -f "$DIR/node" ] && [ -x "$DIR/node" ]; then NODE=$DIR/node
elif command -v node >/dev/null 2>&1; then NODE=node
else
  # A window opened by a double-click doesn't always have the PATH a terminal
  # has, so the usual places are looked in too.
  for n in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$HOME/.local/bin/node"; do
    if [ -x "$n" ]; then NODE=$n; break; fi
  done
fi

if [ -n "$NODE" ]; then
  echo "  Starting with Node on port $VAULT_PORT..."
  "$NODE" "$DIR/serve.js" "$VAULT_PORT" --restart "$@"
  echo
  echo "  Server stopped."
  echo
  exit 0
fi

# No Node: say how to get it. There is no fallback to another web server on
# purpose: only serve.js adds the protections SECURITY.md describes (the
# page's security policy, its headers, the address check), and a plain server
# would quietly serve the vault without them.
echo
echo "  Node.js was not found on this computer."
echo
echo "  Get it from https://nodejs.org  (the LTS version), or put a portable"
echo "  Node in a folder named node next to this file (node/bin/node)."
echo "  If you run SillyTavern, you already have it; this window just"
echo "  cannot see it, which usually means Node is not on your PATH."
echo
echo "  RP_Card_Vault.html still opens straight from its file, with fewer"
echo "  features: folders are read-only there, and nothing is kept between visits."
echo
exit 1
