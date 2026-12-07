import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || '',
  api_key: process.env.CLOUDINARY_API_KEY || '',
  api_secret: process.env.CLOUDINARY_API_SECRET || '',
  secure: true,
});

export interface UploadResult {
  url: string;
  publicId: string;
  provider: 'cloudinary' | 'local';
  format: string;
}

export async function uploadBufferToCloudinary(
  buffer: Buffer,
  filename: string,
  subFolder = 'general'
): Promise<UploadResult> {
  const baseFolder = process.env.CLOUDINARY_FOLDER || 'haveyourbusinessonline_bookings';
  const folder = `${baseFolder}/${subFolder}`;

  try {
    const result = await new Promise<{
      secure_url: string;
      public_id: string;
      format: string;
    }>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'auto',
          transformation: [{ fetch_format: 'auto', quality: 'auto' }],
        },
        (error, res) => {
          if (error || !res) {
            return reject(error || new Error('Empty Cloudinary upload response'));
          }
          resolve({
            secure_url: res.secure_url,
            public_id: res.public_id,
            format: res.format || 'webp',
          });
        }
      );
      uploadStream.end(buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      provider: 'cloudinary',
      format: result.format,
    };
  } catch (err) {
    // Local disk fallback as required by architecture specification
    const uploadsDir = path.resolve(process.cwd(), 'uploads', subFolder);
    fs.mkdirSync(uploadsDir, { recursive: true });
    const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const filePath = path.join(uploadsDir, safeName);
    fs.writeFileSync(filePath, buffer);
    const baseUrl = process.env.WEBHOOK_BASE_URL || 'http://localhost:5000';
    return {
      url: `${baseUrl}/uploads/${subFolder}/${safeName}`,
      publicId: `local/${subFolder}/${safeName}`,
      provider: 'local',
      format: path.extname(safeName).replace('.', '') || 'png',
    };
  }
}
