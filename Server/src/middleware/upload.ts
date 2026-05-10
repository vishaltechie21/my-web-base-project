import multer, { type StorageEngine } from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import { cloudinary } from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req: Request, file: Express.Multer.File) => {
        const folder = (req.body as { folder?: string })?.folder || 'crm_uploads';
        
        // Determine resource type
        const originalName = file.originalname || 'file';
        const nameParts = originalName.split('.');
        const extension = nameParts[nameParts.length - 1]?.toLowerCase();
        let resource_type = 'image';
        
        if (['pdf', 'doc', 'docx'].includes(extension || '')) {
            resource_type = 'raw';
        }

        const baseName = nameParts[0] || 'upload';

        return {
            folder: folder,
            resource_type: resource_type,
            allowed_formats: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
            public_id: `${Date.now()}-${baseName.trim().replace(/\s+/g, '_')}`,
        };
    },
});

export const upload = multer({ 
    storage: storage as unknown as StorageEngine,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
    }
});
