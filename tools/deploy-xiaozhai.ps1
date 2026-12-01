<#
.SYNOPSIS
  发布 Xiaozhai Dev UI 展厅到 https://ui.xiaozhai.dev

.DESCRIPTION
  链路：Cloudflare DNS（* 泛解析）→ 香港 nginx(190.92.241.251) → frps :20072 → mf01 zhai-frpc
        → zhai-demo-router :8088（按 Host 分发）→ /usr/share/nginx/html/ui。

  只做五步：跑设计系统门禁 → 打包静态资源（含 .build-info）→ scp 到 mf01
            → 原子替换站点目录 → 落 vhost（仅内容变化时）+ nginx -t/reload + 本机与公网验证。
  香港入口、frpc、证书、DNS 都不动：一级子域由既有泛域证书与通配记录天然覆盖。

.PARAMETER SshHost
  ~/.ssh/config 里的主机别名，默认 mf01（10.13.13.4 + mf01.pem）。

.PARAMETER SkipConf
  只更新静态文件，不动 vhost（仍会 reload）。

.PARAMETER SkipVerify
  跳过 `npm run verify` 门禁（不建议；仅用于只改文案的紧急发布）。

.EXAMPLE
  ./tools/deploy-xiaozhai.ps1

.EXAMPLE
  ./tools/deploy-xiaozhai.ps1 -SkipConf
#>
param(
  [string]$SshHost = "mf01",
  [string]$Domain = "ui.xiaozhai.dev",
  [string]$RemoteRoot = "/home/boyce/zhai-demo/nginx/html/ui",
  [string]$ConfDir = "/home/boyce/zhai-demo/nginx/conf.d",
  [string]$ConfName = "90-ui.conf",
  [switch]$SkipConf,
  [switch]$SkipVerify
)

$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$conf = Join-Path $repo "deploy\xiaozhai\$ConfName"

function Invoke-Native([string]$exe, [string[]]$arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) { throw "$exe 失败（exit $LASTEXITCODE）" }
}

# 上传的静态资源白名单：仓库里只发布这几项，脚本 / deploy / 文档不下发
$items = @("css", "js", "locales", "tokens", "showcase")

if (-not (Test-Path (Join-Path $repo "css\xui.css"))) { throw "找不到 $repo\css\xui.css，请在 xiaozhai-dev-ui 仓库内运行" }
if (-not $SkipConf -and -not (Test-Path $conf)) { throw "缺少 vhost 文件 $conf" }

# 删除远端目录前先确认目标就是本站目录，避免路径写错时 rm -rf 打到别处
if ($RemoteRoot -notmatch '^/home/[a-z0-9._-]+/zhai-demo/nginx/html/ui$') {
  throw "RemoteRoot 必须是 /home/<user>/zhai-demo/nginx/html/ui，当前为：$RemoteRoot"
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$stage = Join-Path $env:TEMP "xui-site-$stamp"
$tar = Join-Path $env:TEMP "xui-site-$stamp.tar.gz"

Write-Host "1/6 设计系统门禁 ..." -ForegroundColor Cyan
if ($SkipVerify) {
  Write-Host "    已按 -SkipVerify 跳过" -ForegroundColor Yellow
} else {
  Push-Location $repo
  try { Invoke-Native "npm.cmd" @("run", "verify", "--silent") } finally { Pop-Location }
}

Write-Host "2/6 打包静态资源 ..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path $stage -Force | Out-Null
foreach ($item in $items) {
  $src = Join-Path $repo $item
  if (-not (Test-Path $src)) { throw "缺少 $src" }
  Copy-Item -Path $src -Destination $stage -Recurse -Force
}
Copy-Item -Path (Join-Path $repo "README.md") -Destination $stage -Force
$license = Join-Path $repo "LICENSE"
if (Test-Path $license) { Copy-Item -Path $license -Destination $stage -Force }

$commit = (& git -C $repo rev-parse --short HEAD 2>$null)
$dirty = ""
if ($commit) {
  $status = (& git -C $repo status --porcelain)
  if ($status) { $dirty = "-dirty" }
} else {
  $commit = "nogit"
}
$buildInfo = [ordered]@{
  site     = "https://$Domain/"
  repo     = "https://github.com/xiaozhai-dev/ui"
  commit   = "$commit$dirty"
  builtAt  = (Get-Date).ToString("yyyy-MM-ddTHH:mm:sszzz")
  deployer = "$env:USERNAME@$env:COMPUTERNAME"
  source   = "tools/deploy-xiaozhai.ps1"
}
# 注意：Set-Content -Encoding UTF8 在 Windows PowerShell 5.1 下会写 BOM，JSON 不该带 BOM
[IO.File]::WriteAllText((Join-Path $stage ".build-info"), ($buildInfo | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
Write-Host ("    commit {0}{1}" -f $commit, $dirty)

Invoke-Native "tar.exe" @("-czf", $tar, "-C", $stage, ".")
Write-Host ("    {0}（{1:N1} KB）" -f $tar, ((Get-Item $tar).Length / 1KB))

Write-Host "3/6 上传到 ${SshHost}:/tmp ..." -ForegroundColor Cyan
Invoke-Native "scp.exe" @($tar, "${SshHost}:/tmp/xui-site.tar.gz")

Write-Host "4/6 解包并原子替换 $RemoteRoot ..." -ForegroundColor Cyan
$remote = @(
  'set -e',
  "R='$RemoteRoot'",
  'case "$R" in */zhai-demo/nginx/html/ui) ;; *) echo "refuse: $R"; exit 1;; esac',
  'rm -rf "$R.new" && mkdir -p "$R.new"',
  'tar -xzf /tmp/xui-site.tar.gz -C "$R.new" && rm -f /tmp/xui-site.tar.gz',
  'find "$R.new" -type d -exec chmod 755 {} +',
  'find "$R.new" -type f -exec chmod 644 {} +',
  'rm -rf "$R" && mv "$R.new" "$R"',
  'du -sh "$R"'
) -join ' && '
Invoke-Native "ssh.exe" @($SshHost, $remote)

if ($SkipConf) {
  Write-Host "5/6 跳过 vhost（-SkipConf），只 reload ..." -ForegroundColor Yellow
  Invoke-Native "ssh.exe" @($SshHost, "docker exec zhai-demo-router nginx -t 2>&1 && docker exec zhai-demo-router nginx -s reload 2>&1")
} else {
  Write-Host "5/6 同步 vhost + reload ..." -ForegroundColor Cyan
  $localHash = (Get-FileHash -Path $conf -Algorithm SHA256).Hash.ToLower()
  # 首次发布时远端还没有这个 conf，ssh 返回空 → 不能直接 .Trim()
  $remoteHashRaw = & ssh.exe $SshHost "sha256sum $ConfDir/$ConfName 2>/dev/null | cut -d' ' -f1"
  $remoteHash = @($remoteHashRaw) -join ''
  $remoteHash = $remoteHash.Trim()
  $backup = "$ConfName.bak-$stamp"
  $uploaded = $false
  if ($remoteHash -eq $localHash) {
    Write-Host "    线上 vhost 与本仓一致，跳过拷贝" -ForegroundColor DarkGray
  } else {
    Invoke-Native "ssh.exe" @($SshHost, "if [ -f $ConfDir/$ConfName ]; then cp -a $ConfDir/$ConfName $ConfDir/$backup; fi")
    Invoke-Native "scp.exe" @($conf, "${SshHost}:$ConfDir/$ConfName")
    Write-Host "    已更新 $ConfName（旧文件备份为 $backup）"
    $uploaded = $true
  }

  if (-not $uploaded) {
    Invoke-Native "ssh.exe" @($SshHost, "docker exec zhai-demo-router nginx -t 2>&1 && docker exec zhai-demo-router nginx -s reload 2>&1")
  } else {
    # nginx -t 失败即回滚，避免把坏配置留在 conf.d 里让下一次 reload 也失败
    $validate = @(
      "if docker exec zhai-demo-router nginx -t 2>&1; then docker exec zhai-demo-router nginx -s reload 2>&1; else ",
      "echo 'nginx -t 失败，回滚 $ConfName' && ",
      "if [ -f $ConfDir/$backup ]; then mv -f $ConfDir/$backup $ConfDir/$ConfName; else rm -f $ConfDir/$ConfName; fi && ",
      "docker exec zhai-demo-router nginx -t 2>&1 && exit 1; fi"
    ) -join ''
    Invoke-Native "ssh.exe" @($SshHost, $validate)
  }
}

Write-Host "6/6 验证 ..." -ForegroundColor Cyan
$localCheck = @(
  "curl -sS -o /dev/null -w '  local /            -> %{http_code} (expect 302)\n' -H 'Host: $Domain' http://127.0.0.1:8088/",
  "curl -sS -o /dev/null -w '  local /showcase/   -> %{http_code} (expect 200)\n' -H 'Host: $Domain' http://127.0.0.1:8088/showcase/",
  "curl -sS -o /dev/null -w '  local css/xui.css  -> %{http_code} (expect 200)\n' -H 'Host: $Domain' http://127.0.0.1:8088/css/xui.css",
  "curl -sS -o /dev/null -w '  local locale json  -> %{http_code} (expect 200)\n' -H 'Host: $Domain' http://127.0.0.1:8088/locales/zh-CN.json"
) -join "; "
Invoke-Native "ssh.exe" @($SshHost, $localCheck)

$publicRoot = (& curl.exe -sS -o NUL -w "%{http_code} %{redirect_url}" --max-time 20 "https://$Domain/")
$publicFollow = (& curl.exe -sSL -o NUL -w "%{http_code} %{url_effective}" --max-time 20 "https://$Domain/")
Write-Host ("  public /           -> {0}" -f $publicRoot)
Write-Host ("  public / 跟随跳转  -> {0}" -f $publicFollow)

# 302 的目标必须是 https + 域名 + /showcase/：绝不能带内网端口（8088 只绑回环）
if ($publicRoot -notmatch '^302\s') { throw "公网 / 未返回 302：$publicRoot" }
if ($publicRoot -match ':8088') { throw "302 里带了内网端口（检查 vhost 的 absolute_redirect off）：$publicRoot" }
if ($publicRoot -notmatch [regex]::Escape("https://$Domain/showcase/")) { throw "302 目标不对：$publicRoot" }
if ($publicFollow -notmatch '^200\s') { throw "公网 /showcase/ 跟随跳转后不是 200：$publicFollow" }

Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $tar -Force -ErrorAction SilentlyContinue
Write-Host "完成：https://$Domain/" -ForegroundColor Green
