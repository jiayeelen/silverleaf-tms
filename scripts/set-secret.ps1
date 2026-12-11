# Puts a secret into .env.local without showing it on screen.
#
#   npm.cmd run secret:key   reads the sb_secret_... key from the clipboard
#   npm.cmd run secret:db    reads the Session pooler postgresql:// link, then the database password
# Nothing is typed into the window and nothing secret is printed.
param([Parameter(Mandatory = $true)][ValidateSet("key", "db", "password")][string]$What)

$ErrorActionPreference = "Stop"
$envFile = Join-Path $PSScriptRoot "..\.env.local"
if (-not (Test-Path $envFile)) { Write-Host ".env.local not found next to the scripts folder." -ForegroundColor Red; exit 1 }

# Values are read from the clipboard (never typed or shown), with any spaces or line breaks removed,
# because copy buttons sometimes add a line break in the middle.
function Read-Clipboard([string]$what) {
  Read-Host "Copy the $what in Supabase now, then come back here and press Enter (do not paste)" -AsSecureString | Out-Null
  $v = Get-Clipboard -Raw
  if ($null -eq $v) { return "" }
  return ($v -replace '\s', '')
}

if ($What -eq "key") {
  $value = Read-Clipboard "secret key (copy icon next to sb_secret_...)"
  if ($value -notmatch '^sb_secret_[A-Za-z0-9_\-]{20,}$') {
    Write-Host "The clipboard does not hold a whole secret key (it should start with sb_secret_). Nothing was saved. Run this again." -ForegroundColor Red
    exit 1
  }
  $name = "SUPABASE_SERVICE_ROLE_KEY"
} elseif ($What -eq "password") {
  # SUPABASE_DB_URL is already in .env.local with a placeholder; only the password is added.
  $current = (Get-Content -LiteralPath $envFile -Encoding UTF8 | Where-Object { $_ -match '^SUPABASE_DB_URL=' }) -replace '^SUPABASE_DB_URL=', ''
  $placeholder = @('[YOUR-DATABASE-PASSWORD]', '[YOUR-PASSWORD]') | Where-Object { $current -and $current.Contains($_) } | Select-Object -First 1
  if (-not $placeholder) { Write-Host "SUPABASE_DB_URL in .env.local has no password placeholder. Nothing was changed." -ForegroundColor Red; exit 1 }
  $plain = Read-Clipboard "database password (the one you generated and copied)"
  if (-not $plain -or $plain.StartsWith("postgres") -or $plain.StartsWith("sb_")) { Write-Host "The clipboard does not hold the password. Nothing was saved. Run this again." -ForegroundColor Red; exit 1 }
  $value = $current.Replace($placeholder, [Uri]::EscapeDataString($plain))
  $plain = $null
  $name = "SUPABASE_DB_URL"
} else {
  $value = Read-Clipboard "database link (Connect > Session pooler > copy the postgresql:// line)"
  if ($value -notmatch '^postgres(ql)?://\S+@\S+$') {
    Write-Host "The clipboard does not hold a database link (it should start with postgresql://). Nothing was saved. Run this again." -ForegroundColor Red
    exit 1
  }
  $placeholder = @('[YOUR-DATABASE-PASSWORD]', '[YOUR-PASSWORD]') | Where-Object { $value.Contains($_) } | Select-Object -First 1
  if ($placeholder) {
    $plain = Read-Clipboard "database password"
    if (-not $plain -or $plain.StartsWith("postgres")) { Write-Host "The clipboard does not hold the password. Nothing was saved. Run this again." -ForegroundColor Red; exit 1 }
    $value = $value.Replace($placeholder, [Uri]::EscapeDataString($plain))
    $plain = $null
  }
  $name = "SUPABASE_DB_URL"
}

$lines = Get-Content -LiteralPath $envFile -Encoding UTF8
$found = $false
$lines = $lines | ForEach-Object {
  if ($_ -match "^$name=") { $found = $true; "$name=$value" } else { $_ }
}
if (-not $found) { $lines += "$name=$value" }
[IO.File]::WriteAllLines((Resolve-Path $envFile), [string[]]$lines, (New-Object Text.UTF8Encoding $false))
Set-Clipboard -Value " "
Write-Host "$name saved in .env.local ($($value.Length) characters). Clipboard cleared." -ForegroundColor Green
