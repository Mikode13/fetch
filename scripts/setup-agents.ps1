[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ScriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDirectory '..')).Path
$SetupFailed = $false

function Install-HarnessCli {
    param(
        [Parameter(Mandatory)] [string] $Name,
        [Parameter(Mandatory)] [string] $InstallerUrl
    )

    $Command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($null -ne $Command) {
        Write-Host "[skip] $Name is already installed at $($Command.Source)"
        return
    }

    Write-Host "[install] Installing $Name from its official installer..."
    try {
        $Installer = Invoke-RestMethod -Uri $InstallerUrl
        Invoke-Expression $Installer
        Write-Host "[ok] $Name installer completed."
    }
    catch {
        Write-Host "[failed] $Name installer failed. See $InstallerUrl"
        Write-Host "         $($_.Exception.Message)"
        $script:SetupFailed = $true
    }
}

function Ensure-DiscoveryJunction {
    param(
        [Parameter(Mandatory)] [string] $Path,
        [Parameter(Mandatory)] [string] $Target,
        [Parameter(Mandatory)] [string] $Label
    )

    $ExistingItem = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($null -ne $ExistingItem) {
        Write-Host "[skip] $Label discovery path already exists: $Path"
        return
    }

    try {
        New-Item -ItemType Junction -Path $Path -Target $Target | Out-Null
        Write-Host "[ok] Created $Label discovery junction: $Path -> $Target"
    }
    catch {
        Write-Host "[failed] Could not create $Label discovery junction at $Path"
        Write-Host "         $($_.Exception.Message)"
        $script:SetupFailed = $true
    }
}

Write-Host 'Agent harness setup'
Write-Host "Project: $ProjectRoot"
Write-Host ''

Install-HarnessCli -Name 'codex' -InstallerUrl 'https://chatgpt.com/codex/install.ps1'
Install-HarnessCli -Name 'claude' -InstallerUrl 'https://claude.ai/install.ps1'

$LocalBin = Join-Path $HOME '.local/bin'
if (Test-Path -LiteralPath $LocalBin -PathType Container) {
    $env:PATH = "$LocalBin$([IO.Path]::PathSeparator)$env:PATH"
}

Write-Host ''
Write-Host 'Project discovery'
Ensure-DiscoveryJunction -Path (Join-Path $ProjectRoot '.codex') -Target (Join-Path $ProjectRoot '.agents/codex') -Label 'Codex'

$ClaudeDirectory = Join-Path $ProjectRoot '.claude'
$ClaudeItem = Get-Item -LiteralPath $ClaudeDirectory -Force -ErrorAction SilentlyContinue
if ($null -eq $ClaudeItem) {
    New-Item -ItemType Directory -Path $ClaudeDirectory | Out-Null
    Write-Host "[ok] Created Claude project directory: $ClaudeDirectory"
}
elseif (-not $ClaudeItem.PSIsContainer) {
    Write-Host "[failed] $ClaudeDirectory exists but is not a directory. It was not overwritten."
    $SetupFailed = $true
}

if ((Test-Path -LiteralPath $ClaudeDirectory -PathType Container)) {
    Ensure-DiscoveryJunction -Path (Join-Path $ClaudeDirectory 'agents') -Target (Join-Path $ProjectRoot '.agents/claude/agents') -Label 'Claude'
}

Write-Host ''
Write-Host 'Post-setup hook: running the harness doctor'
& (Join-Path $ScriptDirectory 'doctor-agents.ps1')
if ($LASTEXITCODE -ne 0) {
    $SetupFailed = $true
}

if ($SetupFailed) {
    Write-Host ''
    Write-Host 'Setup finished with unresolved items. Follow the doctor guidance above and rerun this command.'
    exit 1
}

Write-Host ''
Write-Host "Setup complete. Run codex or claude from $ProjectRoot."
