import type { Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { runAuthorizationDataMigration } from '../scripts/migrateAuthorizationData.js';
import { runParityValidation } from '../scripts/runParityValidation.js';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';

export class MigrationAdminController {
  static async runDataMigration(req: CustomRequest, res: Response): Promise<void> {
    try {
      if (req.userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Administrator only' });
        return;
      }

      const dryRun = req.query.dryRun === 'true' || req.body?.dryRun === true;
      const result = await runAuthorizationDataMigration({ dryRun });

      res.json({ success: true, data: result });
    } catch (error) {
      console.error('[MigrationAdmin] runDataMigration error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Migration failed',
      });
    }
  }

  static async syncProfiles(req: CustomRequest, res: Response): Promise<void> {
    try {
      if (req.userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Administrator only' });
        return;
      }

      const dryRun = req.query.dryRun === 'true' || req.body?.dryRun === true;
      const result = await UserProvisioningService.syncAllInternalUsers({
        dryRun,
        activateDual: true,
      });

      res.json({ success: true, data: result });
    } catch (error) {
      console.error('[MigrationAdmin] syncProfiles error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Profile sync failed',
      });
    }
  }

  static async runParity(req: CustomRequest, res: Response): Promise<void> {
    try {
      if (req.userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Administrator only' });
        return;
      }

      const organizationId = req.query.organizationId as string | undefined;
      const result = await runParityValidation(
        organizationId ? { organizationId } : {}
      );

      res.json({ success: true, data: result });
    } catch (error) {
      console.error('[MigrationAdmin] runParity error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Parity validation failed',
      });
    }
  }
}
