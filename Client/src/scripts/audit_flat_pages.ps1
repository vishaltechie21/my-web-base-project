# Audit: find import statements referencing flat (non-crm) page duplicates
$root = Split-Path $PSScriptRoot -Parent
$allFiles = Get-ChildItem -Path $root -Recurse -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*node_modules*" -and $_.FullName -notlike "*dist*" -and $_.FullName -notlike "*scripts*" }

$flatPatterns = @(
    @{ label="pages/activities/";     regex='from\s+["\x27].*pages/activities/' },
    @{ label="pages/calls/";          regex='from\s+["\x27].*pages/calls/' },
    @{ label="pages/dashboard/";      regex='from\s+["\x27].*pages/dashboard/' },
    @{ label="pages/deals/";          regex='from\s+["\x27].*pages/deals/' },
    @{ label="pages/google-ads/";     regex='from\s+["\x27].*pages/google-ads/' },
    @{ label="pages/integrations/";   regex='from\s+["\x27].*pages/integrations/' },
    @{ label="pages/inventory/";      regex='from\s+["\x27].*pages/inventory/' },
    @{ label="pages/lead_profile/";   regex='from\s+["\x27].*pages/lead_profile/' },
    @{ label="pages/lead-management/";regex='from\s+["\x27].*pages/lead-management/' },
    @{ label="pages/leads/";          regex='from\s+["\x27].*pages/leads/' },
    @{ label="pages/messages/";       regex='from\s+["\x27].*pages/messages/' },
    @{ label="pages/projects/";       regex='from\s+["\x27].*pages/projects/' },
    @{ label="pages/hr/";             regex='from\s+["\x27].*pages/hr/' },
    @{ label="pages/performance/";    regex='from\s+["\x27].*pages/performance/' }
)

Write-Host "=== FLAT PAGE IMPORTERS (excluding pages/crm/ hits) ==="
foreach ($pat in $flatPatterns) {
    $hits = Select-String -Path $allFiles -Pattern $pat.regex |
        Where-Object { $_.Line -notmatch 'pages/crm/' -and $_.Line -notmatch 'pages/hrms/' }
    if ($hits) {
        Write-Host ""
        Write-Host "[$($pat.label)] -- $($hits.Count) hits:"
        $hits | ForEach-Object { Write-Host "  $($_.RelativePath($root)):$($_.LineNumber)  $($_.Line.Trim())" }
    } else {
        Write-Host "[$($pat.label)] -- 0 hits (safe to delete flat copy)"
    }
}
