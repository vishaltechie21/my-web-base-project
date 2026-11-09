# Audit: find import statements referencing flat (non-crm/hrms) service duplicates
$root = Split-Path $PSScriptRoot -Parent
$allFiles = Get-ChildItem -Path $root -Recurse -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*node_modules*" -and $_.FullName -notlike "*dist*" -and $_.FullName -notlike "*scripts*" }

$flatServices = Get-ChildItem -Path "$root\services" -File -Include "*.ts" 

Write-Host "=== FLAT SERVICE IMPORTERS (vs services/crm/ and services/hrms/ twins) ==="
foreach ($svc in $flatServices) {
    $stem = [System.IO.Path]::GetFileNameWithoutExtension($svc.Name)
    $crmTwin = Test-Path "$root\services\crm\$($svc.Name)"
    $hrmsTwin = Test-Path "$root\services\hrms\$($svc.Name)"
    
    $hits = Select-String -Path $allFiles -Pattern "from\s+[`"'][^`"']*services/$stem[`"']" |
        Where-Object { $_.Line -notmatch 'services/crm/' -and $_.Line -notmatch 'services/hrms/' -and $_.Line -notmatch 'services/payroll/' }
    
    $twinStatus = ""
    if ($crmTwin) { $twinStatus += "[CRM twin exists] " }
    if ($hrmsTwin) { $twinStatus += "[HRMS twin exists] " }
    
    if ($hits) {
        Write-Host ""
        Write-Host "[$stem] $twinStatus IMPORTED ($($hits.Count) hits):"
        $hits | ForEach-Object { Write-Host "  $($_.Filename):$($_.LineNumber) $($_.Line.Trim())" }
    } else {
        Write-Host "[$stem] $twinStatus no importers (safe)"
    }
}
