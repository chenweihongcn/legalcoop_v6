Param(
  [Parameter(Mandatory=$true)]
  [ValidateSet('test','preprod','prod')]
  [string]$EnvName,

  [Parameter(Mandatory=$true)]
  [string]$Host,

  [string]$Port = "5432",
  [Parameter(Mandatory=$true)]
  [string]$Database,
  [Parameter(Mandatory=$true)]
  [string]$User,
  [Parameter(Mandatory=$true)]
  [string]$Password,

  [Parameter(Mandatory=$true)]
  [string]$WL1,
  [Parameter(Mandatory=$true)]
  [string]$WL2,
  [Parameter(Mandatory=$true)]
  [string]$WL3,
  [Parameter(Mandatory=$true)]
  [string]$WL4,

  [string]$ExpectStdTypeCount = "-1",
  [string]$ExpectRuleCount = "-1",
  [string]$ExpectTenantExtCount = "-1",

  [string]$SqlFile = "scripts/pr6b_readonly_verify.sql"
)

$ErrorActionPreference = 'Stop'

if (!(Test-Path $SqlFile)) {
  throw "SQL file not found: $SqlFile"
}

$guardScript = "scripts/pr6b_readonly_guard.ps1"
if (Test-Path $guardScript) {
  & powershell -ExecutionPolicy Bypass -File $guardScript -SqlFile $SqlFile
  if ($LASTEXITCODE -ne 0) {
    throw "READONLY guard failed, aborting run"
  }
}

$env:PGHOST = $Host
$env:PGPORT = $Port
$env:PGDATABASE = $Database
$env:PGUSER = $User
$env:PGPASSWORD = $Password

New-Item -ItemType Directory -Force -Path artifacts | Out-Null
$outFile = "artifacts/pr6b_${EnvName}_readonly_verify.txt"

$cmd = @(
  "-X",
  "-v", "ON_ERROR_STOP=1",
  "-v", "WL1=$WL1",
  "-v", "WL2=$WL2",
  "-v", "WL3=$WL3",
  "-v", "WL4=$WL4",
  "-v", "EXPECT_STD_TYPE_COUNT=$ExpectStdTypeCount",
  "-v", "EXPECT_RULE_COUNT=$ExpectRuleCount",
  "-v", "EXPECT_TENANT_EXT_COUNT=$ExpectTenantExtCount",
  "-f", $SqlFile
)

Write-Host "[READONLY] Running PR-6B verify for env=$EnvName ..."
& psql @cmd | Tee-Object -FilePath $outFile
if ($LASTEXITCODE -ne 0) {
  throw "psql failed for env=$EnvName"
}

Write-Host "[READONLY] Done. Output saved to $outFile"
