import type { Request, Response } from 'express';
import { AdminAnalyticsService } from '../services/adminAnalyticsService.js';

export class AdminAnalyticsController {
  static async getOverview(req: Request, res: Response): Promise<void> {
    console.log('📊 Fetching analytics overview...');
    try {
      const data = await AdminAnalyticsService.getOverview();
      console.log('✅ Overview data fetched successfully');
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
    console.log('📊 Fetching cities activity...');
    try {
      const data = await AdminAnalyticsService.getCitiesActivity();
      console.log('✅ Cities activity fetched successfully');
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
    console.log('📊 Fetching top properties...');
    try {
      const data = await AdminAnalyticsService.getTopProperties();
      console.log('✅ Top properties fetched successfully');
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

  static async getPropertyById(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, error: 'Property ID is required' });
      return;
    }
    console.log(`📊 Fetching property ${id}...`);
    try {
      const data = await AdminAnalyticsService.getPropertyById(id);
      if (!data) {
        res.status(404).json({ success: false, error: 'Property not found' });
        return;
      }
      console.log('✅ Property fetched successfully');
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getPropertyById:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch property details',
        details: error
      });
    }
  }

  static async getPopularAmenities(req: Request, res: Response): Promise<void> {
    console.log('📊 Fetching popular amenities...');
    try {
      const data = await AdminAnalyticsService.getPopularAmenities();
      console.log('✅ Popular amenities fetched successfully');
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

  static async deactivateProperty(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, error: 'Property ID is required' });
      return;
    }
    console.log(`📊 Deactivating property ${id}...`);
    try {
      await AdminAnalyticsService.deactivateProperty(id);
      console.log('✅ Property deactivated successfully');
      res.json({ success: true, message: 'Property deactivated successfully' });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.deactivateProperty:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to deactivate property'
      });
    }
  }

  static async deleteProperty(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, error: 'Property ID is required' });
      return;
    }
    console.log(`📊 Deleting property ${id}...`);
    try {
      await AdminAnalyticsService.deleteProperty(id);
      console.log('✅ Property deleted successfully');
      res.json({ success: true, message: 'Property deleted successfully' });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.deleteProperty:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete property'
      });
    }
  }

  static async getMetricDetails(req: Request, res: Response): Promise<void> {
    const { type } = req.params;
    if (!type) {
      res.status(400).json({ success: false, error: 'Metric type is required' });
      return;
    }
    try {
      const data = await AdminAnalyticsService.getMetricDetails(type);
      res.json({ success: true, data });
    } catch (error) {
      console.error('❌ Error in AdminAnalyticsController.getMetricDetails:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch metric details'
      });
    }
  }
}
