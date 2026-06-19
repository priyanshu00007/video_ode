[void][System.Reflection.Assembly]::LoadWithPartialName("System.Drawing")
$sizes = @(72, 96, 128, 144, 152, 192, 384, 512)
$basePath = "C:\Users\Priyanshu's Victus\Desktop\video_ode\icons"

# Create a bitmap and draw the play icon
foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = "HighQuality"

    # Background gradient - draw twice for simplicity
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, 0)),
        (New-Object System.Drawing.Point($size, $size)),
        [System.Drawing.Color]::FromArgb(37, 99, 235),
        [System.Drawing.Color]::FromArgb(124, 58, 237)
    )
    $g.FillRoundedRectangle($bgBrush, 0, 0, $size, $size, [Math]::Max(6, $size * 0.15))

    # Play triangle
    $playBrush = [System.Drawing.Brushes]::White
    $playPoints = @(
        (New-Object System.Drawing.PointF($size * 0.35, $size * 0.25))
        (New-Object System.Drawing.PointF($size * 0.35, $size * 0.75))
        (New-Object System.Drawing.PointF($size * 0.75, $size * 0.50))
    )
    $g.FillPolygon($playBrush, $playPoints)

    # Shield outline
    $shieldPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60, 255, 255, 255), [Math]::Max(1, $size * 0.02))
    $cx = $size * 0.5; $cy = $size * 0.45
    $sh = $size * 0.6; $sw = $size * 0.55
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc($cx - $sw/2, $cy - $sh/2, $sw, $sh, 180, 90)
    $path.AddArc($cx + $sw/2 - $sw, $cy - $sh/2, $sw, $sh, 270, 90)
    $path.AddLine($cx + $sw/2, $cy - $sh/2 + $sh*0.25, $cx + $sw/2, $cy + $sh*0.2)
    $path.AddLine($cx + $sw/2, $cy + $sh*0.2, $cx, $cy + $sh*0.45)
    $path.AddLine($cx, $cy + $sh*0.45, $cx - $sw/2, $cy + $sh*0.2)
    $path.AddLine($cx - $sw/2, $cy + $sh*0.2, $cx - $sw/2, $cy - $sh/2 + $sh*0.25)
    $g.DrawPath($shieldPen, $path)

    $bmp.Save("$basePath\icon-$size.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Generated icon-$size.png"
}
Write-Host "All icons generated successfully!"
