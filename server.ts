import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { CleaningConfig, DataRow } from './src/types/analytics.ts';
import { generateAIInsights } from './server/ai.ts';
import { computeBehaviorAnalysis } from './server/behavior.ts';
import {
  clearAnalysisHistory,
  defaultClusteringFeatures,
  ensureInitialSeed,
  getActiveDatasetRaw,
  getAnalysisHistory,
  getLatestAnalysisForDataset,
  getPreferences,
  revertDatasetToOriginal,
  saveAnalysisRun,
  saveNewDataset,
  savePreferences,
  updateDatasetCleaned,
  updateLatestAnalysisAIInsights,
} from './server/db.ts';
import { runSegmentation } from './server/ml.ts';
import { generateSampleCustomerDataset } from './server/sampleData.ts';
import { applyDataCleaning } from './server/wrangling.ts';

ensureInitialSeed();

const app = express();
app.use(express.json({ limit: '30mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.csv' || ext === '.xlsx' || ext === '.xls') {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.'));
    }
  },
});

function sanitizeCell(val: unknown): string | number | boolean | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'boolean') return val;
  const s = String(val);
  if (s.trim() === '') return null;
  return s;
}

function sanitizeRows(rawRows: Array<Record<string, unknown>>): DataRow[] {
  const cleanedRows: DataRow[] = [];
  for (const row of rawRows) {
    if (!row || typeof row !== 'object') continue;
    const next: DataRow = {};
    let hasValue = false;
    for (const [k, v] of Object.entries(row)) {
      const colName = String(k).replace(/^\uFEFF/, '').trim();
      if (!colName || colName.startsWith('__parsed_extra')) continue;
      const cell = sanitizeCell(v);
      next[colName] = cell;
      if (cell !== null) hasValue = true;
    }
    if (hasValue && Object.keys(next).length > 0) {
      cleanedRows.push(next);
    }
  }

  if (cleanedRows.length === 0) {
    throw new Error('The uploaded dataset is empty or contains no valid rows.');
  }
  if (Object.keys(cleanedRows[0]).length < 2) {
    throw new Error('Dataset must contain at least 2 columns for analysis.');
  }
  if (cleanedRows.length < 5) {
    throw new Error('Dataset must contain at least 5 customer records.');
  }

  return cleanedRows;
}

function parseUploadedBuffer(buffer: Buffer, originalname: string): DataRow[] {
  const ext = path.extname(originalname).toLowerCase();
  let rawRows: Array<Record<string, unknown>> = [];

  if (ext === '.csv') {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
    });
    if (parsed.errors && parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`CSV parse error: ${parsed.errors[0].message}`);
    }
    rawRows = parsed.data;
  } else if (ext === '.xlsx' || ext === '.xls') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('The uploaded Excel workbook contains no sheets.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  } else {
    throw new Error('Unsupported file type. Upload a CSV or Excel file.');
  }

  return sanitizeRows(rawRows);
}

function leanSegmentation(seg: ReturnType<typeof runSegmentation> | null) {
  if (!seg) return null;
  const { rowAssignments: _omitted, ...rest } = seg;
  return rest;
}

function buildWorkspacePayload() {
  const raw = getActiveDatasetRaw();
  const preferences = getPreferences();
  const history = getAnalysisHistory();

  if (!raw) {
    return {
      dataset: null,
      segmentation: null,
      behavior: null,
      aiInsights: null,
      history,
      preferences,
    };
  }

  const latest = getLatestAnalysisForDataset(raw.id);
  const behavior = latest.behavior ?? computeBehaviorAnalysis(raw.activeRows, latest.segmentation);

  return {
    dataset: raw.overview,
    segmentation: leanSegmentation(latest.segmentation),
    behavior,
    aiInsights: latest.aiInsights,
    history,
    preferences,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') });
});

app.get('/api/workspace', (_req, res) => {
  try {
    res.json(buildWorkspacePayload());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load workspace.' });
  }
});

app.get('/api/sample-dataset', (_req, res) => {
  try {
    const rows = generateSampleCustomerDataset();
    const csv = Papa.unparse(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sample_retail_customers.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate sample dataset.' });
  }
});

app.post('/api/sample-dataset/load', (_req, res) => {
  try {
    const prefs = getPreferences();
    const rows = generateSampleCustomerDataset();
    const overview = saveNewDataset('Retail Customer Sample Dataset', 'sample_retail_customers.csv', rows, true);
    const features = defaultClusteringFeatures(overview);
    if (features.length >= 2) {
      const seg = runSegmentation(rows, overview.id, features, prefs.defaultK || 5);
      const behavior = computeBehaviorAnalysis(rows, seg);
      saveAnalysisRun(overview.id, overview.name, seg, behavior, null);
    }
    res.json(buildWorkspacePayload());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load sample dataset.' });
  }
});

function ingestParsedDataset(filename: string, rows: DataRow[]) {
  const datasetName = path.parse(filename).name || 'Uploaded Customer Dataset';
  const overview = saveNewDataset(datasetName, filename, rows, false);

  const prefs = getPreferences();
  const features = defaultClusteringFeatures(overview);
  if (features.length >= 2) {
    const k = Math.min(prefs.defaultK || 5, Math.max(2, rows.length - 1));
    const seg = runSegmentation(rows, overview.id, features, k);
    const behavior = computeBehaviorAnalysis(rows, seg);
    saveAnalysisRun(overview.id, overview.name, seg, behavior, null);
  }

  return buildWorkspacePayload();
}

app.post('/api/dataset/upload', (req, res) => {
  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided.' });
    }

    try {
      const rows = parseUploadedBuffer(req.file.buffer, req.file.originalname);
      return res.json(ingestParsedDataset(req.file.originalname, rows));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset file.' });
    }
  });
});

app.post('/api/dataset/upload-json', (req, res) => {
  try {
    const { filename, rows } = req.body as { filename?: string; rows?: Array<Record<string, unknown>> };
    if (!filename || !Array.isArray(rows)) {
      return res.status(400).json({ error: 'Invalid upload payload. Expected filename and rows.' });
    }
    const cleanRows = sanitizeRows(rows);
    return res.json(ingestParsedDataset(filename, cleanRows));
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset payload.' });
  }
});

app.post('/api/cleaning/preview', (req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });

    const config = req.body as CleaningConfig;
    const { comparison } = applyDataCleaning(raw.originalRows, config);
    comparison.usingCleaned = raw.usingCleaned;
    res.json(comparison);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cleaning preview failed.' });
  }
});

app.post('/api/cleaning/apply', (req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });

    const config = req.body as CleaningConfig;
    if (!config.confirmed) {
      return res.status(400).json({ error: 'User confirmation is required before applying cleaning transformations.' });
    }

    const { cleanedRows, comparison } = applyDataCleaning(raw.originalRows, config);
    if (cleanedRows.length < 4) {
      return res.status(400).json({ error: 'Cleaning operations removed too many rows (<4 remaining). Adjust missing/outlier strategies.' });
    }

    const overview = updateDatasetCleaned(raw.id, cleanedRows, comparison);
    const prevAnalysis = getLatestAnalysisForDataset(raw.id);
    const prefs = getPreferences();
    const numCols = overview.eda.columns.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
    const validPrevFeatures = prevAnalysis.segmentation?.features.filter((f) => numCols.includes(f)) ?? [];
    const features = validPrevFeatures.length >= 2 ? validPrevFeatures : defaultClusteringFeatures(overview);
    const k = prevAnalysis.segmentation?.k ?? prefs.defaultK ?? 5;

    if (features.length >= 2) {
      const seg = runSegmentation(cleanedRows, overview.id, features, Math.min(k, cleanedRows.length - 1));
      const behavior = computeBehaviorAnalysis(cleanedRows, seg);
      saveAnalysisRun(overview.id, overview.name, seg, behavior, null);
    }

    res.json(buildWorkspacePayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply data cleaning.' });
  }
});

app.post('/api/cleaning/revert', (_req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });

    const overview = revertDatasetToOriginal(raw.id);
    const prefs = getPreferences();
    const features = defaultClusteringFeatures(overview);
    if (features.length >= 2) {
      const seg = runSegmentation(raw.originalRows, overview.id, features, prefs.defaultK || 5);
      const behavior = computeBehaviorAnalysis(raw.originalRows, seg);
      saveAnalysisRun(overview.id, overview.name, seg, behavior, null);
    }

    res.json(buildWorkspacePayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to revert dataset.' });
  }
});

app.post('/api/segmentation/run', (req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });

    const { features, k } = req.body as { features: string[]; k: number };
    if (!Array.isArray(features) || features.length < 2) {
      return res.status(400).json({ error: 'Select at least 2 numerical attributes for K-Means clustering.' });
    }

    const segmentation = runSegmentation(raw.activeRows, raw.id, features, Number(k) || 5);
    const behavior = computeBehaviorAnalysis(raw.activeRows, segmentation);
    saveAnalysisRun(raw.id, raw.name, segmentation, behavior, null);

    res.json({
      segmentation: leanSegmentation(segmentation),
      behavior,
      aiInsights: null,
      history: getAnalysisHistory(),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Segmentation failed.' });
  }
});

app.post('/api/ai/insights', async (_req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });

    const latest = getLatestAnalysisForDataset(raw.id);
    let segmentation = latest.segmentation;
    let behavior = latest.behavior;

    if (!segmentation) {
      const features = defaultClusteringFeatures(raw.overview);
      segmentation = runSegmentation(raw.activeRows, raw.id, features, 5);
      behavior = computeBehaviorAnalysis(raw.activeRows, segmentation);
      saveAnalysisRun(raw.id, raw.name, segmentation, behavior, null);
    }
    if (!behavior) {
      behavior = computeBehaviorAnalysis(raw.activeRows, segmentation);
    }

    const insights = await generateAIInsights(raw.overview, segmentation, behavior);
    updateLatestAnalysisAIInsights(raw.id, insights);
    res.json(insights);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate AI insights.' });
  }
});

app.get('/api/export/:type', (req, res) => {
  try {
    const raw = getActiveDatasetRaw();
    if (!raw) return res.status(404).json({ error: 'No active dataset loaded.' });
    const latest = getLatestAnalysisForDataset(raw.id);
    const exportType = req.params.type;
    const format = String(req.query.format || 'csv').toLowerCase();

    const sendTable = (rows: DataRow[], baseName: string) => {
      if (format === 'xlsx') {
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Data');
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
        return res.send(buf);
      }
      const csv = Papa.unparse(rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
      return res.send(csv);
    };

    if (exportType === 'original') {
      return sendTable(raw.originalRows, `${raw.name.replace(/\s+/g, '_')}_original`);
    }
    if (exportType === 'cleaned') {
      const target = raw.cleanedRows ?? raw.activeRows;
      return sendTable(target, `${raw.name.replace(/\s+/g, '_')}_cleaned`);
    }
    if (exportType === 'segmented') {
      const assignments = latest.segmentation?.rowAssignments;
      const target =
        assignments && assignments.length === raw.activeRows.length
          ? raw.activeRows.map((row, idx) => ({
              ...row,
              ClusterID: assignments[idx].clusterId,
              CustomerSegment: assignments[idx].segmentLabel,
              PCA_1: assignments[idx].pc1,
              PCA_2: assignments[idx].pc2,
            }))
          : latest.segmentation?.clusteredPreview ?? raw.activeRows;
      return sendTable(target, `${raw.name.replace(/\s+/g, '_')}_segmented`);
    }
    if (exportType === 'clustering') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="clustering_results.json"');
      return res.send(
        JSON.stringify(
          {
            dataset: raw.name,
            k: latest.segmentation?.k,
            features: latest.segmentation?.features,
            silhouetteScore: latest.segmentation?.silhouetteScore,
            inertia: latest.segmentation?.inertia,
            explainedVariance: latest.segmentation?.explainedVariance,
            clusters: latest.segmentation?.clusters,
            elbowCurve: latest.segmentation?.elbowCurve,
          },
          null,
          2
        )
      );
    }
    if (exportType === 'statistics') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="statistical_summaries.json"');
      return res.send(
        JSON.stringify(
          {
            dataset: raw.name,
            eda: raw.overview.eda,
            behavior: latest.behavior,
            cleaningComparison: {
              beforeRows: raw.overview.cleaningComparison.beforeRows,
              afterRows: raw.overview.cleaningComparison.afterRows,
              operationsApplied: raw.overview.cleaningComparison.operationsApplied,
            },
          },
          null,
          2
        )
      );
    }

    return res.status(400).json({ error: 'Unknown export type.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Export failed.' });
  }
});

app.get('/api/preferences', (_req, res) => {
  res.json(getPreferences());
});

app.put('/api/preferences', (req, res) => {
  try {
    const updated = savePreferences(req.body);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save preferences.' });
  }
});

app.delete('/api/history', (_req, res) => {
  try {
    clearAnalysisHistory();
    res.json({ history: [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear history.' });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const distDir = path.resolve(process.cwd(), 'dist');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Analytics server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
