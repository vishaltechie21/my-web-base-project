# Audit: find import statements referencing flat (non-crm) component duplicates
$root = Split-Path $PSScriptRoot -Parent
$allFiles = Get-ChildItem -Path $root -Recurse -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*node_modules*" -and $_.FullName -notlike "*dist*" -and $_.FullName -notlike "*scripts*" }

# flat component files (not under components/crm/)
$flatCompFiles = Get-ChildItem -Path "$root\components" -File -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*\crm\*" -and $_.FullName -notlike "*\hrms\*" -and $_.FullName -notlike "*\layout\*" -and $_.FullName -notlike "*\ui\*" -and $_.FullName -notlike "*\organizations\*" -and $_.FullName -notlike "*\team\*" -and $_.FullName -notlike "*\modals\*" }

Write-Host "=== FLAT COMPONENT IMPORTERS ==="
foreach ($file in $flatCompFiles) {
    $stem = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
    $hits = Select-String -Path $allFiles -Pattern "from\s+[`"'][^`"']*components/$stem[`"']" |
        Where-Object { $_.FullName -ne $file.FullName }
    $hitsFlat = $hits | Where-Object { $_.Line -notmatch 'components/crm/' }
    if ($hitsFlat) {
        Write-Host "[$stem] IMPORTED ($($hitsFlat.Count) hits):"
        $hitsFlat | ForEach-Object { Write-Host "  $($_.Filename):$($_.LineNumber) $($_.Line.Trim())" }
    } else {
        Write-Host "[$stem] no external importers"
    }
}
