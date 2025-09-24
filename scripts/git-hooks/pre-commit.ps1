# Pre-commit hook for RushClick CRM (PowerShell version)
# This script prevents commits if there are any linting errors or validation issues

Write-Host "🔍 Running pre-commit checks..." -ForegroundColor Cyan

# Check if node_modules exists
if (-not (Test-Path "node_modules")) {
    Write-Host "❌ node_modules not found. Please run 'npm install' first." -ForegroundColor Red
    exit 1
}
Write-Host "✅ Dependencies are installed" -ForegroundColor Green

Write-Host ""
Write-Host "🔧 Running TypeScript compilation check..." -ForegroundColor Cyan
$buildResult = & npm run build 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ TypeScript compilation failed!" -ForegroundColor Red
    Write-Host "Please fix TypeScript errors before committing:"
    Write-Host $buildResult
    exit 1
}
Write-Host "✅ TypeScript compilation passed" -ForegroundColor Green

Write-Host ""
Write-Host "🧹 Running ESLint checks..." -ForegroundColor Cyan
$lintResult = & npm run lint 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ ESLint found issues in your code!" -ForegroundColor Red
    Write-Host "Please fix the following linting errors:"
    Write-Host $lintResult
    exit 1
}
Write-Host "✅ ESLint checks passed" -ForegroundColor Green

Write-Host ""
Write-Host "🔍 Checking for console.log statements..." -ForegroundColor Cyan
$consoleLogs = Get-ChildItem -Path "src" -Include "*.ts", "*.tsx" -Recurse | Select-String "console\.log"
if ($consoleLogs) {
    Write-Host "WARNING: Found $($consoleLogs.Count) console.log statement(s). Consider removing them before committing:" -ForegroundColor Yellow
    $consoleLogs | ForEach-Object { Write-Host "  $($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }
    Write-Host ""
    $continue = Read-Host "Do you want to continue with the commit? (y/N)"
    if ($continue -notmatch "^[Yy]$") {
        Write-Host "❌ Commit cancelled due to console.log statements" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "🔍 Checking for TODO/FIXME comments..." -ForegroundColor Cyan
$todoComments = Get-ChildItem -Path "src" -Include "*.ts", "*.tsx" -Recurse | Select-String "TODO|FIXME|HACK"
if ($todoComments) {
    Write-Host "⚠️  Found $($todoComments.Count) TODO/FIXME/HACK comment(s):" -ForegroundColor Yellow
    $todoComments | ForEach-Object { Write-Host "  $($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }
    Write-Host ""
    $continue = Read-Host "Do you want to continue with the commit? (y/N)"
    if ($continue -notmatch "^[Yy]$") {
        Write-Host "❌ Commit cancelled due to TODO/FIXME comments" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "🔍 Checking for debugger statements..." -ForegroundColor Cyan
$debuggerStatements = Get-ChildItem -Path "src" -Include "*.ts", "*.tsx" -Recurse | Select-String "debugger"
if ($debuggerStatements) {
    Write-Host "ERROR: Found $($debuggerStatements.Count) debugger statement(s). Please remove them before committing:" -ForegroundColor Red
    $debuggerStatements | ForEach-Object { Write-Host "  $($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }
    exit 1
}
Write-Host "✅ No debugger statements found" -ForegroundColor Green

Write-Host ""
Write-Host "🔍 Checking file sizes..." -ForegroundColor Cyan
$largeFiles = Get-ChildItem -Path "src" -Include "*.ts", "*.tsx" -Recurse | Where-Object { (Get-Content $_.FullName | Measure-Object -Line).Lines -gt 300 }
if ($largeFiles) {
    Write-Host "⚠️  Found files larger than 300 lines. Consider breaking them into smaller components:" -ForegroundColor Yellow
    $largeFiles | ForEach-Object { 
        $lineCount = (Get-Content $_.FullName | Measure-Object -Line).Lines
        Write-Host "  $($_.Name) ($lineCount lines)" 
    }
}

Write-Host ""
Write-Host "✅ All pre-commit checks passed! 🎉" -ForegroundColor Green
Write-Host "Proceeding with commit..."
exit 0


