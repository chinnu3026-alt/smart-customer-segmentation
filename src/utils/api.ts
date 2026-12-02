import type {
  AIInsightsResult,
  AnalysisHistoryItem,
  BehaviorAnalysisResult,
  CleaningComparison,
  CleaningConfig,
  FullWorkspaceState,
  SegmentationResult,
  UserPreferences,
} from '../types/analytics';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
    });
  } catch (networkErr) {
    // Check if the server is reachable or if auth/proxy interrupted the request
    try {
      const health = await fetch('/api/health', { credentials: 'same-origin' });
      if (!health.ok || health.redirected) {
        throw new Error('Preview session expired or server redirected. Please refresh the page and try again.');
      }
    } catch (healthErr) {
      if (healthErr instanceof Error && healthErr.message.includes('Preview session')) {
        throw healthErr;
      }
      throw new Error('Unable to reach the analytics server. Please ensure the server is running or refresh the page.');
    }
    throw new Error(
      networkErr instanceof Error
        ? `Network error (${networkErr.message}). Please try again or refresh the page.`
        : 'Network request failed.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await res.text().catch(() => '');
    if (text.includes('<!doctype') || text.includes('<html')) {
      throw new Error('Session authentication or proxy timeout occurred. Please refresh the page and try again.');
    }
    throw new Error(`Unexpected server response (${res.status}).`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

async function parseFileClientSide(file: File): Promise<Array<Record<string, unknown>>> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const Papa = (await import('papaparse')).default;
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
    });
    return parsed.data;
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('The uploaded Excel workbook contains no sheets.');
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: null });
  }
  throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
}

export const api = {
  getWorkspace: () => request<FullWorkspaceState>('/api/workspace'),

  loadSampleDataset: () =>
    request<FullWorkspaceState>('/api/sample-dataset/load', { method: 'POST' }),

  uploadDataset: async (file: File): Promise<FullWorkspaceState> => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
    }
    if (file.size === 0) {
      throw new Error('The selected file is empty.');
    }
    if (file.size > 30 * 1024 * 1024) {
      throw new Error('File exceeds the 30 MB upload limit. Please trim rows or columns and retry.');
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/dataset/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData,
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) {
          throw new Error((data as { error?: string }).error || `Upload failed (${res.status})`);
        }
        return data as FullWorkspaceState;
      }
      // If proxy returned non-JSON (e.g. multipart blocked), fall through to JSON upload
    } catch (err) {
      // Only fall back to client-side parsing on network/multipart transport failure
      const msg = err instanceof Error ? err.message : '';
      if (msg && !msg.includes('Failed to fetch') && !msg.includes('NetworkError') && !msg.includes('Load failed')) {
        throw err;
      }
    }

    // Resilient fallback: parse CSV/Excel in-browser and send structured JSON
    const rows = await parseFileClientSide(file);
    return request<FullWorkspaceState>('/api/dataset/upload-json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, rows }),
    });
  },

  previewCleaning: (config: CleaningConfig) =>
    request<CleaningComparison>('/api/cleaning/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),

  applyCleaning: (config: CleaningConfig) =>
    request<FullWorkspaceState>('/api/cleaning/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),

  revertCleaning: () =>
    request<FullWorkspaceState>('/api/cleaning/revert', { method: 'POST' }),

  runSegmentation: (features: string[], k: number) =>
    request<{
      segmentation: SegmentationResult;
      behavior: BehaviorAnalysisResult;
      aiInsights: AIInsightsResult | null;
      history: AnalysisHistoryItem[];
    }>('/api/segmentation/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ features, k }),
    }),

  generateAIInsights: () =>
    request<AIInsightsResult>('/api/ai/insights', { method: 'POST' }),

  savePreferences: (prefs: Partial<UserPreferences>) =>
    request<UserPreferences>('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    }),

  clearHistory: () =>
    request<{ history: AnalysisHistoryItem[] }>('/api/history', { method: 'DELETE' }),
};

export function triggerDownload(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
