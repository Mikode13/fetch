[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ScriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDirectory '..')).Path
$Failures = 0
$Warnings = 0

function Write-Ok([string] $Message) {
    Write-Host "[ok] $Message"
}

function Write-Missing([string] $Message) {
    Write-Host "[missing] $Message"
    $script:Failures++
}

function Write-WarningMessage([string] $Message) {
    Write-Host "[warning] $Message"
    $script:Warnings++
}

function Test-HarnessCommand {
    param(
        [Parameter(Mandatory)] [string] $Name,
        [Parameter(Mandatory)] [string] $InstallHint
    )

    $Command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($null -eq $Command) {
        Write-Missing "$Name is not available in PATH. $InstallHint"
        return
    }

    $Version = (& $Name --version 2>$null | Select-Object -First 1)
    if ($Version) {
        Write-Ok "$Name is available at $($Command.Source) ($Version)"
    }
    else {
        Write-Ok "$Name is available at $($Command.Source)"
    }
}

function Test-HarnessFile {
    param(
        [Parameter(Mandatory)] [string] $RelativePath,
        [Parameter(Mandatory)] [string] $Description
    )

    $Path = Join-Path $ProjectRoot $RelativePath
    if (Test-Path -LiteralPath $Path -PathType Leaf) {
        Write-Ok "${Description}: $RelativePath"
    }
    else {
        Write-Missing "$Description is unavailable at $RelativePath"
    }
}

Write-Host 'Agent harness doctor'
Write-Host "Project: $ProjectRoot"
Write-Host ''

Test-HarnessCommand -Name 'codex' -InstallHint 'Install it from https://developers.openai.com/codex/cli/, then run codex to sign in.'
Test-HarnessCommand -Name 'claude' -InstallHint 'Install it from https://code.claude.com/docs/en/setup, then run claude to sign in.'

Write-Host ''
Write-Host 'Harness files'
Test-HarnessFile -RelativePath 'AGENTS.md' -Description 'Shared agent instructions'
Test-HarnessFile -RelativePath '.agents/codex/config.toml' -Description 'Canonical Codex configuration'
Test-HarnessFile -RelativePath '.agents/codex/agents/explorer.toml' -Description 'Codex explorer definition'
Test-HarnessFile -RelativePath '.agents/codex/agents/implementer.toml' -Description 'Codex implementer definition'
Test-HarnessFile -RelativePath '.agents/claude/agents/verifier.md' -Description 'Claude verifier definition'

Write-Host ''
Write-Host 'Tool discovery'
Test-HarnessFile -RelativePath '.codex/config.toml' -Description 'Codex project discovery'
Test-HarnessFile -RelativePath '.claude/agents/verifier.md' -Description 'Claude project discovery'

$CodexItem = Get-Item -LiteralPath (Join-Path $ProjectRoot '.codex') -Force -ErrorAction SilentlyContinue
if ($null -ne $CodexItem -and -not ($CodexItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    Write-WarningMessage '.codex is not a symbolic link or junction. It may still work, but it can drift from .agents/codex.'
}

$ClaudeAgentsItem = Get-Item -LiteralPath (Join-Path $ProjectRoot '.claude/agents') -Force -ErrorAction SilentlyContinue
if ($null -ne $ClaudeAgentsItem -and -not ($ClaudeAgentsItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    Write-WarningMessage '.claude/agents is not a symbolic link or junction. It may still work, but it can drift from .agents/claude/agents.'
}

Write-Host ''
Write-Host 'Authentication'
if (Get-Command codex -ErrorAction SilentlyContinue) {
    Write-Host '[info] Launch codex from this repository and complete sign-in if prompted.'
}
if (Get-Command claude -ErrorAction SilentlyContinue) {
    Write-Host '[info] Launch claude from this repository and complete sign-in if prompted.'
}

Write-Host ''
Write-Host "Summary: $Failures failure(s), $Warnings warning(s)."
if ($Failures -ne 0) {
    exit 1
}
