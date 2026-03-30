import { v2 as cloudinary } from 'cloudinary';

const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';

// Configure Cloudinary using the CLOUDINARY_URL environment variable
if (process.env.CLOUDINARY_URL) {
    if (VERBOSE_SERVER_LOGS) {
        console.log('✅ [Cloudinary] Configuration loaded from environment URL');
    }
    cloudinary.config(true); 
} else {
    if (VERBOSE_SERVER_LOGS) {
        console.log('❌ [Cloudinary] Missing CLOUDINARY_URL in environment');
    }
}

export { cloudinary };
