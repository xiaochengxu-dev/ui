<#
.SYNOPSIS
  发布 Xiaochengxu Dev UI 展厅到 https://ui.xiaochengxu.dev

.DESCRIPTION
  链路：Cloudflare DNS（* 泛解析）→ 香港 nginx(190.92.241.251) → frps :20072 → mf01 zhai-frpc
        → zhai-demo-router :8088（按 Host 分发）→ /usr/share/nginx/html/ui。

  本脚本只负责「本机这一段」：跑门禁 → 打包（含 build.json）→ scp → 触发远端入口。
  远端逻辑（原子替换 / vhost 同步 / nginx -t 与回流 / 本机冒烟）全在
  tools/deploy/deploy.sh，由 tools/deploy/xui-deploy.server 解包后执行——
  与 GitHub Actions 走的是同一份代码，本地发布和 CI 发布不会出现两套行为。

  日常（推送到 main）由 .github/workflows/deploy.yml 自动发布；本脚本用于
  紧急重发、只想发本机当前工作副本（含未提交改动）、或排查链路。

.PARAMETER SshHost
  ~/.ssh/config 里的主机别名，默认 mf01（WireGuard 10.13.13.4）。
  外网时用 mf01-frp（香港 190.92.241.251:22023）。

.PARAMETER SkipVerify
  跳过 `npm run verify` + `node scripts/ci-check.mjs` 门禁（不建议）。

.PARAMETER SkipConf
  只更新静态文件，不动 vhost（实现方式：包里不放 .deploy/90-ui.conf）。

.PARAMETER DryRun
  只校验、不发布：远端解包校验完就退出，线上目录不动。

.EXAMPLE
  ./tools/deploy-xiaozhai.ps1

.EXAMPLE
  ./tools/deploy-xiaozhai.ps1 -SshHost mf01-frp

.EXAMPLE
  ./tools/deploy-xiaozhai.ps1 -DryRun
#>
param(
  [string]$SshHost = "mf01",
  [string]$Domain = "ui.xiaochengxu.dev",
  [string]$StubPath = "~/bin/xui-deploy",
  [switch]$SkipConf,
  [switch]$SkipVerify,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$conf = Join-Path $repo "deploy\xiaozhai\90-ui.conf"
$remoteScript = Join-Path $repo "tools\deploy\deploy.sh"

function Invoke-Native([string]$exe, [string[]]$arguments) {
  # 远端 nginx -t 会往 stderr 写正常输出；在 $ErrorActionPreference=Stop 下
  # 原生命令的 stderr 会被当成错误抛出来。这里临时放宽，只认退出码。
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $output = & $exe @arguments 2>&1
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $prev }
  foreach ($line in $output) { Write-Host $line }
  if ($code -ne 0) { throw "$exe 失败（exit $code）" }
}

# 上传的静态资源白名单：仓库里只发布这几项，脚本 / deploy / 文档目录的其余内容不下发
$items = @("css", "js", "locales", "tokens", "showcase")

if (-not (Test-Path (Join-Path $repo "css\xui.css"))) { throw "找不到 $repo\css\xui.css，请在 xiaozhai-dev-ui 仓库内运行" }
if (-not (Test-Path $remoteScript)) { throw "找不到远端部署脚本 $remoteScript" }
if (-not $SkipConf -and -not (Test-Path $conf)) { throw "缺少 vhost 文件 $conf" }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$stage = Join-Path $env:TEMP "xui-site-$stamp"
$tar = Join-Path $env:TEMP "xui-site-$stamp.tar.gz"

Write-Host "1/5 门禁 ..." -ForegroundColor Cyan
if ($SkipVerify) {
  Write-Host "    已按 -SkipVerify 跳过" -ForegroundColor Yellow
} else {
  Push-Location $repo
  try {
    Invoke-Native "npm.cmd" @("run", "verify", "--silent")
    Invoke-Native "node" @("scripts/ci-check.mjs")
  } finally { Pop-Location }
}

Write-Host "2/5 打包静态资源 ..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path $stage -Force | Out-Null
foreach ($item in $items) {
  $src = Join-Path $repo $item
  if (-not (Test-Path $src)) { throw "缺少 $src" }
  Copy-Item -Path $src -Destination $stage -Recurse -Force
}
Copy-Item -Path (Join-Path $repo "README.md") -Destination $stage -Force
$license = Join-Path $repo "LICENSE"
if (Test-Path $license) { Copy-Item -Path $license -Destination $stage -Force }

# 远端执行体随包下发：服务器上不需要再维护一份部署逻辑
$deployDir = Join-Path $stage ".deploy"
New-Item -ItemType Directory -Path $deployDir -Force | Out-Null
Copy-Item -Path $remoteScript -Destination (Join-Path $deployDir "deploy.sh") -Force
if (-not $SkipConf) {
  Copy-Item -Path $conf -Destination (Join-Path $deployDir "90-ui.conf") -Force
} else {
  Write-Host "    已按 -SkipConf 排除 vhost（只换静态文件）" -ForegroundColor Yellow
}

$fullCommit = (& git -C $repo rev-parse HEAD 2>$null)
$dirty = ""
if (-not $fullCommit) {
  # 不在 git 仓库里（解压出来的工作副本）：用全 0 占位，保证 commit 仍是 40 位十六进制
  $fullCommit = "0" * 40
} else {
  $status = (& git -C $repo status --porcelain)
  if ($status) { $dirty = "-dirty" }
}
$shortCommit = $fullCommit.Substring(0, 7)
# builtAt 统一 UTC ISO8601（与线上 build.json 同口径）；buildId 保持 ui 现有语义
$buildAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$buildId = "$shortCommit@$buildAt$dirty"
# 与工作区其它站点同一套 schema（唯一真源就是这份 JSON）
$buildJson = [ordered]@{
  buildId     = $buildId
  commit      = $fullCommit
  commitShort = $shortCommit
  builtAt     = $buildAt
  repo        = "xiaochengxu-dev/ui"
}
# 注意：Set-Content -Encoding UTF8 在 Windows PowerShell 5.1 下会写 BOM，JSON 不该带 BOM
[IO.File]::WriteAllText((Join-Path $stage "build.json"), ($buildJson | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
Write-Host ("    buildId {0}（commit {1}）" -f $buildId, $shortCommit)

Invoke-Native "tar.exe" @("-czf", $tar, "-C", $stage, ".")
Write-Host ("    {0}（{1:N1} KB）" -f $tar, ((Get-Item $tar).Length / 1KB))

Write-Host "3/5 上传到 ${SshHost}:/tmp ..." -ForegroundColor Cyan
Invoke-Native "scp.exe" @($tar, "${SshHost}:/tmp/xui-site.tar.gz")

$mode = if ($DryRun) { "dry-run" } else { "deploy" }
Write-Host "4/5 远端执行（$mode）..." -ForegroundColor Cyan
# 远端入口读 stdin：把已上传的包喂给 stub，模式由参数决定
Invoke-Native "ssh.exe" @($SshHost, "bash $StubPath $mode < /tmp/xui-site.tar.gz")

if ($DryRun) {
  Write-Host "5/5 演练完成：线上未改动" -ForegroundColor Yellow
  Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item $tar -Force -ErrorAction SilentlyContinue
  return
}

Write-Host "5/5 公网验证 ..." -ForegroundColor Cyan
$publicRoot = (& curl.exe -sS -o NUL -w "%{http_code} %{redirect_url}" --max-time 20 "https://$Domain/")
$publicFollow = (& curl.exe -sSL -o NUL -w "%{http_code} %{url_effective}" --max-time 20 "https://$Domain/")
Write-Host ("  public /           -> {0}" -f $publicRoot)
Write-Host ("  public / 跟随跳转  -> {0}" -f $publicFollow)

# 302 的目标必须是 https + 域名 + /showcase/：绝不能带内网端口（8088 只绑回环）
if ($publicRoot -notmatch '^302\s') { throw "公网 / 未返回 302：$publicRoot" }
if ($publicRoot -match ':8088') { throw "302 里带了内网端口（检查 vhost 的 absolute_redirect off）：$publicRoot" }
if ($publicRoot -notmatch [regex]::Escape("https://$Domain/showcase/")) { throw "302 目标不对：$publicRoot" }
if ($publicFollow -notmatch '^200\s') { throw "公网 /showcase/ 跟随跳转后不是 200：$publicFollow" }

foreach ($path in @("/showcase/", "/css/xui.css", "/js/xui.js", "/locales/zh-CN.json")) {
  $code = (& curl.exe -sS -o NUL -w "%{http_code}" --max-time 20 "https://$Domain$path`?cb=$stamp")
  Write-Host ("  public {0} -> {1}" -f $path, $code)
  if ($code -ne "200") { throw "公网 $path 不是 200：$code" }
}

# 图标族：文件在 ≠ 生效。根 /favicon.ico 靠 vhost 跳转，manifest 靠 default_type。
foreach ($path in @("/showcase/favicon.ico", "/showcase/og.png", "/showcase/apple-touch-icon.png")) {
  $code = (& curl.exe -sS -o NUL -w "%{http_code}" --max-time 20 "https://$Domain$path`?cb=$stamp")
  Write-Host ("  public {0} -> {1}" -f $path, $code)
  if ($code -ne "200") { throw "公网 $path 不是 200：$code" }
}

$faviconRedirect = (& curl.exe -sS -o NUL -w "%{http_code} %{redirect_url}" --max-time 20 "https://$Domain/favicon.ico`?cb=$stamp")
Write-Host ("  public /favicon.ico -> {0}" -f $faviconRedirect)
if ($faviconRedirect -notmatch '^(301|302)\s') { throw "公网 /favicon.ico 未重定向：$faviconRedirect" }

$manifestType = (& curl.exe -sS -o NUL -w "%{content_type}" --max-time 20 "https://$Domain/showcase/manifest.webmanifest`?cb=$stamp")
Write-Host ("  public manifest content-type -> {0}" -f $manifestType)
if ($manifestType -notmatch '^application/manifest\+json') { throw "manifest 的 Content-Type 不对（浏览器会拒收）：$manifestType" }

# 溯源必须指向这次发的版本；CDN/边缘可能短暂滞后，重试几次
# buildId 是页面自动刷新比较的那个字段，commit 用来证明「发的是这次提交」。
$expectedId = $buildId
$served = ""
$servedCommit = ""
for ($i = 1; $i -le 8; $i++) {
  $body = (& curl.exe -sS --max-time 15 "https://$Domain/build.json?n=$i")
  if ($body -match '"buildId"\s*:\s*"([^"]*)"') { $served = $Matches[1] }
  if ($body -match '"commit"\s*:\s*"([0-9a-fA-F]{40})"') { $servedCommit = $Matches[1] }
  if ($served -eq $expectedId -and $servedCommit -eq $fullCommit) { break }
  Write-Host ("  第 {0} 次：线上 buildId「{1}」/ commit「{2}」，2s 后重试…" -f $i, $served, $servedCommit) -ForegroundColor DarkGray
  Start-Sleep -Seconds 2
}
Write-Host ("  public build.json buildId -> {0}" -f $served)
Write-Host ("  public build.json commit  -> {0}" -f $servedCommit)
if ($served -ne $expectedId) { throw "线上 build.json buildId 是「$served」，期望「$expectedId」" }
if ($servedCommit -ne $fullCommit) { throw "线上 build.json commit 是「$servedCommit」，期望「$fullCommit」" }

# 性能口径（2026-12 起）：压缩 / 版本化长缓存 / SW 缓存名。
# 这三点已由 deploy.sh 在本机（127.0.0.1:8088）硬断言过；这里验的是
# 「香港那一跳有没有把头部弄丢」。香港是 proxy_pass，正常应原样透传，
# 所以这里只报警不回滚（公网表现受本仓之外的一层影响，不该让它挡住发布）。
function Get-PublicHeaders([string]$path, [switch]$Gzip) {
  $extra = @()
  if ($Gzip) { $extra += "-H"; $extra += "Accept-Encoding: gzip" }
  $json = (& curl.exe -sS -o NUL -w "%{header_json}" @extra --max-time 20 "https://$Domain$path") | ConvertFrom-Json
  return $json
}

$cssHeaders = Get-PublicHeaders "/css/components.css" -Gzip
$htmlHeaders = Get-PublicHeaders "/showcase/" -Gzip
$publicEnc = [string]$cssHeaders.'content-encoding'
$publicHtmlEnc = [string]$htmlHeaders.'content-encoding'
Write-Host ("  public gzip   css -> {0} / html -> {1}" -f ($(if ($publicEnc) { $publicEnc } else { "未压缩" })), $(if ($publicHtmlEnc) { $publicHtmlEnc } else { "未压缩" }))
if ($publicEnc -ne "gzip" -or $publicHtmlEnc -ne "gzip") {
  Write-Host "  [警告] 公网响应没有 gzip：检查香港入口是否开启/改写了压缩（Content-Encoding 应透传）" -ForegroundColor Yellow
}

$versionedHeaders = Get-PublicHeaders "/css/components.css?v=$stamp"
$plainHeaders = Get-PublicHeaders "/css/components.css"
$versionedCc = [string]$versionedHeaders.'cache-control'
$plainCc = [string]$plainHeaders.'cache-control'
Write-Host ("  public cache  ?v= -> {0} | 无版本 -> {1}" -f $versionedCc, $plainCc)
if ($versionedCc -notmatch 'immutable') {
  Write-Host "  [警告] 带 ?v= 的 css 没有 immutable：检查香港入口是否改写了 Cache-Control" -ForegroundColor Yellow
}
if ($plainCc -notmatch 'no-cache') {
  Write-Host "  [警告] 不带 ?v= 的 css 不是 no-cache：外部直接引 css/xui.css 的项目会被长缓存钉死" -ForegroundColor Yellow
}

$publicPage = (& curl.exe -sS --max-time 20 "https://$Domain/showcase/?cb=$stamp")
$versionedRefs = ([regex]::Matches($publicPage, '\?v=')).Count
Write-Host ("  public 页面带版本号的资源引用 -> {0} 个" -f $versionedRefs)
if ($versionedRefs -lt 7) {
  Write-Host "  [警告] 页面里的 css/js 引用没有带上 ?v=<build-id>（版本化注入没落地）" -ForegroundColor Yellow
}

$swBody = (& curl.exe -sS --max-time 20 "https://$Domain/showcase/sw.js")
if ($swBody -match 'const VERSION = "([^"]*)"') {
  $swId = $Matches[1]
  Write-Host ("  public sw.js BUILD_ID -> {0}" -f $swId)
  if ($swId -eq "__BUILD_ID__" -or $swId -eq "") {
    Write-Host "  [警告] sw.js 里的构建号还是占位符：SW 缓存会跨版本残留" -ForegroundColor Yellow
  }
} else {
  Write-Host "  [警告] 线上 sw.js 里没有 BUILD_ID（Service Worker 缓存名没注入）" -ForegroundColor Yellow
}

Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $tar -Force -ErrorAction SilentlyContinue
Write-Host "完成：https://$Domain/" -ForegroundColor Green
exit 0
