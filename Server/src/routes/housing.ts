// routes/housing.ts
import { Router } from 'express';
import { housingSyncService } from '../services/housingSyncService.js';

const router = Router();


/**
 * POST /api/housing/sync
 * Manually trigger Housing.com lead sync
 * Optional query param: organizationId - sync for specific organization only
 * demo commit
 */
router.post('/sync', async (req, res) => {
    try {
        const { organizationId } = req.body;

        console.log('🔄 Manual Housing.com sync triggered', organizationId ? `for organization: ${organizationId}` : 'for all organizations');

        const result = await housingSyncService.syncLeads(organizationId);

        if (result.success) {
            res.json({
                success: true,
                message: 'Housing.com sync completed successfully',
                stats: result.stats,
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Housing.com sync failed',
                error: result.error,
                stats: result.stats,
            });
        }
    } catch (error) {
        console.error('❌ Error in housing sync endpoint:', error);
        res.status(500).json({
            success: false,
            message: 'Error triggering Housing.com sync',
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});

/**
 * POST /api/housing/apply-rule
 * Apply an assignment rule to existing unassigned leads
 */
router.post('/apply-rule', async (req, res) => {
    try {
        const { organizationId, ruleId } = req.body;

        if (!organizationId || !ruleId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID and Rule ID are required',
            });
        }

        console.log(`🔄 Applying rule ${ruleId} to unassigned leads for organization ${organizationId}`);

        const result = await housingSyncService.applyRuleToUnassignedLeads(organizationId, ruleId);

        return res.json({
            success: true,
            message: 'Rule application completed',
            stats: result,
        });
    } catch (error) {
        console.error('❌ Error in apply-rule endpoint:', error);
        return res.status(500).json({
            success: false,
            message: 'Error applying rule to unassigned leads',
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});

/**
 * GET /api/housing/status
 * Get current Housing.com sync service status
 */
router.get('/status', (req, res) => {
    try {
        const status = housingSyncService.getStatus();
        res.json({
            success: true,
            status,
        });
    } catch (error) {
        console.error('❌ Error getting housing sync status:', error);
        res.status(500).json({
            success: false,
            message: 'Error getting Housing.com sync status',
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});

export default router;
