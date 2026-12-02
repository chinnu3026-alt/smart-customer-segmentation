export type CellValue = string | number | boolean | null;
export type DataRow = Record<string, CellValue>;

export type ColumnType = 'numerical' | 'categorical' | 'identifier' | 'date';

export interface ColumnProfile {
  name: string;
  inferredType: ColumnType;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  inconsistentCount: number;
  sampleValues: CellValue[];
}

export interface NumericalSummary {
  column: string;
  count: number;
  missing: number;
  mean: number;
  std: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  skewness: number;
  outlierCount: number;
  lowerFence: number;
  upperFence: number;
}

export interface CategoricalValueCount {
  value: string;
  count: number;
  percent: number;
}

export interface CategoricalSummary {
  column: string;
  count: number;
  missing: number;
  unique: number;
  topValue: string;
  topCount: number;
  distribution: CategoricalValueCount[];
}

export interface HistogramBin {
  range: string;
  min: number;
  max: number;
  count: number;
  percent: number;
}

export interface CorrelationMatrix {
  columns: string[];
  matrix: number[][];
}

export interface EDAResult {
  rowCount: number;
  columnCount: number;
  duplicateCount: number;
  missingTotal: number;
  columns: ColumnProfile[];
  numericalSummaries: NumericalSummary[];
  categoricalSummaries: CategoricalSummary[];
  histograms: Record<string, HistogramBin[]>;
  correlations: CorrelationMatrix;
}

export interface CleaningConfig {
  removeDuplicates: boolean;
  fixInconsistentValues: boolean;
  correctDataTypes: boolean;
  missingStrategy: 'none' | 'drop' | 'mean' | 'median' | 'mode';
  outlierStrategy: 'none' | 'cap' | 'remove';
  iqrMultiplier: number;
  categoricalEncoding: 'none' | 'label' | 'onehot';
  numericalNormalization: 'none' | 'standard' | 'minmax';
  logTransformColumns: string[];
  selectedColumns: string[];
  confirmed: boolean;
}

export interface CleaningLogEntry {
  operation: string;
  details: string;
  affectedRows: number;
  affectedColumns: string[];
}

export interface OutlierDetail {
  column: string;
  lowerFence: number;
  upperFence: number;
  outlierCount: number;
  sampleOutliers: number[];
}

export interface CleaningComparison {
  beforeRows: number;
  afterRows: number;
  beforeCols: number;
  afterCols: number;
  beforeMissing: number;
  afterMissing: number;
  beforeDuplicates: number;
  afterDuplicates: number;
  beforeOutliers: number;
  afterOutliers: number;
  operationsApplied: CleaningLogEntry[];
  outlierDetails: OutlierDetail[];
  sampleBefore: DataRow[];
  sampleAfter: DataRow[];
  cleanedColumns: ColumnProfile[];
  usingCleaned: boolean;
}

export interface ClusterProfile {
  clusterId: number;
  label: string;
  rationale: string;
  color: string;
  size: number;
  percentage: number;
  silhouetteAvg: number;
  totalRevenue: number;
  revenueShare: number;
  avgRevenue: number;
  avgIncome: number;
  avgSpendingScore: number;
  avgPurchaseFrequency: number;
  avgAge: number;
  avgOrderValue: number;
  avgTenureMonths: number;
  avgRecencyDays: number;
  centroids: Record<string, number>;
  zScores: Record<string, number>;
}

export interface PCAPoint {
  rowIndex: number;
  customerId: string;
  clusterId: number;
  segmentLabel: string;
  pc1: number;
  pc2: number;
  revenue: number;
  spendingScore: number;
  annualIncome: number;
  purchaseFrequency: number;
  age: number;
  gender: string;
}

export interface ElbowPoint {
  k: number;
  inertia: number;
  silhouette: number;
}

export interface PCALoading {
  feature: string;
  pc1: number;
  pc2: number;
}

export interface SegmentationResult {
  datasetId: string;
  k: number;
  features: string[];
  silhouetteScore: number;
  inertia: number;
  explainedVariance: [number, number];
  totalExplainedVariance: number;
  pcaLoadings: PCALoading[];
  elbowCurve: ElbowPoint[];
  clusters: ClusterProfile[];
  pcaPoints: PCAPoint[];
  clusteredPreview: DataRow[];
  rowAssignments?: Array<{ clusterId: number; segmentLabel: string; pc1: number; pc2: number }>;
  createdAt: string;
}

export interface SegmentComparisonRow {
  clusterId: number;
  segment: string;
  color: string;
  customers: number;
  sharePercent: number;
  totalRevenue: number;
  revenuePercent: number;
  avgSpending: number;
  avgIncome: number;
  avgFrequency: number;
  avgOrderValue: number;
  estimatedCLV: number;
  engagementIndex: number;
}

export interface TopCustomerRow {
  customerId: string;
  segment: string;
  segmentColor: string;
  age: number | null;
  gender: string;
  region: string;
  preferredCategory: string;
  annualIncome: number | null;
  spendingScore: number | null;
  purchaseFrequency: number | null;
  avgOrderValue: number | null;
  totalRevenue: number;
  estimatedCLV: number | null;
  recencyDays: number | null;
  tenureMonths: number | null;
}

export interface FrequencyBucket {
  bucket: string;
  customers: number;
  avgRevenue: number;
  totalRevenue: number;
}

export interface DemographicSpendingPoint {
  group: string;
  avgSpending: number;
  avgRevenue: number;
  customers: number;
}

export interface TenureTrendPoint {
  tenureBucket: string;
  avgRevenue: number;
  avgFrequency: number;
  customers: number;
}

export interface BehaviorAnalysisResult {
  totalCustomers: number;
  totalRevenue: number;
  avgCustomerSpending: number;
  avgPurchaseFrequency: number;
  avgOrderValue: number;
  avgEstimatedCLV: number | null;
  clvAvailable: boolean;
  top20RevenueShare: number;
  highValueCount: number;
  segmentComparisons: SegmentComparisonRow[];
  frequencyDistribution: FrequencyBucket[];
  spendingByAgeGroup: DemographicSpendingPoint[];
  spendingByGender: DemographicSpendingPoint[];
  spendingByCategory: DemographicSpendingPoint[];
  tenureTrend: TenureTrendPoint[];
  topCustomers: TopCustomerRow[];
}

export interface AIInsightsResult {
  apiAvailable: boolean;
  model: string;
  generatedAt: string;
  notice?: string;
  executiveSummary: string;
  segmentExplanations: Array<{
    segment: string;
    explanation: string;
    keyDrivers: string[];
  }>;
  purchasingBehaviourInsights: string[];
  importantPatterns: string[];
  unusualObservations: string[];
  retentionStrategies: string[];
  marketingRecommendations: string[];
  growthOpportunities: string[];
}

export interface DatasetOverview {
  id: string;
  name: string;
  filename: string;
  isSample: boolean;
  rowCount: number;
  columnCount: number;
  usingCleaned: boolean;
  createdAt: string;
  updatedAt: string;
  preview: DataRow[];
  eda: EDAResult;
  cleaningComparison: CleaningComparison;
}

export interface AnalysisHistoryItem {
  id: string;
  datasetId: string;
  datasetName: string;
  k: number;
  features: string[];
  silhouetteScore: number;
  totalCustomers: number;
  totalRevenue: number;
  createdAt: string;
}

export interface UserPreferences {
  currencySymbol: string;
  defaultK: number;
  defaultIqrMultiplier: number;
  analystName: string;
  organizationName: string;
  compactTables: boolean;
}

export interface FullWorkspaceState {
  dataset: DatasetOverview | null;
  segmentation: SegmentationResult | null;
  behavior: BehaviorAnalysisResult | null;
  aiInsights: AIInsightsResult | null;
  history: AnalysisHistoryItem[];
  preferences: UserPreferences;
}
