import express from 'express';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// POST /api/upload
router.post('/', (req, res) => {
    upload.single('file')(req, res, (err: any) => {
        if (err) {
            console.error('❌ [Multer] File processing error:', err.message);
            return res.status(500).json({ 
                error: 'Multer error', 
                message: err.message 
            });
        }
        
        try {
            if (!req.file) {
                return res.status(400).json({ error: 'No file uploaded' });
            }

            console.log('✅ [Upload] File uploaded successfully to Cloudinary:', req.file.path);

            return res.json({
                message: 'File uploaded successfully',
                url: req.file.path || (req.file as any).secure_url,
                details: {
                    filename: req.file.filename,
                    size: req.file.size,
                    mimetype: req.file.mimetype
                }
            });
        } catch (error: any) {
            console.error('❌ [Upload] Route logic error:', error);
            return res.status(500).json({ 
                error: 'Upload failed',
                message: error.message 
            });
        }
    });
});

export default router;
