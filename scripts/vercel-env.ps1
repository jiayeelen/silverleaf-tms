# Copies the settings the live site needs from .env.local to Vercel (Production).
# Run it yourself after "npx.cmd vercel login":   npm.cmd run vercel:env
# Values go straight from the file to Vercel; nothing secret is printed.
# SUPABASE_DB_URL is never sent: the live site does not need direct database access.
$ErrorActionPreference = "Stop"
$root = Join-Path $PSScriptRoot ".."
$envFile = Join-Path $root ".env.local"
if (-not (Test-Path (Join-Path $root ".vercel\project.json"))) { Write-Host "This folder is not linked to a Vercel project yet." -ForegroundColor Red; exit 1 }

$values = @{}
foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
  if ($line -match '^\s*([A-Z0-9_]+)=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim() }
}

$names = "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY",
         "DEMO_MODE", "DEMO_PASSWORD", "CRON_SECRET", "RESEND_API_KEY", "EMAIL_FROM", "EMAIL_TEST_RECIPIENT"
Push-Location $root
# The Vercel CLI writes progress to stderr; in Windows PowerShell 5.1 that must not count as a failure.
$ErrorActionPreference = "Continue"
try {
  foreach ($n in $names) {
    $v = $values[$n]
    if (-not $v) { Write-Host "  skipped $n (empty)"; continue }
    $secret = $n -in @("SUPABASE_SERVICE_ROLE_KEY", "DEMO_PASSWORD", "CRON_SECRET", "RESEND_API_KEY")
    $kind = if ($secret) { "--sensitive" } else { "--no-sensitive" }
    $out = $v | & npx.cmd vercel env add $n --environment production --force --yes $kind 2>&1
    if ($LASTEXITCODE -ne 0) {
      Write-Host "  could not save $n" -ForegroundColor Red
      (($out | ForEach-Object { "$_" }) -join "`n") -replace [regex]::Escape($v), "[hidden]" | Write-Host
      exit 1
    }
    Write-Host "  saved $n" -ForegroundColor Green
  }
} finally { Pop-Location }
Write-Host "Done. Tell Claude 'env done'." -ForegroundColor Green
