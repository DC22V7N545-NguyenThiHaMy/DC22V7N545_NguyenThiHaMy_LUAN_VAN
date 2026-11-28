<#
Đổi tên database và tài khoản PostgreSQL của cửa hàng sang HỲ.MA (21/11/2026).

Dữ liệu được giữ nguyên, chỉ đổi tên:
  - tài khoản  nera        → hyma   (mật khẩu SCRAM được giữ; nếu là MD5 thì script hỏi để đặt lại)
  - database   nera        → hyma
  - database   nera_test   → hyma_test
  - database   nera_trial  → hyma_trial
  - %APPDATA%\postgresql\pgpass.conf: các dòng của tài khoản nera chuyển sang hyma (bản sao lưu cạnh file)

Cần mật khẩu tài khoản quản trị "postgres" (tài khoản nera không có quyền đổi tên). Mật khẩu gõ vào không hiện ra,
không được in và không được ghi vào file nào.

Chạy từ thư mục gốc của repo, trong PowerShell:
    .\scripts\rename_database_hyma.ps1 -DryRun     # chỉ xem sẽ làm gì
    .\scripts\rename_database_hyma.ps1             # làm thật

Sau đó sửa .env: trong DATABASE_URL đổi chữ "nera" thành "hyma" (cả tên tài khoản lẫn tên database), rồi chạy
.\start.ps1 -SkipSeed.

Đổi ngược lại (nếu cần), chạy bằng tài khoản postgres:
    ALTER ROLE hyma RENAME TO nera;  ALTER DATABASE hyma RENAME TO nera;  (tương tự với _test, _trial)
#>
param([switch]$DryRun, [string]$PgHost = '127.0.0.1', [int]$Port = 5432)
$ErrorActionPreference = 'Stop'
$OldRole = 'ne' + 'ra'; $NewRole = 'hyma'
$Databases = @(@($OldRole, 'hyma'), @("${OldRole}_test", 'hyma_test'), @("${OldRole}_trial", 'hyma_trial'))

$psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $psql) { throw 'Không tìm thấy psql.exe trong C:\Program Files\PostgreSQL\*\bin.' }

function Invoke-Sql([string]$Sql, [string]$Database = 'postgres') {
    $out = $Sql | & $psql.FullName -h $PgHost -p $Port -U postgres -d $Database -v ON_ERROR_STOP=1 -tAq -X 2>&1
    if ($LASTEXITCODE -ne 0) { throw "psql lỗi: $out" }
    return ($out | Out-String).Trim()
}

$secure = Read-Host 'Mật khẩu tài khoản postgres' -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
try {
    $roleExists = Invoke-Sql "SELECT count(*) FROM pg_roles WHERE rolname = '$OldRole'"
    $newExists = Invoke-Sql "SELECT count(*) FROM pg_roles WHERE rolname = '$NewRole'"
    if ($roleExists -ne '1') { throw "Không có tài khoản '$OldRole' (có thể đã đổi tên rồi)." }
    if ($newExists -ne '0') { throw "Đã có tài khoản '$NewRole'; dừng lại để không ghi đè." }
    $isMd5 = Invoke-Sql "SELECT coalesce(rolpassword LIKE 'md5%', false) FROM pg_authid WHERE rolname = '$OldRole'"
    $plan = @("ALTER ROLE $OldRole RENAME TO $NewRole")
    foreach ($pair in $Databases) {
        $has = Invoke-Sql "SELECT count(*) FROM pg_database WHERE datname = '$($pair[0])'"
        $taken = Invoke-Sql "SELECT count(*) FROM pg_database WHERE datname = '$($pair[1])'"
        if ($has -eq '1' -and $taken -eq '0') { $plan += "ALTER DATABASE $($pair[0]) RENAME TO $($pair[1])" }
        elseif ($has -eq '1') { throw "Đã có database '$($pair[1])'; dừng lại để không ghi đè." }
    }
    Write-Host '==> Sẽ chạy:' -ForegroundColor Cyan
    $plan | ForEach-Object { Write-Host "    $_;" }
    if ($isMd5 -eq 't') { Write-Host '    (mật khẩu đang lưu dạng MD5: sẽ hỏi để đặt lại sau khi đổi tên)' -ForegroundColor Yellow }
    $pgpass = Join-Path $env:APPDATA 'postgresql\pgpass.conf'
    if (Test-Path $pgpass) { Write-Host "    sửa các dòng của tài khoản $OldRole trong $pgpass" }
    if ($DryRun) { Write-Host '==> Chạy thử: chưa đổi gì.' -ForegroundColor Green; return }

    # 1. Dừng server cửa hàng (cổng 8010) để không còn kết nối nào vào database.
    Get-NetTCPConnection -LocalPort 8010 -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -Confirm:$false; Write-Host '==> Đã dừng server cổng 8010.' }
    $names = ($Databases | ForEach-Object { "'$($_[0])'" }) -join ','
    Invoke-Sql "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname IN ($names) AND pid <> pg_backend_pid()" | Out-Null

    # 2. Đổi tên.
    foreach ($statement in $plan) { Invoke-Sql "$statement;" | Out-Null; Write-Host "==> $statement" -ForegroundColor Green }
    if ($isMd5 -eq 't') {
        $again = Read-Host "Mật khẩu của tài khoản $NewRole (giữ như cũ)" -AsSecureString
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($again))
        "ALTER ROLE $NewRole PASSWORD :'pw';" | & $psql.FullName -h $PgHost -p $Port -U postgres -d postgres -v ON_ERROR_STOP=1 -v "pw=$plain" -tAq -X | Out-Null
        $plain = $null; Write-Host "==> Đã đặt lại mật khẩu cho $NewRole." -ForegroundColor Green
    }

    # 3. pgpass.conf: các dòng host:port:database:user:password của tài khoản cũ. Không in mật khẩu.
    if (Test-Path $pgpass) {
        Copy-Item $pgpass "$pgpass.bak-hyma" -Force
        $lines = Get-Content $pgpass | ForEach-Object {
            $f = $_ -split ':', 5
            if ($f.Count -eq 5 -and $f[3] -eq $OldRole) { $f[3] = $NewRole; if ($f[2] -like "$OldRole*") { $f[2] = $f[2] -replace "^$OldRole", 'hyma' }; $f -join ':' } else { $_ }
        }
        Set-Content -Path $pgpass -Value $lines -Encoding ascii
        Write-Host "==> Đã sửa $pgpass (bản cũ: pgpass.conf.bak-hyma)." -ForegroundColor Green
    }
    Write-Host ''
    Write-Host 'Xong phần PostgreSQL. Việc còn lại của bạn:' -ForegroundColor Cyan
    Write-Host '  1. Mở .env, trong DATABASE_URL đổi "nera" thành "hyma" (tên tài khoản và tên database).'
    Write-Host '  2. Chạy .\start.ps1 -SkipSeed'
}
finally {
    $env:PGPASSWORD = $null
}
