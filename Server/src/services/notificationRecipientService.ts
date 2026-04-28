import { supabase } from '../config/database.js';

export class NotificationRecipientService {
  /**
   * Get all Administrators
   */
  static async getAdmins(): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'administrator')
        .eq('is_active', true);

      if (error) throw error;
      return data.map(user => user.id);
    } catch (error) {
      console.error('Error fetching admins:', error);
      return [];
    }
  }

  /**
   * Get Organization user and all its Managers
   */
  static async getOrgAndManagers(organizationId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
        .in('role', ['organization', 'manager'])
        .eq('is_active', true);

      if (error) throw error;
      
      const recipients = new Set<string>([organizationId]);
      if (data) {
        data.forEach(user => recipients.add(user.id));
      }
      
      return Array.from(recipients);
    } catch (error) {
      console.error('Error fetching org and managers:', error);
      return [organizationId]; // Fallback to just the org
    }
  }

  /**
   * Get all stakeholders for a new lead
   * (Admins + Organization + Managers of that Organization)
   */
  static async getNewLeadRecipients(organizationId: string): Promise<string[]> {
    const [admins, orgAndManagers] = await Promise.all([
      this.getAdmins(),
      this.getOrgAndManagers(organizationId)
    ]);

    // Merge and remove duplicates
    const recipients = new Set([...admins, ...orgAndManagers]);
    return Array.from(recipients);
  }

  /**
   * Get stakeholders for an assigned lead
   * (Agent + Parent Manager + Organization)
   */
  static async getLeadAssignmentRecipients(agentId: string, organizationId: string): Promise<string[]> {
    try {
      // Get the agent's manager if any
      const { data: agent, error } = await supabase
        .from('users')
        .select('parent_id')
        .eq('id', agentId)
        .single();

      const recipients = new Set([agentId, organizationId]);
      
      if (!error && agent.parent_id) {
        recipients.add(agent.parent_id);
      }

      return Array.from(recipients);
    } catch (error) {
      console.error('Error fetching lead assignment recipients:', error);
      return [agentId, organizationId];
    }
  }
}
