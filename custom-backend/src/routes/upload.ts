import express from 'express';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// POST /api/upload
router.post('/', upload.single('file'), (req: any, res: any) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        res.json({
            message: 'File uploaded successfully',
            url: req.file.path || req.file.secure_url,
            details: {
                filename: req.file.filename,
                size: req.file.size,
                mimetype: req.file.mimetype
            }
        });
    } catch (error: any) {
        console.error('Upload route error:', error);
        res.status(500).json({ 
            error: 'Upload failed',
            message: error.message 
        });
    }
});

export default router;
