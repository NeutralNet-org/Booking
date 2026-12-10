import fs from 'fs';
import path from 'path';
import { prisma } from '../lib/prisma';
import { sanitizeVenueForPublic } from '../../shared/paymentConfig';

export interface ExportFileEntry {
  filename: string;
  description: string;
  content: string | Buffer;
  omitFromPreview?: boolean;
}

const SENSITIVE_KEY_PATTERN =
  /secret|password|passkey|smtppass|apikey|api_key|privatekey|accesstoken|refreshtoken|webhooksecret|consumersecret|initialadmincredentials|admincredentials/i;

export function sanitizeVenueExportData<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeVenueExportData(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      cleaned[key] = sanitizeVenueExportData(val);
    }
    return cleaned as T;
  }
  return value;
}

function escapeHtmlAttr(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveDistClientDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'dist/client'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

function resolvePublicFile(filename: string): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'public', filename),
    path.resolve(process.cwd(), 'dist/client', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf-8');
  }
  return null;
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
 * Builds a standards-compliant POSIX PKZIP binary Buffer from an array of in-memory files (text or binary).
 */
export function buildZipArchiveBuffer(files: ExportFileEntry[]): Buffer {
  const localHeaders: Buffer[] = [];
  const centralHeaders: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const posixName = file.filename.replace(/\\/g, '/');
    const nameBuf = Buffer.from(posixName, 'utf-8');
    const dataBuf = Buffer.isBuffer(file.content)
      ? file.content
      : Buffer.from(file.content, 'utf-8');
    const crc = crc32(dataBuf);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // Store
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localHeaders.push(localHeader, dataBuf);

    // Central directory header (46 bytes + name)
    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralHeaders.push(centralHeader);
    offset += localHeader.length + dataBuf.length;
  }

  const centralDirectorySize = centralHeaders.reduce((acc, b) => acc + b.length, 0);

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirectorySize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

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

  const upstreamOrigin = (
    process.env.RENDER_EXTERNAL_URL ||
    process.env.PUBLIC_BACKEND_URL ||
    'https://booking-composer.onrender.com'
  ).replace(/\/+$/, '');

  const files: ExportFileEntry[] = [];
  const distDir = resolveDistClientDir();
  let includesCompiledFrontend = false;

  const standalonePayload = JSON.stringify({
    mode: 'booking',
    venueSlug: venue.slug,
    venueName: venue.name,
    currency: venue.currency,
    apiBaseUrl: '/api/v1',
  }).replace(/</g, '\\u003c');

  const safeDescription =
    venue.tagline ||
    venue.description ||
    `Book appointments online at ${venue.name}. Instant scheduling & deposit confirmation.`;

  const headInjection = [
    `<title>${escapeHtmlAttr(venue.name)} | Online Booking</title>`,
    `<meta name="description" content="${escapeHtmlAttr(safeDescription)}" />`,
    `<script>window.__HYBO_STANDALONE__=${standalonePayload};</script>`,
  ].join('\n    ');

  // 1. Real Compiled Single-Venue React Frontend (index.html + assets/*)
  if (distDir) {
    let indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    if (/<title>[\s\S]*?<\/title>/i.test(indexHtml)) {
      indexHtml = indexHtml.replace(/<title>[\s\S]*?<\/title>/i, headInjection);
    } else {
      indexHtml = indexHtml.replace('</head>', `    ${headInjection}\n  </head>`);
    }

    files.push({
      filename: 'index.html',
      description: `Standalone single-venue React entrypoint locked to /v/${venue.slug}`,
      content: indexHtml,
    });

    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        files.push({
          filename: `assets/${entry.name}`,
          description: 'Compiled production frontend asset',
          content: fs.readFileSync(path.join(assetsDir, entry.name)),
          omitFromPreview: true,
        });
      }
    }
    includesCompiledFrontend = true;
  } else {
    files.push({
      filename: 'index.html',
      description: 'Standalone fallback entrypoint',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${headInjection}
</head>
<body style="font-family:system-ui,sans-serif;background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
  <div style="max-width:480px;text-align:center;">
    <h1>${escapeHtmlAttr(venue.name)}</h1>
    <p style="color:#94a3b8;">Compiled frontend assets were not present during export. Run <code>npm run build</code> on the backend host and re-export.</p>
  </div>
</body>
</html>`,
    });
  }

  // 2. Same-Origin cPanel Reverse Proxy (api-proxy.php)
  let apiProxyPhp =
    resolvePublicFile('api-proxy.php') ||
    `<?php\n$UPSTREAM_ORIGIN = '${upstreamOrigin}';\nhttp_response_code(500); echo 'Missing api-proxy.php template';\n`;
  apiProxyPhp = apiProxyPhp.replace(
    /\$UPSTREAM_ORIGIN\s*=\s*'[^']*';/,
    `$UPSTREAM_ORIGIN = '${upstreamOrigin}';`
  );
  files.push({
    filename: 'api-proxy.php',
    description: 'Same-origin cPanel PHP reverse proxy (bypasses ISP *.onrender.com blocks)',
    content: apiProxyPhp,
  });

  // 3. cPanel Apache / LiteSpeed .htaccess
  const htaccess =
    resolvePublicFile('.htaccess') ||
    `<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Preserve JWT Authorization header across cPanel Apache / LiteSpeed / CGI
  RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

  # Same-Origin Reverse Proxy to Render backend
  RewriteRule ^api(/.*)?$ api-proxy.php [QSA,L]
  RewriteRule ^uploads(/.*)?$ api-proxy.php [QSA,L]

  # React Router SPA fallback
  RewriteRule ^index\\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>

<IfModule mod_headers.c>
  Header set X-Content-Type-Options "nosniff"
  Header set X-XSS-Protection "1; mode=block"
</IfModule>
`;
  files.push({
    filename: '.htaccess',
    description: 'cPanel Apache/LiteSpeed proxy & React Router SPA configuration',
    content: htaccess,
  });

  // 4. Vercel Edge Rewrite Configuration
  const vercelConfig = JSON.stringify(
    {
      rewrites: [
        { source: '/api/:path*', destination: `${upstreamOrigin}/api/:path*` },
        { source: '/uploads/:path*', destination: `${upstreamOrigin}/uploads/:path*` },
        { source: '/(.*)', destination: '/index.html' },
      ],
    },
    null,
    2
  );
  files.push({
    filename: 'vercel.json',
    description: 'Vercel Edge rewrite & SPA deployment configuration',
    content: vercelConfig,
  });

  // 5. Working Nginx + Docker + VPS Deployment Configs
  const nginxConf = `# Production Nginx Configuration for ${venue.name} (${venue.slug})
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;
    gzip_min_length 1024;

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location /api/ {
        proxy_pass ${upstreamOrigin}/api/;
        proxy_ssl_server_name on;
        proxy_set_header Host ${new URL(upstreamOrigin).host};
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Origin $scheme://$http_host;
        proxy_read_timeout 65s;
    }

    location /uploads/ {
        proxy_pass ${upstreamOrigin}/uploads/;
        proxy_ssl_server_name on;
        proxy_set_header Host ${new URL(upstreamOrigin).host};
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
`;
  files.push({
    filename: 'nginx.conf',
    description: 'Nginx static & /api/* reverse proxy config',
    content: nginxConf,
  });

  const dockerfile = `# Have Your Business Online™ – Standalone Venue Container (${venue.name})
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
COPY assets /usr/share/nginx/html/assets
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`;
  files.push({
    filename: 'Dockerfile',
    description: 'Production Nginx Alpine container serving the compiled single-venue app',
    content: dockerfile,
  });

  const dockerCompose = `services:
  bwc-${venue.slug}:
    build: .
    container_name: bwc_${venue.slug.replace(/[^a-zA-Z0-9_.-]/g, '_')}
    restart: unless-stopped
    ports:
      - "\${PORT:-8080}:80"
`;
  files.push({
    filename: 'docker-compose.yml',
    description: 'Docker Compose orchestration for standalone venue instance',
    content: dockerCompose,
  });

  const vpsDeployScript = `#!/usr/bin/env bash
# Standalone VPS Deployment Script for ${venue.name} (${venue.slug})
set -euo pipefail
echo "Deploying Have Your Business Online™ Venue: ${venue.name}"
docker compose up -d --build
echo "Live on http://localhost:\${PORT:-8080}"
`;
  files.push({
    filename: 'deploy-vps.sh',
    description: 'VPS Docker deployment helper script',
    content: vpsDeployScript,
  });

  // 6. Sanitized Venue Manifest (ZERO leaked secrets / admin passwords / gateway keys)
  const safeVenue = sanitizeVenueExportData(sanitizeVenueForPublic(venue));
  const venueManifest = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      platform: 'Have Your Business Online™ – Enterprise BWC',
      venue: {
        id: safeVenue.id,
        name: safeVenue.name,
        slug: safeVenue.slug,
        tagline: safeVenue.tagline,
        description: safeVenue.description,
        industryPack: safeVenue.industryPack,
        currency: safeVenue.currency,
        depositType: safeVenue.depositType,
        depositValue: safeVenue.depositValue,
        cancellationWindowHrs: safeVenue.cancellationWindowHrs,
        whatsappPhone: safeVenue.whatsappPhone,
        themeConfig: safeVenue.themeConfig,
        paymentInstructions: safeVenue.paymentInstructions,
      },
      categories: venue.categories,
      services: venue.services,
      staffMembers: venue.staffMembers,
    },
    null,
    2
  );
  files.push({
    filename: 'venue-manifest.json',
    description: 'Sanitized venue catalog, staff schedules & deposit rules snapshot (zero secrets)',
    content: venueManifest,
  });

  const readme = `# ${venue.name} — Standalone Production Booking Deployment

Generated by **Have Your Business Online™ – Enterprise Booking Composer**.
This ZIP contains the **real compiled booking storefront** pre-locked to **${venue.name}** (\`/v/${venue.slug}\`), complete with theme styling, service menu, live slot availability, Paystack/M-Pesa/Stripe/Proof-of-Payment checkout, Brevo emails, \`.ics\` calendar invites, and Venue Admin login (\`/auth\`).

## Option 1: cPanel Shared Hosting (Recommended — 60 Seconds)
1. Open **cPanel → File Manager → \`public_html\`** (or your addon domain folder).
2. Upload this ZIP and click **Extract** (make sure hidden files like \`.htaccess\` are visible/extracted).
3. Visit \`https://your-venue-domain.com/\` — **${venue.name}** loads immediately with zero ISP blocks.
4. Venue Admin Login: \`https://your-venue-domain.com/auth\`

## Option 2: Vercel
\`\`\`bash
npx vercel --prod
\`\`\`

## Option 3: Docker / VPS
\`\`\`bash
docker compose up -d --build
\`\`\`

## Security Notice
All secret payment gateway keys, SMTP passwords, and initial admin vault passwords have been automatically stripped from \`venue-manifest.json\`.
`;
  files.push({
    filename: 'README.md',
    description: 'Step-by-step cPanel, Vercel, and Docker deployment handbook',
    content: readme,
  });

  const zipBuffer = buildZipArchiveBuffer(files);

  return {
    venue,
    files,
    includesCompiledFrontend,
    zipBuffer,
  };
}
