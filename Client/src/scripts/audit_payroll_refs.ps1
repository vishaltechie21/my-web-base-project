# Audit: find ALL payroll references OUTSIDE payroll files
# (sidebar nav, featurePages, featureDisplayNames, guards, tabs, routes, permissions)
$root = Split-Path $PSScriptRoot -Parent
$allFiles = Get-ChildItem -Path $root -Recurse -Include "*.tsx","*.ts" |
    Where-Object { $_.FullName -notlike "*node_modules*" -and $_.FullName -notlike "*dist*" -and $_.FullName -notlike "*\payroll\*" -and $_.FullName -notlike "*Payroll*" -and $_.Name -notlike "*payroll*" -and $_.Name -notlike "*Payroll*" -and $_.Name -notlike "*payslip*" -and $_.Name -notlike "*Payslip*" -and $_.Name -notlike "*salary*" -and $_.Name -notlike "*Salary*" }

Write-Host "=== PAYROLL REFERENCES OUTSIDE PAYROLL FILES ==="
$keywords = @("payroll","Payroll","MySalary","NativePayroll","EmployeePayroll","payslip","Payslip","SalaryComponent","SalaryCalculator","SalaryAssignment","SalaryStructure","loanService","payrollRun","payrollExport","payrollAdjust","payrollSettings","statutoryConfig")
$pattern = ($keywords | ForEach-Object { [regex]::Escape($_) }) -join "|"

$hits = Select-String -Path $allFiles -Pattern $pattern
$hits | ForEach-Object {
    Write-Host "$($_.Filename):$($_.LineNumber)  $($_.Line.Trim())"
}
Write-Host ""
Write-Host "Total: $($hits.Count) hits in $($hits | Select-Object Filename -Unique | Measure-Object | Select-Object -ExpandProperty Count) files"
