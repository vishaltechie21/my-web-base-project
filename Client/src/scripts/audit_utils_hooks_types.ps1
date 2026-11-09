# Audit: for each file in utils/, hooks/, types/ - who imports it and what module does the importer belong to?
$root = Split-Path $PSScriptRoot -Parent
$allFiles = Get-ChildItem -Path $root -Recurse -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*node_modules*" -and $_.FullName -notlike "*dist*" -and $_.FullName -notlike "*scripts*" }

function Get-ImporterModule($importerPath) {
    if ($importerPath -match "pages.crm|components.crm|services.crm|modules.crm") { return "CRM" }
    if ($importerPath -match "pages.hrms|pages.hr|components.hrms|services.hrms|modules.hrms") { return "HRMS" }
    if ($importerPath -match "modules.accounts") { return "ACCOUNTS" }
    if ($importerPath -match "components.layout|app.routes|app.providers|app.layout") { return "APP" }
    return "SHARED"
}

$targets = Get-ChildItem -Path "$root\utils","$root\hooks","$root\types" -Recurse -File -Include "*.ts","*.tsx" |
    Where-Object { $_.FullName -notlike "*payroll*" -and $_.FullName -notlike "*node_modules*" }

Write-Host "=== UTILS / HOOKS / TYPES IMPORTER ANALYSIS ==="
foreach ($file in $targets) {
    $stem = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
    $relDir = $file.DirectoryName -replace [regex]::Escape($root), ""
    
    $hits = Select-String -Path $allFiles -Pattern "from\s+[`"'][^`"']*(utils/$stem|hooks/$stem|types/$stem)[`"']" |
        Where-Object { $_.FullName -ne $file.FullName }
    
    if (-not $hits) {
        Write-Host "[$relDir\$stem] ZERO importers"
        continue
    }
    
    $modules = $hits | ForEach-Object { Get-ImporterModule $_.FullName } | Sort-Object -Unique
    $modStr = $modules -join "+"
    Write-Host "[$relDir\$stem] -> $modStr ($($hits.Count) hits)"
}
