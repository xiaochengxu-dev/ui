<#
  XUI 图标 / 分享卡生成器（仅用 Windows 自带 GDI+，不引入任何依赖）

  视觉源：showcase/favicon.svg。本脚本的几何参数与那份 SVG 严格同构
  （32 网格 / 圆角 7 / X 笔画 3.4 / 圆头 / 强调色 #FF7A45 / 墨色 #0B0C0E），
  改形状请先改 favicon.svg，再回来重跑本脚本，两边就不会漂。

  产物（全部落 showcase/，随发布白名单目录一起上线）：
    favicon.ico           16/32/48 —— 老客户端、书签管理器、/favicon.ico 兜底；
                                     32bpp BMP 帧（不用 PNG-in-ICO：小尺寸 PNG 帧
                                     会被一部分解码器判成坏文件）。
    apple-touch-icon.png  180 满幅 —— iOS / iPadOS 添加到主屏（系统自己切圆角，
                                     所以这里不能带透明角，否则黑边）。
    icon-192.png          192 圆角 —— manifest 普通图标
    icon-512.png          512 圆角 —— manifest 普通图标 / PWA 安装
    icon-maskable-512.png 512 满幅 —— Android 自适应图标（安全区 = 内切 80% 圆，
                                     这版把 X 收在安全区内，任何形状裁切都不缺角）
    og.png                1200x630 —— 社交分享卡（og:image / twitter:image）

  用法：pwsh -File tools/gen-icons.ps1
#>

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$Root = Split-Path -Parent $PSScriptRoot
$Out  = Join-Path $Root "showcase"

$Accent = [System.Drawing.ColorTranslator]::FromHtml("#FF7A45")
$Ink    = [System.Drawing.ColorTranslator]::FromHtml("#0B0C0E")

if (-not (Test-Path $Out)) { throw "找不到输出目录：$Out" }

function New-MarkBitmap {
  param([int]$Size, [switch]$Bleed)

  $bmp = New-Object System.Drawing.Bitmap $Size, $Size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  $s = [single]$Size
  $k = $Size / 32.0
  $brush = New-Object System.Drawing.SolidBrush $Accent

  if ($Bleed) {
    # 满幅：留给系统去裁形状（maskable / apple-touch-icon）
    $g.FillRectangle($brush, 0, 0, $s, $s)
  } else {
    $r = [single](7 * $k)
    $d = $r * 2
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0, 0, $d, $d, 180, 90)
    $path.AddArc($s - $d, 0, $d, $d, 270, 90)
    $path.AddArc($s - $d, $s - $d, $d, $d, 0, 90)
    $path.AddArc(0, $s - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $g.FillPath($brush, $path)
    $path.Dispose()
  }

  # X：与 favicon.svg 的 path 同尺寸，圆头圆角描边
  $pen = New-Object System.Drawing.Pen $Ink, ([single](3.4 * $k))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawLine($pen, [single](10.6 * $k), [single](9.6 * $k), [single](21.4 * $k), [single](22.4 * $k))
  $g.DrawLine($pen, [single](21.4 * $k), [single](9.6 * $k), [single](10.6 * $k), [single](22.4 * $k))

  $pen.Dispose()
  $brush.Dispose()
  $g.Dispose()
  return $bmp
}

function Save-MarkPng {
  param([int]$Size, [string]$Name, [switch]$Bleed)

  $bmp = New-MarkBitmap -Size $Size -Bleed:$Bleed
  $path = Join-Path $Out $Name
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  "  {0,-24} {1,4}x{2,-4} {3,7:N0} B" -f $Name, $Size, $Size, (Get-Item $path).Length
}

function Save-Ico {
  param([int[]]$Sizes, [string]$Name)

  # 帧用 32bpp BMP（BITMAPINFOHEADER + BGRA + AND 掩码），不用 PNG-in-ICO：
  # PNG 帧只有 256x256 那一档被普遍识别，小尺寸塞 PNG 会让一部分老解码器
  # （比如 .NET 的 System.Drawing.Icon）直接抛「范围超过数组结尾」。
  $frames = New-Object System.Collections.Generic.List[object]
  foreach ($size in $Sizes) {
    $bmp = New-MarkBitmap -Size $size
    $rect = New-Object System.Drawing.Rectangle 0, 0, $size, $size
    $locked = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $stride = $locked.Stride
    $rowBytes = $size * 4
    $pixels = New-Object "byte[]" ($stride * $size)
    [System.Runtime.InteropServices.Marshal]::Copy($locked.Scan0, $pixels, 0, $pixels.Length)
    $bmp.UnlockBits($locked)
    $bmp.Dispose()

    # AND 掩码行按 32 位对齐；32bpp + alpha 已经表达透明，掩码全 0 即可
    $maskStride = [int]([Math]::Floor(($size + 31) / 32) * 4)
    $mask = New-Object "byte[]" ($maskStride * $size)

    $ms = New-Object System.IO.MemoryStream
    $fw = New-Object System.IO.BinaryWriter $ms
    # 高度写两倍：XOR 位图 + AND 掩码在 ICO 里是连续存放的
    $fw.Write([UInt32]40)
    $fw.Write([Int32]$size)
    $fw.Write([Int32]($size * 2))
    $fw.Write([UInt16]1)
    $fw.Write([UInt16]32)
    $fw.Write([UInt32]0)
    $fw.Write([UInt32]($rowBytes * $size))
    $fw.Write([Int32]0)
    $fw.Write([Int32]0)
    $fw.Write([UInt32]0)
    $fw.Write([UInt32]0)
    for ($y = $size - 1; $y -ge 0; $y--) { $fw.Write($pixels, $y * $stride, $rowBytes) }
    $fw.Write($mask)
    $fw.Flush()

    $frames.Add([pscustomobject]@{ Size = $size; Bytes = $ms.ToArray() })
    $fw.Dispose()
    $ms.Dispose()
  }

  $path = Join-Path $Out $Name
  $fs = [System.IO.File]::Create($path)
  $bw = New-Object System.IO.BinaryWriter $fs
  $bw.Write([UInt16]0)               # reserved
  $bw.Write([UInt16]1)               # type = icon
  $bw.Write([UInt16]$frames.Count)   # frame count

  $offset = 6 + 16 * $frames.Count
  foreach ($f in $frames) {
    # 256 用 0 表示；本脚本最大 48，直接写尺寸
    $bw.Write([byte]$f.Size)
    $bw.Write([byte]$f.Size)
    $bw.Write([byte]0)               # palette
    $bw.Write([byte]0)               # reserved
    $bw.Write([UInt16]1)             # color planes
    $bw.Write([UInt16]32)            # bits per pixel
    $bw.Write([UInt32]$f.Bytes.Length)
    $bw.Write([UInt32]$offset)
    $offset += $f.Bytes.Length
  }
  foreach ($f in $frames) { $bw.Write($f.Bytes) }

  $bw.Flush()
  $bw.Dispose()
  $fs.Dispose()
  "  {0,-24} {1,-9} {2,7:N0} B" -f $Name, ($Sizes -join "/"), (Get-Item $path).Length
}

function Save-OgCard {
  $W = 1200
  $H = 630
  $bmp = New-Object System.Drawing.Bitmap $W, $H, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  # 背景：左上打光的斜向渐变
  $rect = New-Object System.Drawing.Rectangle 0, 0, $W, $H
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect,
        ([System.Drawing.ColorTranslator]::FromHtml("#181B22")),
        ([System.Drawing.ColorTranslator]::FromHtml("#090A0C")),
        ([single]55)
  $g.FillRectangle($bg, $rect)
  $bg.Dispose()

  # 右上角强调色柔光：12 层低 alpha 同心圆叠加，避免 GDI+ 没有模糊
  $glowCenter = New-Object System.Drawing.PointF 1010, 90
  for ($i = 12; $i -ge 1; $i--) {
    $rad = [single](70 + $i * 46)
    $glow = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(3, 255, 122, 69))
    $g.FillEllipse($glow, [single]($glowCenter.X - $rad), [single]($glowCenter.Y - $rad), [single]($rad * 2), [single]($rad * 2))
    $glow.Dispose()
  }

  # 品牌标记：按 4x 渲染再缩下来，边缘才干净
  $markHi = New-MarkBitmap -Size 384
  $g.DrawImage($markHi, (New-Object System.Drawing.Rectangle 80, 80, 104, 104))
  $markHi.Dispose()

  $white  = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#F3F6FA"))
  $muted  = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#98A3B4"))
  $dim    = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#C3CBD7"))
  $accent = New-Object System.Drawing.SolidBrush $Accent
  $faint  = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#6B7686"))

  $fTitle = New-Object System.Drawing.Font "Segoe UI", 72, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $fSub   = New-Object System.Drawing.Font "Microsoft YaHei UI", 34, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  $fFeat  = New-Object System.Drawing.Font "Microsoft YaHei UI", 27, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  $fUrl   = New-Object System.Drawing.Font "Segoe UI", 26, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $fMeta  = New-Object System.Drawing.Font "Segoe UI", 21, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)

  $g.DrawString("Xiaochengxu Dev UI", $fTitle, $white, (New-Object System.Drawing.PointF 80, 232))
  $g.DrawString("通用高密度桌面 / Web 设计系统 · XUI", $fSub, $muted, (New-Object System.Drawing.PointF 80, 340))
  $g.DrawString("零依赖 · 零构建 · 明暗双主题 · 6 套皮肤 · 4 类软件形态样板", $fFeat, $dim, (New-Object System.Drawing.PointF 80, 424))

  # 皮肤色板：和设计系统的 6 套皮肤对齐（暗色档）
  $skinHex = @("#FF7A45", "#2FB98A", "#3E8EF7", "#9B6BFF", "#F2555A", "#9AA3B5")
  $cx = 1120
  $cy = 440
  for ($i = $skinHex.Count - 1; $i -ge 0; $i--) {
    $c = [System.Drawing.ColorTranslator]::FromHtml($skinHex[$i])
    $b = New-Object System.Drawing.SolidBrush $c
    $g.FillEllipse($b, [single]($cx - 18), [single]($cy - 9), [single]18, [single]18)
    $b.Dispose()
    $cx -= 34
  }

  # 页脚
  $rule = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#23272F")), ([single]1)
  $g.DrawLine($rule, 80, 528, 1120, 528)
  $rule.Dispose()
  $g.DrawString("ui.xiaochengxu.dev", $fUrl, $accent, (New-Object System.Drawing.PointF 80, 552))

  $right = New-Object System.Drawing.StringFormat
  $right.Alignment = [System.Drawing.StringAlignment]::Far
  $g.DrawString("MIT License · v1.0", $fMeta, $faint,
    (New-Object System.Drawing.RectangleF 80, 556, 1040, 30), $right)
  $right.Dispose()

  foreach ($f in @($fTitle, $fSub, $fFeat, $fUrl, $fMeta)) { $f.Dispose() }
  foreach ($b in @($white, $muted, $dim, $accent, $faint)) { $b.Dispose() }
  $g.Dispose()

  $path = Join-Path $Out "og.png"
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  "  {0,-24} {1,-9} {2,7:N0} B" -f "og.png", "${W}x${H}", (Get-Item $path).Length
}

Write-Host ""
Write-Host "生成图标 -> $Out" -ForegroundColor Cyan
Save-Ico -Sizes @(16, 32, 48) -Name "favicon.ico"
Save-MarkPng -Size 180 -Name "apple-touch-icon.png" -Bleed
Save-MarkPng -Size 192 -Name "icon-192.png"
Save-MarkPng -Size 512 -Name "icon-512.png"
Save-MarkPng -Size 512 -Name "icon-maskable-512.png" -Bleed
Save-OgCard
Write-Host ""
Write-Host "完成。形状口径来自 showcase/favicon.svg，改图形请先改 SVG 再重跑。" -ForegroundColor DarkGray
