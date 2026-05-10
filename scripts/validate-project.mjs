import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const colors = {
    reset: "\x1b[0m",
    bright: "\x1b[1m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    red: "\x1b[31m",
    cyan: "\x1b[36m",
};

function runCommand(command, args, cwd, label) {
    console.log(`\n${colors.bright}${colors.cyan}🚀 Running ${label}...${colors.reset}`);
    const result = spawnSync(command, args, { 
        cwd, 
        stdio: 'inherit',
        shell: true 
    });

    if (result.status !== 0) {
        console.error(`\n${colors.bright}${colors.red}❌ ${label} failed with exit code ${result.status}${colors.reset}`);
        process.exit(1);
    }
    console.log(`${colors.bright}${colors.green}✅ ${label} completed successfully!${colors.reset}`);
}

async function validate() {
    console.log(`${colors.bright}${colors.yellow}🔍 Starting Project Validation...${colors.reset}`);

    // 1. Root Lint
    runCommand('npm', ['run', 'lint'], rootDir, 'Root Lint');

    // 2. Root Build
    runCommand('npm', ['run', 'build'], rootDir, 'Root Build');

    // 3. Backend Build
    const backendDir = path.join(rootDir, 'custom-backend');
    runCommand('npm', ['run', 'build'], backendDir, 'Backend Build');

    console.log(`\n${colors.bright}${colors.green}✨ ALL CHECKS PASSED! Project is stable. ✨${colors.reset}\n`);
}

validate().catch(err => {
    console.error(err);
    process.exit(1);
});
