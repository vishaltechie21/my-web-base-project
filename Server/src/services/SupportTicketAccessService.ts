import { HierarchyService } from '../authorization/HierarchyService.js';
import { supabase } from '../config/database.js';

export class SupportTicketAccessService {
  /**
   * Get all users that the current user can create tickets for
   * Includes: parent, grandparent, children, and all descendants
   */
  static async getEligibleTicketRecipients(
    userId: string,
    organizationId: string | null
  ): Promise<string[]> {
    const eligibleUsers = new Set<string>();

    // Get user's own data
    const { data: currentUser, error: userError } = await supabase
      .from('users')
      .select('parent_id, reporting_manager_id, manager_id, organization_id')
      .eq('id', userId)
      .single();

    if (userError || !currentUser) {
      return [];
    }

    const effectiveOrgId = organizationId || currentUser.organization_id;

    // 1. Add parent (direct manager)
    const parentId = currentUser.parent_id || currentUser.reporting_manager_id || currentUser.manager_id;
    if (parentId) {
      eligibleUsers.add(parentId);

      // 2. Add grandparent (parent's parent)
      const { data: parentUser } = await supabase
        .from('users')
        .select('parent_id, reporting_manager_id, manager_id')
        .eq('id', parentId)
        .single();

      if (parentUser) {
        const grandparentId = parentUser.parent_id || parentUser.reporting_manager_id || parentUser.manager_id;
        if (grandparentId) {
          eligibleUsers.add(grandparentId);
        }
      }
    }

    // 3. Add all descendants (children, grandchildren, etc.)

    if (effectiveOrgId) {
      const descendants = await HierarchyService.resolveDataScopeUserIds(effectiveOrgId, userId);
      descendants.forEach(id => eligibleUsers.add(id));
    }

    return Array.from(eligibleUsers);
  }

  /**
   * Check if user can create ticket to specific recipient
   */
  static async canCreateTicketTo(
    fromUserId: string,
    toUserId: string,
    organizationId: string | null
  ): Promise<boolean> {
    const eligibleRecipients = await this.getEligibleTicketRecipients(fromUserId, organizationId);
    return eligibleRecipients.includes(toUserId);
  }

  /**
   * Check if user can view/access a ticket
   * Users can access tickets they created or are assigned to.
   * Organization-level users (role 'organization' or 'administrator') can access any ticket for their organization.
   */
  static async canAccessTicket(
    userId: string,
    ticket: { created_by: string; assigned_to: string; organization_id?: string }
  ): Promise<boolean> {
    if (ticket.created_by === userId || ticket.assigned_to === userId) {
      return true;
    }

    // Fetch user's role and organization
    const { data: user } = await supabase
      .from('users')
      .select('role, organization_id, permissions')
      .eq('id', userId)
      .single();

    if (!user) return false;

    if ((user.role === 'organization' || user.role === 'administrator') && user.organization_id && ticket.organization_id === user.organization_id) {
      return true;
    }

    if (
      Array.isArray(user.permissions) &&
      user.permissions.includes('access_support_tickets') &&
      user.organization_id &&
      ticket.organization_id === user.organization_id
    ) {
      return true;
    }

    return false;
  }
}
