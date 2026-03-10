import express from 'express';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// POST /api/upload
router.post('/', (req, res) => {
    upload.single('file')(req, res, (err: unknown) => {
        if (err) {
            const error = err as Error;
            console.error('❌ [Multer] File processing error:', error.message);
            return res.status(500).json({ 
                error: 'Multer error', 
                message: error.message 
            });
        }
        
        try {
            if (!req.file) {
                return res.status(400).json({ error: 'No file uploaded' });
            }

            console.log('✅ [Upload] File uploaded successfully to Cloudinary:', req.file.path);

            return res.json({
                message: 'File uploaded successfully',
                url: req.file.path || (req.file as Express.Multer.File & { secure_url?: string }).secure_url,
                details: {
                    filename: req.file.filename,
                    size: req.file.size,
                    mimetype: req.file.mimetype
                }
            });
        } catch (error: unknown) {
            const err = error as Error;
            console.error('❌ [Upload] Route logic error:', err);
            return res.status(500).json({ 
                error: 'Upload failed',
                message: err.message 
            });
        }
    });
});

export default router;
