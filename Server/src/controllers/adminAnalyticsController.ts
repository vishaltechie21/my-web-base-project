import type { Request, Response } from 'express';
import { AdminAnalyticsService } from '../services/adminAnalyticsService.js';

export class AdminAnalyticsController {
  static async getOverview(req: Request, res: Response): Promise<void> {
    try {
      const data = await AdminAnalyticsService.getOverview();
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getOverview:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch analytics overview',
        details: error
      });
    }
  }

  static async getCitiesActivity(req: Request, res: Response): Promise<void> {
    try {
      const data = await AdminAnalyticsService.getCitiesActivity();
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getCitiesActivity:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch cities activity',
        details: error
      });
    }
  }

  static async getTopProperties(req: Request, res: Response): Promise<void> {
    try {
      const data = await AdminAnalyticsService.getTopProperties();
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getTopProperties:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch top properties',
        details: error
      });
    }
  }

  static async getPopularAmenities(req: Request, res: Response): Promise<void> {
    try {
      const data = await AdminAnalyticsService.getPopularAmenities();
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getPopularAmenities:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch popular amenities',
        details: error
      });
    }
  }
}
