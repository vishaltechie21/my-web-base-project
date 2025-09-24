# Setup script for pre-commit hooks
# This script configures the appropriate pre-commit hook for your system

Write-Host "🚀 Setting up pre-commit hooks for RushClick CRM..." -ForegroundColor Cyan

# Check if we're in a git repository
if (-not (Test-Path ".git")) {
    Write-Host "❌ This is not a git repository. Please run 'git init' first." -ForegroundColor Red
    exit 1
}

# Create hooks directory if it doesn't exist
if (-not (Test-Path ".git/hooks")) {
    New-Item -ItemType Directory -Path ".git/hooks" -Force | Out-Null
}

# Determine which hook to use based on system
$isWindows = $env:OS -eq "Windows_NT"
$isPowerShell = $PSVersionTable.PSVersion.Major -ge 5

if ($isWindows -and $isPowerShell) {
    Write-Host "✅ Detected Windows with PowerShell. Setting up PowerShell pre-commit hook..." -ForegroundColor Green
    
    # Ensure destination directory exists
    if (-not (Test-Path ".git/hooks")) { New-Item -ItemType Directory -Path ".git/hooks" -Force | Out-Null }

    # Copy versioned hook templates from repo into .git/hooks
    $templatePs1 = Join-Path $PSScriptRoot "scripts/git-hooks/pre-commit.ps1"
    $templateSh = Join-Path $PSScriptRoot "scripts/git-hooks/pre-commit"
    if (Test-Path $templatePs1) {
        Copy-Item $templatePs1 ".git/hooks/pre-commit.ps1" -Force
    }
    if (Test-Path $templateSh) {
        Copy-Item $templateSh ".git/hooks/pre-commit" -Force
    }
    
    # Set execution policy for current user if needed
    $executionPolicy = Get-ExecutionPolicy -Scope CurrentUser
    if ($executionPolicy -eq "Restricted") {
        Write-Host "⚠️  Setting execution policy to allow script execution..." -ForegroundColor Yellow
        Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
    }
    
    Write-Host "✅ PowerShell pre-commit hook installed successfully!" -ForegroundColor Green
} else {
    Write-Host "✅ Setting up bash pre-commit hook..." -ForegroundColor Green
    
    # Make the bash script executable (this might not work on Windows but that's okay)
    try {
        & icacls ".git\hooks\pre-commit" /grant Everyone:F | Out-Null
    } catch {
        Write-Host "⚠️  Could not set permissions for bash script. You may need to run this manually." -ForegroundColor Yellow
    }
    
    Write-Host "✅ Bash pre-commit hook installed successfully!" -ForegroundColor Green
}

Write-Host ""
Write-Host "🎉 Pre-commit hook setup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "The hook will now run automatically before each commit and check for:" -ForegroundColor Cyan
Write-Host "  • TypeScript compilation errors" -ForegroundColor White
Write-Host "  • ESLint violations" -ForegroundColor White
Write-Host "  • Console.log statements (with warning)" -ForegroundColor White
Write-Host "  • TODO/FIXME comments (with warning)" -ForegroundColor White
Write-Host "  • Debugger statements (blocking)" -ForegroundColor White
Write-Host "  • Large files (warning)" -ForegroundColor White
Write-Host ""
Write-Host "To test the hook, try making a commit with some code changes." -ForegroundColor Cyan
Write-Host "To disable the hook temporarily, rename .git/hooks/pre-commit to .git/hooks/pre-commit.disabled" -ForegroundColor Yellow
