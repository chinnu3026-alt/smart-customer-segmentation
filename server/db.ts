import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  AIInsightsResult,
  AnalysisHistoryItem,
  BehaviorAnalysisResult,
  CleaningComparison,
  DataRow,
  DatasetOverview,
  SegmentationResult,
  UserPreferences,
} from '../src/types/analytics.ts';
import { computeBehaviorAnalysis } from './behavior.ts';
import { runSegmentation } from './ml.ts';
import { generateSampleCustomerDataset } from './sampleData.ts';
import { computeEDA } from './stats.ts';
import { applyDataCleaning } from './wrangling.ts';

const DB_PATH = path.resolve(process.cwd(), 'analytics.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS datasets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    filename TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    using_cleaned INTEGER NOT NULL DEFAULT 0,
    original_rows_json TEXT NOT NULL,
    cleaned_rows_json TEXT,
    cleaning_comparison_json TEXT,
    eda_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id TEXT PRIMARY KEY,
    dataset_id TEXT NOT NULL,
    dataset_name TEXT NOT NULL,
    k INTEGER NOT NULL,
    features_json TEXT NOT NULL,
    silhouette_score REAL NOT NULL,
    total_customers INTEGER NOT NULL,
    total_revenue REAL NOT NULL,
    segmentation_json TEXT NOT NULL,
    behavior_json TEXT NOT NULL,
    ai_insights_json TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const DEFAULT_PREFERENCES: UserPreferences = {
  currencySymbol: '$',
  defaultK: 5,
  defaultIqrMultiplier: 1.5,
  analystName: 'Lead Data Analyst',
  organizationName: 'Data Mining Lab',
  compactTables: false,
};

export function getPreferences(): UserPreferences {
  const rows = db.prepare('SELECT key, value FROM preferences').all() as Array<{ key: string; value: string }>;
  const prefs: UserPreferences = { ...DEFAULT_PREFERENCES };
  for (const r of rows) {
    if (r.key === 'currencySymbol') prefs.currencySymbol = r.value;
    if (r.key === 'defaultK') prefs.defaultK = Number(r.value) || 5;
    if (r.key === 'defaultIqrMultiplier') prefs.defaultIqrMultiplier = Number(r.value) || 1.5;
    if (r.key === 'analystName') prefs.analystName = r.value;
    if (r.key === 'organizationName') prefs.organizationName = r.value;
    if (r.key === 'compactTables') prefs.compactTables = r.value === 'true';
  }
  return prefs;
}

export function savePreferences(next: Partial<UserPreferences>): UserPreferences {
  const merged = { ...getPreferences(), ...next };
  const stmt = db.prepare('INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)');
  stmt.run('currencySymbol', String(merged.currencySymbol));
  stmt.run('defaultK', String(merged.defaultK));
  stmt.run('defaultIqrMultiplier', String(merged.defaultIqrMultiplier));
  stmt.run('analystName', String(merged.analystName));
  stmt.run('organizationName', String(merged.organizationName));
  stmt.run('compactTables', String(merged.compactTables));
  return merged;
}

export function getActiveDatasetRaw(): {
  id: string;
  name: string;
  filename: string;
  isSample: boolean;
  usingCleaned: boolean;
  originalRows: DataRow[];
  cleanedRows: DataRow[] | null;
  activeRows: DataRow[];
  overview: DatasetOverview;
} | null {
  const row = db
    .prepare('SELECT * FROM datasets ORDER BY updated_at DESC LIMIT 1')
    .get() as Record<string, unknown> | undefined;
  if (!row) return null;

  const originalRows = JSON.parse(String(row.original_rows_json)) as DataRow[];
  const cleanedRows = row.cleaned_rows_json ? (JSON.parse(String(row.cleaned_rows_json)) as DataRow[]) : null;
  const usingCleaned = Number(row.using_cleaned) === 1 && cleanedRows !== null;
  const activeRows = usingCleaned && cleanedRows ? cleanedRows : originalRows;
  const eda = JSON.parse(String(row.eda_json));
  const cleaningComparison = row.cleaning_comparison_json
    ? (JSON.parse(String(row.cleaning_comparison_json)) as CleaningComparison)
    : applyDataCleaning(originalRows, {
        removeDuplicates: false,
        fixInconsistentValues: false,
        correctDataTypes: false,
        missingStrategy: 'none',
        outlierStrategy: 'none',
        iqrMultiplier: 1.5,
        categoricalEncoding: 'none',
        numericalNormalization: 'none',
        logTransformColumns: [],
        selectedColumns: [],
        confirmed: false,
      }).comparison;

  const overview: DatasetOverview = {
    id: String(row.id),
    name: String(row.name),
    filename: String(row.filename),
    isSample: Number(row.is_sample) === 1,
    rowCount: activeRows.length,
    columnCount: eda.columnCount,
    usingCleaned,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    preview: activeRows.slice(0, 50),
    eda,
    cleaningComparison: { ...cleaningComparison, usingCleaned },
  };

  return {
    id: overview.id,
    name: overview.name,
    filename: overview.filename,
    isSample: overview.isSample,
    usingCleaned,
    originalRows,
    cleanedRows,
    activeRows,
    overview,
  };
}

export function saveNewDataset(
  name: string,
  filename: string,
  rows: DataRow[],
  isSample = false
): DatasetOverview {
  const id = `ds_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const eda = computeEDA(rows);
  const baselineClean = applyDataCleaning(rows, {
    removeDuplicates: false,
    fixInconsistentValues: false,
    correctDataTypes: false,
    missingStrategy: 'none',
    outlierStrategy: 'none',
    iqrMultiplier: 1.5,
    categoricalEncoding: 'none',
    numericalNormalization: 'none',
    logTransformColumns: [],
    selectedColumns: [],
    confirmed: false,
  }).comparison;
  baselineClean.usingCleaned = false;

  db.prepare(
    `INSERT INTO datasets (id, name, filename, is_sample, using_cleaned, original_rows_json, cleaned_rows_json, cleaning_comparison_json, eda_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    filename,
    isSample ? 1 : 0,
    JSON.stringify(rows),
    JSON.stringify(baselineClean),
    JSON.stringify(eda),
    now,
    now
  );

  return {
    id,
    name,
    filename,
    isSample,
    rowCount: rows.length,
    columnCount: eda.columnCount,
    usingCleaned: false,
    createdAt: now,
    updatedAt: now,
    preview: rows.slice(0, 50),
    eda,
    cleaningComparison: baselineClean,
  };
}

export function updateDatasetCleaned(
  datasetId: string,
  cleanedRows: DataRow[],
  comparison: CleaningComparison
): DatasetOverview {
  const now = new Date().toISOString();
  const eda = computeEDA(cleanedRows);
  db.prepare(
    `UPDATE datasets
     SET using_cleaned = 1, cleaned_rows_json = ?, cleaning_comparison_json = ?, eda_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(JSON.stringify(cleanedRows), JSON.stringify(comparison), JSON.stringify(eda), now, datasetId);

  return getActiveDatasetRaw()!.overview;
}

export function revertDatasetToOriginal(datasetId: string): DatasetOverview {
  const raw = getActiveDatasetRaw();
  if (!raw || raw.id !== datasetId) {
    throw new Error('Dataset not found.');
  }
  const now = new Date().toISOString();
  const eda = computeEDA(raw.originalRows);
  const baselineClean = applyDataCleaning(raw.originalRows, {
    removeDuplicates: false,
    fixInconsistentValues: false,
    correctDataTypes: false,
    missingStrategy: 'none',
    outlierStrategy: 'none',
    iqrMultiplier: 1.5,
    categoricalEncoding: 'none',
    numericalNormalization: 'none',
    logTransformColumns: [],
    selectedColumns: [],
    confirmed: false,
  }).comparison;
  baselineClean.usingCleaned = false;

  db.prepare(
    `UPDATE datasets
     SET using_cleaned = 0, cleaned_rows_json = NULL, cleaning_comparison_json = ?, eda_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(JSON.stringify(baselineClean), JSON.stringify(eda), now, datasetId);

  return getActiveDatasetRaw()!.overview;
}

export function saveAnalysisRun(
  datasetId: string,
  datasetName: string,
  segmentation: SegmentationResult,
  behavior: BehaviorAnalysisResult,
  aiInsights: AIInsightsResult | null = null
): string {
  const id = `an_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  db.prepare(
    `INSERT INTO analyses (id, dataset_id, dataset_name, k, features_json, silhouette_score, total_customers, total_revenue, segmentation_json, behavior_json, ai_insights_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    datasetId,
    datasetName,
    segmentation.k,
    JSON.stringify(segmentation.features),
    segmentation.silhouetteScore,
    behavior.totalCustomers,
    behavior.totalRevenue,
    JSON.stringify(segmentation),
    JSON.stringify(behavior),
    aiInsights ? JSON.stringify(aiInsights) : null,
    segmentation.createdAt
  );
  return id;
}

export function updateLatestAnalysisAIInsights(datasetId: string, aiInsights: AIInsightsResult): void {
  const latest = db
    .prepare('SELECT id FROM analyses WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(datasetId) as { id: string } | undefined;
  if (latest) {
    db.prepare('UPDATE analyses SET ai_insights_json = ? WHERE id = ?').run(JSON.stringify(aiInsights), latest.id);
  }
}

export function getLatestAnalysisForDataset(datasetId: string): {
  segmentation: SegmentationResult | null;
  behavior: BehaviorAnalysisResult | null;
  aiInsights: AIInsightsResult | null;
} {
  const row = db
    .prepare('SELECT * FROM analyses WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown> | undefined;
  if (!row) {
    return { segmentation: null, behavior: null, aiInsights: null };
  }
  return {
    segmentation: JSON.parse(String(row.segmentation_json)) as SegmentationResult,
    behavior: JSON.parse(String(row.behavior_json)) as BehaviorAnalysisResult,
    aiInsights: row.ai_insights_json ? (JSON.parse(String(row.ai_insights_json)) as AIInsightsResult) : null,
  };
}

export function getAnalysisHistory(limit = 20): AnalysisHistoryItem[] {
  const rows = db
    .prepare(
      'SELECT id, dataset_id, dataset_name, k, features_json, silhouette_score, total_customers, total_revenue, created_at FROM analyses ORDER BY created_at DESC LIMIT ?'
    )
    .all(limit) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    datasetId: String(r.dataset_id),
    datasetName: String(r.dataset_name),
    k: Number(r.k),
    features: JSON.parse(String(r.features_json)) as string[],
    silhouetteScore: Number(r.silhouette_score),
    totalCustomers: Number(r.total_customers),
    totalRevenue: Number(r.total_revenue),
    createdAt: String(r.created_at),
  }));
}

export function clearAnalysisHistory(): void {
  db.prepare('DELETE FROM analyses').run();
}

export function defaultClusteringFeatures(overview: DatasetOverview): string[] {
  const numCols = overview.eda.columns.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
  const preferred = ['AnnualIncome', 'SpendingScore', 'PurchaseFrequency', 'TotalRevenue', 'Age'];
  const matched = preferred.filter((p) => numCols.includes(p));
  if (matched.length >= 2) return matched;
  return numCols.slice(0, Math.min(4, numCols.length));
}

export function ensureInitialSeed(): void {
  const existing = getActiveDatasetRaw();
  if (existing) return;

  const sampleRows = generateSampleCustomerDataset();
  const overview = saveNewDataset('Retail Customer Sample Dataset', 'sample_retail_customers.csv', sampleRows, true);
  const features = defaultClusteringFeatures(overview);
  if (features.length >= 2) {
    const seg = runSegmentation(sampleRows, overview.id, features, 5);
    const behavior = computeBehaviorAnalysis(sampleRows, seg);
    saveAnalysisRun(overview.id, overview.name, seg, behavior, null);
  }
}
