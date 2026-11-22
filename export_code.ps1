$Exclude = @("node_modules", ".git", ".firebase", "graphify-out", "*.zip")
$SourceDir = "."
$ZipFile = "Dinewaves-Backend-Export.zip"

Write-Host "Cleaning up old zip files..."
if (Test-Path $ZipFile) { Remove-Item $ZipFile -Force }

Write-Host "Creating zip file (this might take a moment)..."
Get-ChildItem -Path $SourceDir -Exclude $Exclude | Compress-Archive -DestinationPath $ZipFile -Force

Write-Host "Successfully created $ZipFile!"
Write-Host "You can now copy this zip file to your other laptop."
