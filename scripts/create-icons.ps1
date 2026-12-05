Add-Type -AssemblyName System.Drawing
$iconDirectory = Join-Path $PSScriptRoot '../public/icons'
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null
foreach ($size in @(180, 192, 512)) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#0b0c10'))
  $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#b79aff'), ($size * 0.065))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $graphics.DrawLine($pen, ($size*.31), ($size*.72), ($size*.31), ($size*.29))
  $graphics.DrawLine($pen, ($size*.31), ($size*.29), ($size*.58), ($size*.29))
  $graphics.DrawArc($pen, ($size*.45), ($size*.29), ($size*.23), ($size*.23), 270, 180)
  $graphics.DrawLine($pen, ($size*.31), ($size*.52), ($size*.57), ($size*.52))
  $graphics.DrawLine($pen, ($size*.46), ($size*.52), ($size*.69), ($size*.72))
  $bitmap.Save((Join-Path $iconDirectory "icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $pen.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
