import { Router, Request, Response } from 'express';
import multer from 'multer';
import { uploadBufferToCloudinary } from '../lib/cloudinary';
import { optionalAuth } from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';

export const uploadRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
});

uploadRouter.post(
  '/',
  optionalAuth,
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const folder = (req.body?.folder as string) || 'assets';
      let buffer: Buffer | null = null;
      let originalName = 'upload.png';

      if (req.file && req.file.buffer) {
        buffer = req.file.buffer;
        originalName = req.file.originalname || originalName;
      } else if (req.body?.base64Data && typeof req.body.base64Data === 'string') {
        const cleaned = req.body.base64Data.replace(/^data:[^;]+;base64,/, '');
        buffer = Buffer.from(cleaned, 'base64');
        originalName = (req.body.filename as string) || 'receipt.png';
      }

      if (!buffer || buffer.length === 0) {
        res.status(400).json({ error: 'No file buffer or base64Data provided for upload.' });
        return;
      }

      const result = await uploadBufferToCloudinary(buffer, originalName, folder);

      await recordAuditLog({
        userId: req.user?.userId || null,
        action: 'ASSET_UPLOADED',
        entityType: 'MediaAsset',
        entityId: result.publicId,
        metadata: {
          url: result.url,
          provider: result.provider,
          folder,
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        asset: result,
      });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to upload media asset.' });
    }
  }
);
