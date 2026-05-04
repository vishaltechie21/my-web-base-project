import { Platform } from 'react-native';

let API_URL = process.env.EXPO_PUBLIC_API_URL ;

// Fix for Web: If we are on localhost, use localhost for API as well to avoid CORS/Private Network issues
if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    API_URL = 'http://localhost:3002';
}

export class UploadService {
    /**
     * Uploads a file to Cloudinary via the custom backend
     * @param uri The local URI of the file from image-picker
     * @param folder Optional folder name (default: 'crm_uploads')
     * @returns The Cloudinary URL of the uploaded file
     */
    static async uploadFile(uri: string, folder: string = 'crm_uploads'): Promise<string> {
        try {
            console.log('[Upload] Starting upload for:', uri);
            console.log('[Upload] Using API_URL:', API_URL);
            
            const formData = new FormData();
            
            const rawFilename = uri.split('/').pop() || 'upload.jpg';
            const match = /\.(\w+)$/.exec(rawFilename);
            const extension = match ? match[1] : 'jpg';
            const filename = match ? rawFilename : `${rawFilename}.${extension}`;
            const type = match ? `image/${match[1]}` : `image/jpeg`;

            formData.append('folder', folder);

            if (Platform.OS === 'web') {
                const response = await fetch(uri);
                const blob = await response.blob();
                formData.append('file', blob, filename);
            } else {
                // For Android/iOS React Native
                // @ts-ignore
                formData.append('file', {
                    uri: Platform.OS === 'android' ? uri : uri.replace('file://', ''),
                    name: filename,
                    type: type || 'image/jpeg'
                });
            }

            const response = await fetch(`${API_URL}/api/upload`, {
                method: 'POST',
                body: formData,
                headers: {
                    'Accept': 'application/json',
                    'ngrok-skip-browser-warning': 'true',
                },
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || `Upload failed with status ${response.status}`);
            }

            const data = await response.json();
            if (data && data.url) {
                console.log('[Upload] Success:', data.url);
                return data.url;
            }

            throw new Error('Upload failed: No URL returned from server');
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'File upload failed';
            console.error('[Upload] Error:', errorMessage);
            throw new Error(errorMessage);
        }
    }
}
