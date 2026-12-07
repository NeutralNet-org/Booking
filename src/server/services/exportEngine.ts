import { prisma } from '../lib/prisma';

export interface ExportFileEntry {
  filename: string;
  description: string;
  content: string;
}

/**
 * Computes standard IEEE 802.3 CRC-32 checksum for PKZIP archive entries.
 */
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standards-compliant PKZIP binary Buffer from an array of in-memory files.
 */
export function buildZipArchiveBuffer(files: ExportFileEntry[]): Buffer {
  const localHeaders: Buffer[] = [];
  const centralHeaders: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.filename, 'utf-8');
    const dataBuf = Buffer.from(file.content, 'utf-8');
    const crc = crc32(dataBuf);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // Signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0, 6); // Flags
    localHeader.writeUInt16LE(0, 8); // Compression method (0 = Store)
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0, 12); // Mod date
    localHeader.writeUInt32LE(crc, 14); // CRC-32
    localHeader.writeUInt32LE(dataBuf.length, 18); // Compressed size
    localHeader.writeUInt32LE(dataBuf.length, 22); // Uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26); // Filename length
    localHeader.writeUInt16LE(0, 28); // Extra field length
    nameBuf.copy(localHeader, 30);

    localHeaders.push(localHeader, dataBuf);

    // Central directory header (46 bytes + name)
    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0, 8); // Flags
    centralHeader.writeUInt16LE(0, 10); // Compression (0 = Store)
    centralHeader.writeUInt16LE(0, 12); // Mod time
    centralHeader.writeUInt16LE(0, 14); // Mod date
    centralHeader.writeUInt32LE(crc, 16); // CRC-32
    centralHeader.writeUInt32LE(dataBuf.length, 20); // Compressed size
    centralHeader.writeUInt32LE(dataBuf.length, 24); // Uncompressed size
    centralHeader.writeUInt16LE(nameBuf.length, 28); // Filename length
    centralHeader.writeUInt16LE(0, 30); // Extra field length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number
    centralHeader.writeUInt16LE(0, 36); // Internal attributes
    centralHeader.writeUInt32LE(0, 38); // External attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header
    nameBuf.copy(centralHeader, 46);

    centralHeaders.push(centralHeader);
    offset += localHeader.length + dataBuf.length;
  }

  const centralDirectorySize = centralHeaders.reduce((acc, b) => acc + b.length, 0);

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD Signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Central dir start disk
  eocd.writeUInt16LE(files.length, 8); // Entries on disk
  eocd.writeUInt16LE(files.length, 10); // Total entries
  eocd.writeUInt32LE(centralDirectorySize, 12); // Size of central dir
  eocd.writeUInt32LE(offset, 16); // Offset of central dir
  eocd.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localHeaders, ...centralHeaders, eocd]);
}

export async function generateStandaloneExportBundle(venueId: string) {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    include: {
      categories: { orderBy: { sortOrder: 'asc' } },
      services: { where: { isActive: true } },
      staffMembers: { where: { isActive: true } },
    },
  });

  if (!venue) {
    throw new Error('Venue not found for export.');
  }

  const dockerfile = `# Have Your Business Online™ – Standalone Venue Container (${venue.name})
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm install --legacy-peer-deps
COPY . .
RUN npx prisma generate && npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5000
ENV VENUE_SLUG=${venue.slug}
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src
COPY --from=builder /app/prisma ./prisma
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5000/api/v1/health || exit 1
CMD ["npm", "start"]
`;

  const dockerCompose = `version: '3.9'
services:
  bwc-${venue.slug}:
    build: .
    container_name: bwc_${venue.slug.replace(/-/g, '_')}
    restart: unless-stopped
    ports:
      - "5000:5000"
    env_file:
      - .env
    environment:
      - NODE_ENV=production
      - VENUE_SLUG=${venue.slug}
      - CURRENCY=${venue.currency}
`;

  const vpsDeployScript = `#!/usr/bin/env bash
# Standalone VPS Deployment Script (Nginx / Caddy Reverse Proxy) for ${venue.name}
set -euo pipefail

echo "Deploying Have Your Business Online™ Storefront: ${venue.name} (/v/${venue.slug})"
docker compose up -d --build

# Caddyfile automatic HTTPS reverse proxy snippet:
cat << 'EOF' > Caddyfile
${venue.slug}.yourdomain.com {
    encode gzip zstd
    reverse_proxy localhost:5000
}
EOF

# Nginx reverse proxy snippet:
cat << 'EOF' > nginx-${venue.slug}.conf
server {
    listen 80;
    server_name ${venue.slug}.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF
`;

  const cpanelPassenger = `# cPanel Phusion Passenger Configuration for ${venue.name}
PassengerAppRoot "/home/cpaneluser/bwc-${venue.slug}"
PassengerBaseURI "/"
PassengerNodejs "/home/cpaneluser/nodevenv/bwc-${venue.slug}/20/bin/node"
PassengerAppType node
PassengerStartupFile src/server/index.ts
`;

  const vercelConfig = JSON.stringify(
    {
      version: 2,
      name: `bwc-${venue.slug}`,
      builds: [
        { src: 'package.json', use: '@vercel/static-build', config: { distDir: 'dist/client' } },
        { src: 'src/server/app.ts', use: '@vercel/node' },
      ],
      routes: [
        { src: '/api/(.*)', dest: '/src/server/app.ts' },
        { src: '/(.*)', dest: '/dist/client/$1' },
      ],
    },
    null,
    2
  );

  const venueManifest = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      platform: 'Have Your Business Online™ – Enterprise BWC',
      venue: {
        id: venue.id,
        name: venue.name,
        slug: venue.slug,
        tagline: venue.tagline,
        description: venue.description,
        industryPack: venue.industryPack,
        currency: venue.currency,
        depositType: venue.depositType,
        depositValue: venue.depositValue,
        cancellationWindowHrs: venue.cancellationWindowHrs,
        whatsappPhone: venue.whatsappPhone,
        themeConfig: venue.themeConfig,
        paymentInstructions: venue.paymentInstructions,
      },
      categories: venue.categories,
      services: venue.services,
      staffMembers: venue.staffMembers,
    },
    null,
    2
  );

  const files: ExportFileEntry[] = [
    {
      filename: 'Dockerfile',
      description: 'Multi-stage Node 20 Alpine production container',
      content: dockerfile,
    },
    {
      filename: 'docker-compose.yml',
      description: 'Docker Compose orchestration for standalone venue instance',
      content: dockerCompose,
    },
    {
      filename: 'deploy-vps.sh',
      description: 'VPS deployment script generating Caddyfile & Nginx reverse proxy configs',
      content: vpsDeployScript,
    },
    {
      filename: '.htaccess',
      description: 'cPanel Node.js Phusion Passenger configuration',
      content: cpanelPassenger,
    },
    {
      filename: 'vercel.json',
      description: 'Vercel Serverless & Static Edge deployment configuration',
      content: vercelConfig,
    },
    {
      filename: 'venue-manifest.json',
      description: 'Complete standalone venue catalog, staff schedules & deposit rules snapshot',
      content: venueManifest,
    },
  ];

  const zipBuffer = buildZipArchiveBuffer(files);

  return {
    venue,
    files,
    zipBuffer,
  };
}
