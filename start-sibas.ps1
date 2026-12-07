$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$frontendPath = Join-Path $root 'frontend'
$backendPath = Join-Path $root 'backend'

function Test-Endpoint {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Url
    )

    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Test-PortListening {
    param(
        [Parameter(Mandatory = $true)]
        [int]$Port
    )

    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1)
}

function Start-ProjectServer {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path
    )

    Start-Process -FilePath $env:ComSpec `
        -ArgumentList @('/k', 'npm run dev') `
        -WorkingDirectory $Path `
        -WindowStyle Minimized | Out-Null
}

try {
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) {
        throw 'Node.js belum terpasang atau belum tersedia di PATH.'
    }
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
        throw 'npm belum tersedia di PATH. Pastikan instalasi Node.js sudah benar.'
    }
    if (-not (Test-Path (Join-Path $frontendPath 'node_modules\vite\bin\vite.js'))) {
        throw 'Dependency frontend belum tersedia. Jalankan npm install di folder frontend satu kali.'
    }
    if (-not (Test-Path (Join-Path $backendPath 'node_modules\express\package.json'))) {
        throw 'Dependency backend belum tersedia. Jalankan npm install di folder backend satu kali.'
    }
    if (-not (Test-Path (Join-Path $backendPath '.env'))) {
        throw 'backend\.env belum tersedia. Salin backend\.env.example menjadi backend\.env dan isi konfigurasi database.'
    }

    if (-not (Test-PortListening -Port 4000)) {
        Write-Host 'Menjalankan API SIBAS...'
        Start-ProjectServer -Path $backendPath
    } else {
        Write-Host 'Port API sudah aktif; memeriksa layanan yang berjalan.'
    }

    if (-not (Test-PortListening -Port 5173)) {
        Write-Host 'Menjalankan web SIBAS...'
        Start-ProjectServer -Path $frontendPath
    } else {
        Write-Host 'Port web sudah aktif; memeriksa layanan yang berjalan.'
    }

    $apiReady = $false
    $webReady = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if (-not $apiReady) {
            $apiReady = Test-Endpoint 'http://localhost:4000/api/health'
        }
        if (-not $webReady) {
            $webReady = Test-Endpoint 'http://localhost:5173'
        }
        if ($apiReady -and $webReady) {
            break
        }
        Start-Sleep -Seconds 2
    }

    if (-not $apiReady) {
        throw 'API belum merespons di port 4000. Pastikan MySQL Laragon aktif dan konfigurasi backend\.env benar.'
    }
    if (-not $webReady) {
        throw 'Web belum merespons di port 5173. Periksa jendela server SIBAS untuk melihat kesalahan.'
    }

    Write-Host 'SIBAS siap dibuka di http://localhost:5173'
    Start-Process 'http://localhost:5173'
} catch {
    Write-Host "SIBAS tidak dapat dijalankan: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
