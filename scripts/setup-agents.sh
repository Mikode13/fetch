#!/bin/sh

set -u

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_root=$(CDPATH= cd -- "$script_dir/.." && pwd)
setup_failed=0

install_cli() {
  command_name=$1
  installer_url=$2
  installer_shell=$3

  if command -v "$command_name" >/dev/null 2>&1; then
    printf '[skip] %s is already installed at %s\n' "$command_name" "$(command -v "$command_name")"
    return
  fi

  if ! command -v curl >/dev/null 2>&1; then
    printf '[missing] curl is required to install %s from %s\n' "$command_name" "$installer_url"
    setup_failed=1
    return
  fi

  if ! command -v "$installer_shell" >/dev/null 2>&1; then
    printf '[missing] %s is required to run the %s installer.\n' "$installer_shell" "$command_name"
    setup_failed=1
    return
  fi

  printf '[install] Installing %s from its official installer...\n' "$command_name"
  if ! installer_file=$(mktemp -t "${command_name}-installer.XXXXXX"); then
    printf '[failed] Could not create a temporary file for the %s installer.\n' "$command_name"
    setup_failed=1
    return
  fi
  if curl -fsSL -o "$installer_file" "$installer_url" && "$installer_shell" "$installer_file"; then
    printf '[ok] %s installer completed.\n' "$command_name"
  else
    printf '[failed] %s installer failed. See %s\n' "$command_name" "$installer_url"
    setup_failed=1
  fi
  rm -f "$installer_file"
}

ensure_discovery_link() {
  link_path=$1
  target=$2
  label=$3

  if [ -e "$link_path" ] || [ -L "$link_path" ]; then
    printf '[skip] %s discovery path already exists: %s\n' "$label" "$link_path"
    return
  fi

  if ln -s "$target" "$link_path"; then
    printf '[ok] Created %s discovery link: %s -> %s\n' "$label" "$link_path" "$target"
  else
    printf '[failed] Could not create %s discovery link at %s\n' "$label" "$link_path"
    setup_failed=1
  fi
}

printf 'Agent harness setup\n'
printf 'Project: %s\n\n' "$project_root"

install_cli codex 'https://chatgpt.com/codex/install.sh' sh
install_cli claude 'https://claude.ai/install.sh' bash

# Native installers commonly use this user-local binary directory. Updating the
# current process lets the doctor see a CLI that was installed moments ago.
if [ -d "$HOME/.local/bin" ]; then
  PATH="$HOME/.local/bin:$PATH"
  export PATH
fi
hash -r 2>/dev/null || true

printf '\nProject discovery\n'
ensure_discovery_link "$project_root/.codex" '.agents/codex' 'Codex'

if [ ! -e "$project_root/.claude" ]; then
  if mkdir "$project_root/.claude"; then
    printf '[ok] Created Claude project directory: %s\n' "$project_root/.claude"
  else
    printf '[failed] Could not create Claude project directory: %s\n' "$project_root/.claude"
    setup_failed=1
  fi
elif [ ! -d "$project_root/.claude" ]; then
  printf '[failed] %s exists but is not a directory. It was not overwritten.\n' "$project_root/.claude"
  setup_failed=1
fi

if [ -d "$project_root/.claude" ]; then
  ensure_discovery_link \
    "$project_root/.claude/agents" \
    '../.agents/claude/agents' \
    'Claude'
fi

printf '\nPost-setup hook: running the harness doctor\n'
if ! "$script_dir/doctor-agents.sh"; then
  setup_failed=1
fi

if [ "$setup_failed" -ne 0 ]; then
  printf '\nSetup finished with unresolved items. Follow the doctor guidance above and rerun this command.\n'
  exit 1
fi

printf '\nSetup complete. Run codex or claude from %s.\n' "$project_root"
