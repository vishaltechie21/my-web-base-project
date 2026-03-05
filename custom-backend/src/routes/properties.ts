import express, { Request, Response } from 'express';
import { supabase } from '../config/database.js';

const router = express.Router();

/**
 * @route   GET /api/properties/featured
 * @desc    Get featured properties ranked by score
 * @access  Public
 */
router.get('/featured', async (req: Request, res: Response) => {
    try {
        const { data, error } = await supabase
            .from('properties')
            .select('*')
            .or('featured_expiry.is.null,featured_expiry.gt.now()')
            .order('is_featured', { ascending: false })
            .order('featured_priority', { ascending: false });

        if (error) throw error;
        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching featured properties:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   GET /api/properties/recommended
 * @desc    Get recommended properties (newest or top viewed)
 * @access  Public
 */
router.get('/recommended', async (req: Request, res: Response) => {
    try {
        const { data, error } = await supabase
            .from('properties')
            .select('*')
            .eq('status', 'available')
            .order('created_at', { ascending: false })
            .limit(10);

        if (error) throw error;
        res.json({ success: true, data: data || [] });
    } catch (error: any) {
        console.error('Error fetching recommended properties:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   PATCH /api/properties/:id
 * @desc    Update property details (for admin)
 * @access  Private (Admin)
 */
router.patch('/:id', async (req: Request, res: Response) => {
    const { id: propertyId } = req.params;
    const updateData = req.body;

    try {
        const { data, error } = await supabase
            .from('properties')
            .update(updateData)
            .eq('id', propertyId)
            .select()
            .single();

        if (error) throw error;
        res.json({ success: true, data });
    } catch (error: any) {
        console.error('Error updating property:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   PATCH /api/properties/:id/priority
 * @desc    Update featured priority
 * @access  Private (Admin)
 */
router.patch('/:id/priority', async (req: Request, res: Response) => {
    const { id: propertyId } = req.params;
    const { priority } = req.body;

    try {
        const { data, error } = await supabase
            .from('properties')
            .update({ featured_priority: priority })
            .eq('id', propertyId)
            .select()
            .single();

        if (error) throw error;
        res.json({ success: true, data });
    } catch (error: any) {
        console.error('Error updating property priority:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   PATCH /api/properties/:id/boost
 * @desc    Update admin boost
 * @access  Private (Admin)
 */
router.patch('/:id/boost', async (req: Request, res: Response) => {
    const { id: propertyId } = req.params;
    const { boost } = req.body;

    try {
        const { data, error } = await supabase
            .from('properties')
            .update({ admin_boost: boost })
            .eq('id', propertyId)
            .select()
            .single();

        if (error) throw error;
        res.json({ success: true, data });
    } catch (error: any) {
        console.error('Error updating property boost:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
