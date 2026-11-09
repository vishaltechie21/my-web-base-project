import axios from 'axios';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export class UploadService {
  /**
   * Uploads a file to Cloudinary via the CRM backend
   * @param file The file object to upload
   * @param folder Destination folder (e.g. 'profile_images', 'documents')
   * @returns The Cloudinary URL
   */
  static async uploadFile(file: File | Blob, folder: string = 'crm_uploads'): Promise<string> {
    try {
      const formData = new FormData();
      if (!(file instanceof File) && file instanceof Blob) {
        formData.append('file', file, 'upload.jpg');
      } else {
        formData.append('file', file);
      }
      formData.append('folder', folder);

      const authHeaders = getAuthHeaders();
      const { 'Content-Type': _contentType, ...sessionHeaders } = authHeaders;
      const response = await axios.post(`${API_BASE_URL}/api/upload`, formData, {
        headers: {
          ...sessionHeaders,
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data && response.data.url) {
        return response.data.url;
      }

      throw new Error('Upload failed: No URL returned from server');
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        console.error('File upload error:', error.response?.data || error.message);
        throw new Error(error.response?.data?.error || error.message || 'File upload failed');
      }
      console.error('File upload error:', error);
      throw new Error('File upload failed');
    }
  }
}
