import { Request, Response } from "express";
import { supabase } from "../config/database.js";

export class WebsiteLeadController {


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
