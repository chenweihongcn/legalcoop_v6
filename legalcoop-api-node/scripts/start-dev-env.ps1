# LegalCoop Local Development Environment Setup
# Starts PostgreSQL and MinIO with Docker
# Usage: .\scripts\start-dev-env.ps1

param(
  [switch]$SkipPostgres = $false,
  [switch]$SkipMinIO = $false,
  [switch]$Cleanup = $false
)

Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║  LegalCoop Local Development Environment Setup             ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝`n" -ForegroundColor Cyan

# Check Docker
Write-Host "[*] Checking Docker..." -ForegroundColor Yellow
$dockerStatus = docker --version 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "❌ Docker is not installed or not in PATH" -ForegroundColor Red
  Write-Host "   Please install Docker Desktop: https://www.docker.com/products/docker-desktop" -ForegroundColor Red
  exit 1
}
Write-Host "✅ Docker found: $dockerStatus`n" -ForegroundColor Green

# Cleanup function
if ($Cleanup) {
  Write-Host "[*] Cleaning up existing containers..." -ForegroundColor Yellow
  try {
    docker rm -f legalcoop-postgres 2>&1 | Out-Null
    docker rm -f legalcoop-minio 2>&1 | Out-Null
    Write-Host "✅ Cleanup completed`n" -ForegroundColor Green
  } catch {
    Write-Host "⚠️  Cleanup had warnings (this is normal if containers don't exist)" -ForegroundColor Yellow
  }
}

# PostgreSQL
if (-not $SkipPostgres) {
  Write-Host "[*] Checking PostgreSQL container..." -ForegroundColor Yellow
  $psqlRunning = docker ps --format "table {{.Names}}" | Select-String "legalcoop-postgres" -Quiet
  
  if ($psqlRunning) {
    Write-Host "✅ PostgreSQL is already running" -ForegroundColor Green
  } else {
    Write-Host "   Starting PostgreSQL container..." -ForegroundColor Yellow
    docker run -d `
      --name legalcoop-postgres `
      -e POSTGRES_DB=legalcoop `
      -e POSTGRES_USER=legalcoop `
      -e POSTGRES_PASSWORD=legalcoop `
      -p 5432:5432 `
      -v legalcoop-postgres-data:/var/lib/postgresql/data `
      postgres:15-alpine 2>&1 | Out-Null
    
    if ($LASTEXITCODE -eq 0) {
      Write-Host "✅ PostgreSQL container started" -ForegroundColor Green
      Write-Host "   Waiting for database to be ready..." -ForegroundColor Yellow
      Start-Sleep -Seconds 3
    } else {
      Write-Host "❌ Failed to start PostgreSQL" -ForegroundColor Red
      exit 1
    }
  }
}

# MinIO
if (-not $SkipMinIO) {
  Write-Host "`n[*] Checking MinIO container..." -ForegroundColor Yellow
  $minioRunning = docker ps --format "table {{.Names}}" | Select-String "legalcoop-minio" -Quiet
  
  if ($minioRunning) {
    Write-Host "✅ MinIO is already running" -ForegroundColor Green
  } else {
    Write-Host "   Starting MinIO container..." -ForegroundColor Yellow
    
    # Create data directory if it doesn't exist
    $minioDataDir = "$env:USERPROFILE\.legalcoop\minio-data"
    if (-not (Test-Path $minioDataDir)) {
      New-Item -ItemType Directory -Path $minioDataDir -Force | Out-Null
    }
    
    docker run -d `
      --name legalcoop-minio `
      -e MINIO_ROOT_USER=minioadmin `
      -e MINIO_ROOT_PASSWORD=minioadmin `
      -p 9000:9000 `
      -p 9001:9001 `
      -v "$minioDataDir`:/minio/data" `
      minio/minio:latest server /minio/data --console-address ":9001" 2>&1 | Out-Null
    
    if ($LASTEXITCODE -eq 0) {
      Write-Host "✅ MinIO container started" -ForegroundColor Green
      Write-Host "   Waiting for MinIO to be ready..." -ForegroundColor Yellow
      Start-Sleep -Seconds 2
    } else {
      Write-Host "❌ Failed to start MinIO" -ForegroundColor Red
      exit 1
    }
  }
}

# Verify connectivity
Write-Host "`n[*] Verifying connectivity..." -ForegroundColor Yellow

$psqlConn = Test-NetConnection -ComputerName localhost -Port 5432 -WarningAction SilentlyContinue
if ($psqlConn.TcpTestSucceeded) {
  Write-Host "✅ PostgreSQL is accessible at localhost:5432" -ForegroundColor Green
} else {
  Write-Host "❌ Cannot connect to PostgreSQL at localhost:5432" -ForegroundColor Red
}

$minioConn = Test-NetConnection -ComputerName localhost -Port 9000 -WarningAction SilentlyContinue
if ($minioConn.TcpTestSucceeded) {
  Write-Host "✅ MinIO is accessible at localhost:9000" -ForegroundColor Green
} else {
  Write-Host "⚠️  MinIO may not be ready yet, give it a few more seconds..." -ForegroundColor Yellow
}

# Summary
Write-Host "`n╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║  🎉 Development Environment Ready!                        ║" -ForegroundColor Cyan
Write-Host "╠════════════════════════════════════════════════════════════╣" -ForegroundColor Cyan
Write-Host "║                                                            ║" -ForegroundColor Cyan

if (-not $SkipPostgres) {
  Write-Host "║  📊 PostgreSQL                                             ║" -ForegroundColor Cyan
  Write-Host "║    Host:     localhost:5432                                ║" -ForegroundColor Cyan
  Write-Host "║    Database: legalcoop                                     ║" -ForegroundColor Cyan
  Write-Host "║    User:     legalcoop / legalcoop                         ║" -ForegroundColor Cyan
  Write-Host "║                                                            ║" -ForegroundColor Cyan
}

if (-not $SkipMinIO) {
  Write-Host "║  🪣 MinIO Object Storage                                   ║" -ForegroundColor Cyan
  Write-Host "║    S3 Endpoint: http://localhost:9000                      ║" -ForegroundColor Cyan
  Write-Host "║    Console:     http://localhost:9001                      ║" -ForegroundColor Cyan
  Write-Host "║    User:        minioadmin / minioadmin                    ║" -ForegroundColor Cyan
  Write-Host "║                                                            ║" -ForegroundColor Cyan
}

Write-Host "║  Next Steps:                                               ║" -ForegroundColor Cyan
Write-Host "║    1. Run migrations: node scripts/run-migrations.mjs --force ║" -ForegroundColor Cyan
Write-Host "║    2. Create MinIO bucket: mc mb minio/legalcoop            ║" -ForegroundColor Cyan
Write-Host "║    3. Start API: npm start                                  ║" -ForegroundColor Cyan
Write-Host "║                                                            ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝`n" -ForegroundColor Cyan

Write-Host "To stop containers later, use:" -ForegroundColor Gray
Write-Host "  docker stop legalcoop-postgres legalcoop-minio" -ForegroundColor Gray
Write-Host "  docker rm legalcoop-postgres legalcoop-minio" -ForegroundColor Gray
