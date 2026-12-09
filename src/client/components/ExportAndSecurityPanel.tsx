import React, { useState, useEffect } from 'react';
import {
  Download,
  FileCode,
  ShieldCheck,
  Terminal,
  Copy,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import { API_BASE, apiFetch } from '../lib/api';

interface ExportFileItem {
  filename: string;
  description: string;
  content: string;
}

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

interface Props {
  venueId: string;
  venueSlug: string;
}

export const ExportAndSecurityPanel: React.FC<Props> = ({ venueId, venueSlug }) => {
  const [files, setFiles] = useState<ExportFileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<ExportFileItem | null>(null);
  const [zipSizeBytes, setZipSizeBytes] = useState<number>(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<{ files: ExportFileItem[]; zipSizeBytes: number }>(
        `/venues/${venueId}/export/manifest`
      ),
      apiFetch<{ auditLogs: AuditLogEntry[] }>(`/venues/${venueId}/audit-logs`),
    ])
      .then(([manifestRes, auditRes]) => {
        setFiles(manifestRes.files);
        setZipSizeBytes(manifestRes.zipSizeBytes);
        if (manifestRes.files.length > 0) {
          setSelectedFile(manifestRes.files[0]);
        }
        setAuditLogs(auditRes.auditLogs);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [venueId]);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const token = localStorage.getItem('bwc_token');
      const res = await fetch(`${API_BASE}/venues/${venueId}/export/zip`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('ZIP export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bwc-standalone-${venueSlug}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyContent = () => {
    if (!selectedFile) return;
    void navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Standalone Deployment Export Engine */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-brand-400" />
              Standalone Deployment Export Engine
            </h3>
            <p className="text-xs text-slate-400">
              Generate self-contained Docker, Nginx/Caddy VPS, cPanel Passenger, and Vercel
              serverless bundles ({Math.round(zipSizeBytes / 1024)} KB ZIP).
            </p>
          </div>

          <button
            onClick={handleDownloadZip}
            disabled={downloadingZip || loading}
            className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-brand-600/20"
          >
            <Download className="w-4 h-4" />
            {downloadingZip
              ? 'Building Archive...'
              : `Download Standalone ZIP (${venueSlug}.zip)`}
          </button>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 py-4">Generating deployment artifacts...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              {files.map((f) => (
                <button
                  key={f.filename}
                  onClick={() => setSelectedFile(f)}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                    selectedFile?.filename === f.filename
                      ? 'bg-brand-600/20 border-brand-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <FileCode className="w-3.5 h-3.5 text-brand-400" />
                    {f.filename}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                    {f.description}
                  </div>
                </button>
              ))}
            </div>

            {selectedFile && (
              <div className="lg:col-span-2 rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                    <div>
                      <span className="text-xs font-bold text-white">{selectedFile.filename}</span>
                      <span className="block text-[11px] text-slate-400">
                        {selectedFile.description}
                      </span>
                    </div>
                    <button
                      onClick={handleCopyContent}
                      className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 border border-slate-800 flex items-center gap-1.5"
                    >
                      {copied ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy File
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-[11px] text-slate-300 font-mono overflow-x-auto max-h-72 leading-relaxed">
                    {selectedFile.content}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Security Hardening & Audit Log Trail */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Enterprise Security Hardening & Audit Trail ({auditLogs.length})
            </h3>
            <p className="text-xs text-slate-400">
              Active protections: Brute-force Auth Rate Limiter • Payment Abuse Rate Limiter • XSS
              Payload Sanitizer • Multi-Tenant RBAC • Two-Tier TTL Cache.
            </p>
          </div>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
            >
              <div className="flex items-center gap-2.5">
                <Activity className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                <div>
                  <span className="font-bold text-white">{log.action}</span>
                  <span className="text-slate-400 ml-2">
                    ({log.entityType} {log.entityId ? `#${log.entityId.slice(0, 8)}` : ''})
                  </span>
                </div>
              </div>
              <span className="text-[11px] text-slate-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
