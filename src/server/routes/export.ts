import { Router, Request, Response } from 'express';
import { requireAuth, tenantMiddleware } from '../middleware/auth';
import { generateStandaloneExportBundle } from '../services/exportEngine';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';

export const exportRouter = Router({ mergeParams: true });

// GET /api/v1/venues/:venueId/export/manifest — Preview standalone export files (Dockerfile, docker-compose, VPS, cPanel, Vercel)
exportRouter.get(
  '/export/manifest',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const bundle = await generateStandaloneExportBundle(venueId);

      res.json({
        venueName: bundle.venue.name,
        venueSlug: bundle.venue.slug,
        fileCount: bundle.files.length,
        includesCompiledFrontend: bundle.includesCompiledFrontend,
        zipSizeBytes: bundle.zipBuffer.length,
        files: bundle.files
          .filter((f) => !f.omitFromPreview && typeof f.content === 'string')
          .map((f) => ({
            filename: f.filename,
            description: f.description,
            content: f.content,
          })),
      });
    } catch (err) {
      console.error('Export manifest error:', err);
      res.status(500).json({ error: 'Failed to generate standalone deployment manifest.' });
    }
  }
);

// GET /api/v1/venues/:venueId/export/zip — Download complete standalone venue ZIP archive
exportRouter.get(
  '/export/zip',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const bundle = await generateStandaloneExportBundle(venueId);

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'STANDALONE_ZIP_EXPORTED',
        entityType: 'Venue',
        entityId: venueId,
        metadata: {
          slug: bundle.venue.slug,
          fileCount: bundle.files.length,
          zipSizeBytes: bundle.zipBuffer.length,
        },
        ipAddress: req.ip,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="bwc-standalone-${bundle.venue.slug}.zip"`
      );
      res.send(bundle.zipBuffer);
    } catch (err) {
      console.error('Export ZIP error:', err);
      res.status(500).json({ error: 'Failed to generate standalone ZIP archive.' });
    }
  }
);

// GET /api/v1/venues/:venueId/audit-logs — Security Audit Trail Viewer
exportRouter.get(
  '/audit-logs',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const logs = await prisma.auditLog.findMany({
        where: { venueId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      res.json({ auditLogs: logs });
    } catch (err) {
      console.error('Get audit logs error:', err);
      res.status(500).json({ error: 'Failed to load security audit logs.' });
    }
  }
);
