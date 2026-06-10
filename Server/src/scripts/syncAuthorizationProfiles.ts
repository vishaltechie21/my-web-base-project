import '../config/env.js';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';

const isMain = process.argv[1]?.includes('syncAuthorizationProfiles');
if (isMain) {
  const dryRun = process.argv.includes('--dry-run');
  UserProvisioningService.syncAllInternalUsers({ dryRun, activateDual: true })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.errors.length > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
