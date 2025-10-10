import { Request, Response } from "express";
import { supabase } from "../config/database.js";

export class WebsiteLeadController {

  /**
   * Create website lead using organization token
   */
  static async createWebsiteLeadByToken(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const {
        name,
        phone,
        email,
        subject,
        message,
        areaInYards,
        location,
        lead_source,
      } = req.body;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      const id =
        lead_source +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      console.log("📥 Website lead payload:", req.body);
      console.log("🏢 Organization:", organization.name);

      const { data, error } = await supabase
        .from("leads")
        .insert({
          id: id,
          full_name: name,
          phone,
          email,
          subject,
          message,
          area_in_yards: areaInYards,
          location: location,
          lead_source: lead_source ?? 'Website',
          organization_id: organization.id, // Use the organization's super admin ID
          assigned_to: null,
        })
        .select()
        .single();

      if (error) {
        console.error("❌ Supabase insert error:", error);
        res.status(500).json({ error: error.message });
        return;
      }

      res.json(data);
    } catch (err: any) {
      console.error("💥 createWebsiteLeadByToken unexpected error:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  }

  static async createWebsiteLead(req: Request, res: Response): Promise<void> {
    try {
      const {
        name,
        phone,
        email,
        subject,
        message,
        areaInYards,
        location,
        lead_source,
      } = req.body;

      const id =
        lead_source +
        "_" +
        Date.now() +
        "_" +
        Math.random().toString(36).substring(2, 11);

      console.log("📥 Website lead payload:", req.body);

      const { data, error } = await supabase
        .from("leads")
        .insert({
          id: id,
          full_name: name,
          phone,
          email,
          subject,
          message,
          area_in_yards: areaInYards,
          location: location,
          lead_source: lead_source ?? 'Website',
          organization_id: req.body.organization_id || null,
          assigned_to: null,
        })
        .select()
        .single();

      if (error) {
        console.error("❌ Supabase insert error:", error);
        res.status(500).json({ error: error.message });
        return;
      }

      res.json(data);
    } catch (err: any) {
      console.error("💥 createWebsiteLead unexpected error:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  }
}
