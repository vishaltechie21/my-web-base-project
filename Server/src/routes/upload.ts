import express from 'express';
import { upload } from '../middleware/upload.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';
import type { Request, Response } from 'express';

const router = express.Router();

router.use(extractUserFromHeaders);

// POST /api/upload
router.post('/', authz.upload.file, (req, res) => {
    const singleUpload = upload.single('file') as unknown as (req: Request, res: Response, next: (err?: unknown) => void) => void;
    singleUpload(req, res, (err: unknown) => {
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
