import { v2 as cloudinary } from 'cloudinary';

// Configure Cloudinary using the CLOUDINARY_URL environment variable
if (process.env.CLOUDINARY_URL) {
    // console.log('✅ [Cloudinary] Configuration loaded from environment URL');
    cloudinary.config(true); 
} else {
    // console.log('❌ [Cloudinary] Missing CLOUDINARY_URL in environment');
}

export { cloudinary };
