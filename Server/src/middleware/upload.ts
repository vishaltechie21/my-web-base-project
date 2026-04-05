import multer, { type StorageEngine } from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import { cloudinary } from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file: Express.Multer.File) => {
        const folder = req.body.folder || 'crm_uploads';
        
        // Determine resource type
        const extension = file.originalname.split('.').pop()?.toLowerCase();
        let resource_type = 'image';
        
        if (['pdf', 'doc', 'docx'].includes(extension || '')) {
            resource_type = 'raw';
        }

        return {
            folder: folder,
            resource_type: resource_type,
            allowed_formats: ['jpg', 'jpeg', 'png', 'pdf', 'doc', 'docx'],
            public_id: `${Date.now()}-${file.originalname.split('.')[0]}`,
        };
    },
});

export const upload = multer({ 
    storage: storage as unknown as StorageEngine,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
    }
});
