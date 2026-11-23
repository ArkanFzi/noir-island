#!/usr/bin/env bash
# island-shell-watcher.sh
# Lightweight bash/zsh preexec/precmd integration for Noir Island.
# Whenever a command runs > 15 seconds, automatically pushes a Live Activity.
#
# Usage: source this script in ~/.bashrc or ~/.zshrc:
#   source /path/to/noir-island/bin/island-shell-watcher.sh

_ISLAND_CMD_START=0
_ISLAND_CURRENT_CMD=""
_ISLAND_ACTIVE_ID=""

_island_preexec() {
  _ISLAND_CMD_START=$(date +%s)
  _ISLAND_CURRENT_CMD="${1:-job}"
  _ISLAND_ACTIVE_ID="shell-$$-$_ISLAND_CMD_START"
}

_island_precmd() {
  local exit_code=$?
  if [ "$_ISLAND_CMD_START" -ne 0 ]; then
    local now
    now=$(date +%s)
    local duration=$((now - _ISLAND_CMD_START))
    if [ "$duration" -ge 15 ]; then
      local status="healthy"
      local subtitle="Completed in ${duration}s (exit ${exit_code})"
      if [ "$exit_code" -ne 0 ]; then
        status="error"
      fi
      if command -v island-ctl >/dev/null 2>&1; then
        island-ctl notify --source shell --priority normal \
          --title "${_ISLAND_CURRENT_CMD:0:30}" \
          --subtitle "$subtitle" \
          --status "$status" \
          --ttl 8 >/dev/null 2>&1 || true
      fi
    fi
  fi
  _ISLAND_CMD_START=0
  _ISLAND_CURRENT_CMD=""
}

# Hook for ZSH
if [ -n "${ZSH_VERSION:-}" ]; then
  autoload -Uz add-zsh-hook
  add-zsh-hook preexec _island_preexec
  add-zsh-hook precmd _island_precmd
# Hook for Bash
elif [ -n "${BASH_VERSION:-}" ]; then
  trap '_island_precmd' DEBUG
fi
