import express, { Request, Response } from 'express';
import { supabase } from '../config/database.js';

const router = express.Router();

/**
 * @route   POST /api/properties
 * @desc    Create a new property
 * @access  Public (should be private)
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const propertyData = req.body;
        console.log('📝 [Backend] Creating property:', propertyData.title);
        console.log('📦 [Backend] Property Data payload:', JSON.stringify(propertyData, null, 2));
        
        const { data, error } = await supabase
            .from('properties')
            .insert(propertyData)
            .select()
            .single();

        if (error) {
            console.error('❌ [Backend] Supabase insert error:', error.message, error.details, error.hint);
            throw error;
        }
        
        console.log('✅ [Backend] Property created successfully:', data.id);
        res.status(201).json({ success: true, data });
    } catch (error: unknown) {
        const err = error as Error;
        console.error('❌ [Backend] Error in /api/properties POST:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * @route   GET /api/properties
 * @desc    Get all properties (newest first)
 * @access  Public
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const { data, error } = await supabase
            .from('properties')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;
        res.json({ success: true, data: data || [] });
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error fetching all properties:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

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
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error fetching featured properties:', err);
        res.status(500).json({ success: false, error: err.message });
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
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error fetching recommended properties:', err);
        res.status(500).json({ success: false, error: err.message });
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
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error updating property:', err);
        res.status(500).json({ success: false, error: err.message });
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
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error updating property priority:', err);
        res.status(500).json({ success: false, error: err.message });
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
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error updating property boost:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * @route   PATCH /api/properties/:id
 * @desc    Update a property
 * @access  Private
 */
router.patch('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const updates = req.body;

    try {
        const { data, error } = await supabase
            .from('properties')
            .update(updates)
            .eq('id', id)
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
 * @route   DELETE /api/properties/:id
 * @desc    Delete a property
 * @access  Private
 */
router.delete('/:id', async (req: Request, res: Response) => {
    const { id: propertyId } = req.params;

    try {
        const { error } = await supabase
            .from('properties')
            .delete()
            .eq('id', propertyId);

        if (error) throw error;
        res.json({ success: true, message: 'Property deleted successfully' });
    } catch (error: unknown) {
        const err = error as Error;
        console.error('Error deleting property:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

export default router;
