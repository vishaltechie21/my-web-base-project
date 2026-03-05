import { v2 as cloudinary } from 'cloudinary';

// Configure Cloudinary using the CLOUDINARY_URL environment variable
if (process.env.CLOUDINARY_URL) {
    cloudinary.config(true); // This will automatically use CLOUDINARY_URL
}

export { cloudinary };
