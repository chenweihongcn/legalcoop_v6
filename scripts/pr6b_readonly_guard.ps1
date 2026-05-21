Param(
  [string]$SqlFile = "scripts/pr6b_readonly_verify.sql"
)

$forbidden = @(
  'UPDATE',
  'INSERT',
  'DELETE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'CREATE',
  'GRANT',
  'REVOKE'
)

if (!(Test-Path $SqlFile)) {
  Write-Host "[READONLY-GUARD] FAIL: file not found -> $SqlFile"
  exit 2
}

$content = Get-Content -Path $SqlFile -Raw
$normalized = $content.ToUpperInvariant()

$hits = @()
foreach ($kw in $forbidden) {
  $pattern = "\b$kw\b"
  if ($normalized -match $pattern) {
    $hits += $kw
  }
}

if ($hits.Count -gt 0) {
  $uniq = $hits | Sort-Object -Unique
  Write-Host "[READONLY-GUARD] FAIL: forbidden keywords detected -> $($uniq -join ', ')"
  exit 1
}

Write-Host "[READONLY-GUARD] PASS: SQL file is read-only by keyword scan"
exit 0
