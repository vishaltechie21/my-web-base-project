import cron from 'node-cron';
import { PayrollEngineService } from '../services/payrollEngineService.js';
import { supabase } from '../config/database.js';

/**
 * Payroll Jobs
 */
export const initializePayrollJobs = () => {
  // Run on the 1st of every month at 2:00 AM
  // 0 2 1 * *
  cron.schedule('0 2 1 * *', async () => {
    console.log('🚀 Starting monthly payroll generation job...');
    
    try {
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      const month = lastMonth.getMonth() + 1;
      const year = lastMonth.getFullYear();

      // Get all active organizations
      const { data: organizations } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'organization');

      if (organizations) {
        for (const org of organizations) {
          console.log(`Generating payroll for Organization: ${org.id} (${month}/${year})`);
          await PayrollEngineService.bulkGeneratePayroll(org.id, month, year);
        }
      }
      
      console.log('✅ Monthly payroll generation completed.');
    } catch (error) {
      console.error('❌ Error in payroll generation job:', error);
    }
  });
};
