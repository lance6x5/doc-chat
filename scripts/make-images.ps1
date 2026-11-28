# Renders Folio's PNG icons and the Open Graph image with System.Drawing
# (Windows PowerShell 5.1). Geometry matches public/mark.svg (64x64 grid).
#   powershell -ExecutionPolicy Bypass -File scripts/make-images.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$pub = Join-Path $root 'public'

function C([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }

function RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function BgBrush([float]$x, [float]$y, [float]$w, [float]$h) {
  New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.RectangleF $x, $y, $w, $h), (C '#a8394d'), (C '#4f1520'), 45
}

# Open book (two pages), text lines and a gold bookmark, in the 64-grid.
function DrawGlyph($g) {
  $paper = New-Object System.Drawing.SolidBrush (C '#fdf6ea')
  $l = New-Object System.Drawing.Drawing2D.GraphicsPath
  $l.AddBezier(10, 18, 18, 15, 26, 15, 31, 19)
  $l.AddLine(31, 19, 31, 50)
  $l.AddBezier(31, 50, 26, 46.5, 18, 46.5, 10, 49)
  $l.CloseFigure()
  $g.FillPath($paper, $l)
  $r = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r.AddBezier(54, 18, 46, 15, 38, 15, 33, 19)
  $r.AddLine(33, 19, 33, 50)
  $r.AddBezier(33, 50, 38, 46.5, 46, 46.5, 54, 49)
  $r.CloseFigure()
  $g.FillPath($paper, $r)
  $pen = New-Object System.Drawing.Pen (C '#8b2635'), 2.2
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  foreach ($y in 25.5, 30.5, 35.5) { $g.DrawLine($pen, 15, $y, 26, $y) }
  $g.DrawLine($pen, 15, 40.5, 22, 40.5)
  $g.DrawLine($pen, 37.5, 25.5, 42.5, 25.5)
  $g.DrawLine($pen, 37.5, 30.5, 42.5, 30.5)
  $g.DrawLine($pen, 37.5, 37.5, 48.5, 37.5)
  $g.DrawLine($pen, 37.5, 42.5, 44.5, 42.5)
  $rib = New-Object System.Drawing.Drawing2D.GraphicsPath
  $rib.AddPolygon([System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF 45, 14), (New-Object System.Drawing.PointF 51, 14),
    (New-Object System.Drawing.PointF 51, 34), (New-Object System.Drawing.PointF 48, 30.8),
    (New-Object System.Drawing.PointF 45, 34)))
  $g.FillPath((New-Object System.Drawing.SolidBrush (C '#f2b33d')), $rib)
}

function NewCanvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  return @($bmp, $g)
}

function Icon([int]$size, [string]$file, [bool]$fullBleed, [float]$glyphScale) {
  $bmp, $g = NewCanvas $size $size
  $s = $size / 64.0
  $g.ScaleTransform($s, $s)
  if ($fullBleed) { $g.FillRectangle((BgBrush 0 0 64 64), 0, 0, 64, 64) }
  else { $g.FillPath((BgBrush 0 0 64 64), (RoundRect 0 0 64 64 14)) }
  $g.TranslateTransform(32, 32)
  $g.ScaleTransform($glyphScale, $glyphScale)
  $g.TranslateTransform(-32, -32)
  DrawGlyph $g
  $bmp.Save((Join-Path $pub $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

Icon 192 'icon-192.png' $false 1.0
Icon 512 'icon-512.png' $false 1.0
Icon 512 'icon-maskable-512.png' $true 0.72
Icon 180 'apple-touch-icon.png' $true 0.85

# Open Graph image 1200x630
$bmp, $g = NewCanvas 1200 630
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 1200, 630), (C '#1a0f10'), (C '#4a1621'), 30
$g.FillRectangle($bg, 0, 0, 1200, 630)
$state = $g.Save()
$g.TranslateTransform(80, 80)
$g.ScaleTransform(2.4, 2.4)
$g.FillPath((BgBrush 0 0 64 64), (RoundRect 0 0 64 64 14))
DrawGlyph $g
$g.Restore($state)
$cream = New-Object System.Drawing.SolidBrush (C '#fbefe6')
$rose = New-Object System.Drawing.SolidBrush (C '#f6c0c7')
$gold = New-Object System.Drawing.SolidBrush (C '#f2b33d')
$soft = New-Object System.Drawing.SolidBrush (C '#d9c3bd')
$fBrand = New-Object System.Drawing.Font 'Georgia', 92, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fTitle = New-Object System.Drawing.Font 'Segoe UI', 56, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fSub = New-Object System.Drawing.Font 'Segoe UI', 32, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Folio', $fBrand, $rose, 262, 108)
$g.DrawString('Ask your documents. Privately.', $fTitle, $cream, 80, 300)
$g.DrawString('Search and chat with PDFs, Word, Markdown and text files', $fSub, $soft, 82, 382)
$g.DrawString('in your browser. No upload, no account, cited answers.', $fSub, $soft, 82, 426)
$g.DrawString('Learn how RAG works: see every step of the pipeline', $fSub, $gold, 82, 486)
$g.DrawString('lance6x5.github.io/doc-chat', $fSub, $rose, 82, 550)
$bmp.Save((Join-Path $pub 'og-image.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
