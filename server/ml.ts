import type {
  ClusterProfile,
  DataRow,
  ElbowPoint,
  PCALoading,
  PCAPoint,
  SegmentationResult,
} from '../src/types/analytics.ts';
import { parseNumericValue } from './stats.ts';

const CLUSTER_COLORS = [
  '#1d4ed8', // Deep Royal Blue
  '#0f766e', // Emerald Teal
  '#d97706', // Warm Amber
  '#64748b', // Cool Slate
  '#dc2626', // Crimson
  '#7c3aed', // Indigo Violet
  '#0284c7', // Sky Blue
  '#475569', // Navy Slate
];

function seededRng(seed: number): () => number {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sqDist(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}

function euclidDist(a: number[], b: number[]): number {
  return Math.sqrt(sqDist(a, b));
}

function runKMeansSingle(
  data: number[][],
  k: number,
  seed: number,
  maxIter = 80
): { labels: number[]; centroids: number[][]; inertia: number } {
  const n = data.length;
  const dims = data[0].length;
  const rng = seededRng(seed);

  // K-Means++ initialization
  const centroids: number[][] = [];
  const firstIdx = Math.floor(rng() * n);
  centroids.push([...data[firstIdx]]);

  for (let c = 1; c < k; c++) {
    const dists = new Array<number>(n);
    let totalDist = 0;
    for (let i = 0; i < n; i++) {
      let minD = Infinity;
      for (const cent of centroids) {
        const d = sqDist(data[i], cent);
        if (d < minD) minD = d;
      }
      dists[i] = minD;
      totalDist += minD;
    }
    let threshold = rng() * totalDist;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      threshold -= dists[i];
      if (threshold <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...data[chosen]]);
  }

  let labels = new Array<number>(n).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = sqDist(data[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      if (labels[i] !== bestC) {
        labels[i] = bestC;
        changed = true;
      }
    }

    const sums: number[][] = Array.from({ length: k }, () => new Array(dims).fill(0));
    const counts = new Array<number>(k).fill(0);

    for (let i = 0; i < n; i++) {
      const c = labels[i];
      counts[c]++;
      for (let d = 0; d < dims; d++) {
        sums[c][d] += data[i][d];
      }
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // Re-seed empty cluster to farthest point from its centroid
        const fallbackIdx = Math.floor(rng() * n);
        centroids[c] = [...data[fallbackIdx]];
      } else {
        for (let d = 0; d < dims; d++) {
          centroids[c][d] = sums[c][d] / counts[c];
        }
      }
    }

    if (!changed && iter > 2) break;
  }

  let inertia = 0;
  for (let i = 0; i < n; i++) {
    inertia += sqDist(data[i], centroids[labels[i]]);
  }

  return { labels, centroids, inertia };
}

function fitKMeans(data: number[][], k: number, nInit = 6): { labels: number[]; centroids: number[][]; inertia: number } {
  let best = runKMeansSingle(data, k, 42);
  for (let r = 1; r < nInit; r++) {
    const candidate = runKMeansSingle(data, k, 42 + r * 997);
    if (candidate.inertia < best.inertia) {
      best = candidate;
    }
  }
  return best;
}

function computeSilhouette(
  data: number[][],
  labels: number[],
  k: number
): { overall: number; perCluster: number[] } {
  const n = data.length;
  if (n <= k || k < 2) {
    return { overall: 0, perCluster: new Array(k).fill(0) };
  }

  // Exact for <= 600 points, deterministic stride sample for larger datasets
  const step = n > 600 ? Math.ceil(n / 600) : 1;
  const indices: number[] = [];
  for (let i = 0; i < n; i += step) indices.push(i);

  const clusterSums = new Array<number>(k).fill(0);
  const clusterCounts = new Array<number>(k).fill(0);
  let totalSil = 0;
  let validCount = 0;

  for (const i of indices) {
    const ownCluster = labels[i];
    const distSums = new Array<number>(k).fill(0);
    const counts = new Array<number>(k).fill(0);

    for (const j of indices) {
      if (i === j) continue;
      const cj = labels[j];
      distSums[cj] += euclidDist(data[i], data[j]);
      counts[cj]++;
    }

    const a = counts[ownCluster] > 0 ? distSums[ownCluster] / counts[ownCluster] : 0;
    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c !== ownCluster && counts[c] > 0) {
        const avgDist = distSums[c] / counts[c];
        if (avgDist < b) b = avgDist;
      }
    }

    if (!Number.isFinite(b) || counts[ownCluster] === 0) continue;
    const denom = Math.max(a, b);
    const s = denom > 0 ? (b - a) / denom : 0;
    totalSil += s;
    validCount++;
    clusterSums[ownCluster] += s;
    clusterCounts[ownCluster]++;
  }

  const perCluster = clusterSums.map((sum, c) =>
    clusterCounts[c] > 0 ? Math.round((sum / clusterCounts[c]) * 1000) / 1000 : 0
  );

  return {
    overall: validCount > 0 ? Math.round((totalSil / validCount) * 1000) / 1000 : 0,
    perCluster,
  };
}

// Jacobi Eigenvalue Decomposition for symmetric covariance matrix (exact PCA)
function jacobiEigen(matrix: number[][], maxSweeps = 60): { eigenvalues: number[]; eigenvectors: number[][] } {
  const n = matrix.length;
  const A = matrix.map((row) => [...row]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxVal = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const abs = Math.abs(A[i][j]);
        if (abs > maxVal) {
          maxVal = abs;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
    }

    for (let r = 0; r < n; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const pairs = Array.from({ length: n }, (_, i) => ({
    val: Math.max(0, A[i][i]),
    vec: V.map((row) => row[i]),
  })).sort((a, b) => b.val - a.val);

  return {
    eigenvalues: pairs.map((p) => p.val),
    eigenvectors: pairs.map((p) => p.vec),
  };
}

function computePCA2D(
  standardizedData: number[][],
  features: string[]
): {
  coords: Array<[number, number]>;
  explainedVariance: [number, number];
  loadings: PCALoading[];
} {
  const n = standardizedData.length;
  const dims = features.length;
  if (dims === 0 || n === 0) {
    return { coords: [], explainedVariance: [0, 0], loadings: [] };
  }
  if (dims === 1) {
    return {
      coords: standardizedData.map((row) => [Math.round(row[0] * 1000) / 1000, 0]),
      explainedVariance: [100, 0],
      loadings: [{ feature: features[0], pc1: 1, pc2: 0 }],
    };
  }

  // Covariance matrix of standardized features
  const cov: number[][] = Array.from({ length: dims }, () => new Array(dims).fill(0));
  const denom = Math.max(1, n - 1);
  for (let i = 0; i < dims; i++) {
    for (let j = i; j < dims; j++) {
      let sum = 0;
      for (let r = 0; r < n; r++) {
        sum += standardizedData[r][i] * standardizedData[r][j];
      }
      cov[i][j] = sum / denom;
      cov[j][i] = cov[i][j];
    }
  }

  const { eigenvalues, eigenvectors } = jacobiEigen(cov);
  const totalVar = eigenvalues.reduce((s, v) => s + v, 0) || 1;
  const pc1Vec = eigenvectors[0];
  const pc2Vec = eigenvectors[1];

  const coords: Array<[number, number]> = standardizedData.map((row) => {
    let x = 0;
    let y = 0;
    for (let d = 0; d < dims; d++) {
      x += row[d] * pc1Vec[d];
      y += row[d] * pc2Vec[d];
    }
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  });

  const ev1 = Math.round((eigenvalues[0] / totalVar) * 1000) / 10;
  const ev2 = Math.round((eigenvalues[1] / totalVar) * 1000) / 10;

  const loadings: PCALoading[] = features.map((f, idx) => ({
    feature: f,
    pc1: Math.round(pc1Vec[idx] * 1000) / 1000,
    pc2: Math.round(pc2Vec[idx] * 1000) / 1000,
  }));

  return {
    coords,
    explainedVariance: [ev1, ev2],
    loadings,
  };
}

export function findColumnMatch(row: DataRow, patterns: string[]): string | null {
  const keys = Object.keys(row);
  for (const pat of patterns) {
    const found = keys.find((k) => k.toLowerCase() === pat.toLowerCase());
    if (found) return found;
  }
  for (const pat of patterns) {
    const found = keys.find((k) => k.toLowerCase().includes(pat.toLowerCase()));
    if (found) return found;
  }
  return null;
}

function assignDataDrivenLabels(
  clusters: Array<{
    clusterId: number;
    avgRevenue: number;
    avgIncome: number;
    avgSpendingScore: number;
    avgPurchaseFrequency: number;
    avgRecencyDays: number;
    avgTenureMonths: number;
    zScores: Record<string, number>;
    size: number;
  }>,
  globalMeans: {
    revenue: number;
    income: number;
    spending: number;
    frequency: number;
    recency: number;
    tenure: number;
  }
): Array<{ label: string; rationale: string; color: string }> {
  const k = clusters.length;

  // Score each cluster objectively from its empirical z-scores & economic characteristics
  const metrics = clusters.map((c) => {
    const revRel = globalMeans.revenue > 0 ? (c.avgRevenue - globalMeans.revenue) / globalMeans.revenue : 0;
    const incRel = globalMeans.income > 0 ? (c.avgIncome - globalMeans.income) / globalMeans.income : 0;
    const spendRel = globalMeans.spending > 0 ? (c.avgSpendingScore - globalMeans.spending) / globalMeans.spending : 0;
    const freqRel =
      globalMeans.frequency > 0 ? (c.avgPurchaseFrequency - globalMeans.frequency) / globalMeans.frequency : 0;
    const recencyRel = globalMeans.recency > 0 ? (c.avgRecencyDays - globalMeans.recency) / globalMeans.recency : 0;
    const tenureRel = globalMeans.tenure > 0 ? (c.avgTenureMonths - globalMeans.tenure) / globalMeans.tenure : 0;
    const avgFeatureZ =
      Object.values(c.zScores).reduce((s, v) => s + v, 0) / Math.max(1, Object.keys(c.zScores).length);

    return {
      clusterId: c.clusterId,
      valueComposite: revRel * 0.4 + spendRel * 0.3 + freqRel * 0.2 + incRel * 0.1 + avgFeatureZ * 0.1,
      loyaltyComposite: freqRel * 0.45 + tenureRel * 0.35 - recencyRel * 0.2,
      potentialComposite: incRel * 0.55 - freqRel * 0.25 - spendRel * 0.2,
      riskComposite: recencyRel * 0.5 - freqRel * 0.35 - spendRel * 0.15,
      budgetComposite: -incRel * 0.5 - spendRel * 0.3 + freqRel * 0.2,
    };
  });

  const assigned = new Map<number, { label: string; rationale: string; color: string }>();
  const usedLabels = new Set<string>();

  const pickBest = (
    scoreFn: (m: (typeof metrics)[number]) => number,
    label: string,
    color: string,
    rationaleBuilder: (c: (typeof clusters)[number]) => string
  ) => {
    const candidates = metrics
      .filter((m) => !assigned.has(m.clusterId))
      .sort((a, b) => scoreFn(b) - scoreFn(a));
    if (candidates.length === 0) return;
    const winner = clusters.find((c) => c.clusterId === candidates[0].clusterId)!;
    assigned.set(winner.clusterId, {
      label,
      color,
      rationale: rationaleBuilder(winner),
    });
    usedLabels.add(label);
  };

  // Assign labels strictly by empirical centroid rankings
  pickBest(
    (m) => m.valueComposite,
    'High-Value Customers',
    '#0F3D3E',
    (c) =>
      `Highest composite revenue & spending profile (Avg Revenue: ${c.avgRevenue.toLocaleString()}, Spending Score: ${c.avgSpendingScore.toFixed(1)}, Frequency: ${c.avgPurchaseFrequency.toFixed(1)}).`
  );

  if (k >= 2) {
    pickBest(
      (m) => m.riskComposite,
      'At-Risk Customers',
      '#B4433A',
      (c) =>
        `Lowest engagement or elevated recency gap (Frequency: ${c.avgPurchaseFrequency.toFixed(1)}, Recency: ${c.avgRecencyDays.toFixed(0)} days, Spending Score: ${c.avgSpendingScore.toFixed(1)}).`
    );
  }

  if (k >= 3) {
    pickBest(
      (m) => m.loyaltyComposite,
      'Loyal Customers',
      '#1E6B52',
      (c) =>
        `Sustained repeat purchasing and strong retention (Frequency: ${c.avgPurchaseFrequency.toFixed(1)}, Tenure: ${c.avgTenureMonths.toFixed(0)} months, Avg Revenue: ${c.avgRevenue.toLocaleString()}).`
    );
  }

  if (k >= 4) {
    pickBest(
      (m) => m.potentialComposite,
      'Potential Customers',
      '#B08D3B',
      (c) =>
        `Above-average purchasing power with room to expand frequency (Annual Income: ${c.avgIncome.toLocaleString()}, Frequency: ${c.avgPurchaseFrequency.toFixed(1)}).`
    );
  }

  if (k >= 5) {
    pickBest(
      (m) => m.budgetComposite,
      'Budget-Conscious Customers',
      '#5C6F6E',
      (c) =>
        `Cost-sensitive cohort with lower income/ticket size and moderate engagement (Annual Income: ${c.avgIncome.toLocaleString()}, Avg Revenue: ${c.avgRevenue.toLocaleString()}).`
    );
  }

  // Any remaining clusters when k > 5 get descriptive data-grounded tier names
  let extraIdx = 1;
  for (const c of clusters) {
    if (!assigned.has(c.clusterId)) {
      const topZ = Object.entries(c.zScores).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      const driverDesc = topZ
        ? `${topZ[0]} (${topZ[1] >= 0 ? '+' : ''}${topZ[1].toFixed(2)}σ from mean)`
        : 'balanced feature distribution';
      assigned.set(c.clusterId, {
        label: `Core Segment ${extraIdx}`,
        color: CLUSTER_COLORS[(c.clusterId + 3) % CLUSTER_COLORS.length],
        rationale: `Distinct mid-tier cohort primarily differentiated by ${driverDesc}.`,
      });
      extraIdx++;
    }
  }

  return clusters.map((c) => assigned.get(c.clusterId)!);
}

export function runSegmentation(
  rows: DataRow[],
  datasetId: string,
  requestedFeatures: string[],
  requestedK: number
): SegmentationResult {
  if (rows.length < 4) {
    throw new Error('At least 4 valid customer rows are required for K-Means clustering.');
  }

  const features = requestedFeatures.filter((f) => rows.some((r) => parseNumericValue(r[f]) !== null));
  if (features.length < 2) {
    throw new Error('Select at least 2 numerical features for K-Means clustering and 2D PCA.');
  }

  const k = Math.max(2, Math.min(requestedK, Math.min(10, rows.length - 1)));

  // Build numeric matrix and impute any rare missing cell with column mean
  const colMeans = features.map((f) => {
    const vals = rows.map((r) => parseNumericValue(r[f])).filter((v): v is number => v !== null);
    return vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  });

  const rawMatrix: number[][] = rows.map((row) =>
    features.map((f, j) => {
      const val = parseNumericValue(row[f]);
      return val !== null ? val : colMeans[j];
    })
  );

  // StandardScaler
  const means = new Array<number>(features.length).fill(0);
  const stds = new Array<number>(features.length).fill(1);
  for (let j = 0; j < features.length; j++) {
    const m = rawMatrix.reduce((s, r) => s + r[j], 0) / rawMatrix.length;
    const v = rawMatrix.reduce((s, r) => s + (r[j] - m) ** 2, 0) / rawMatrix.length;
    means[j] = m;
    stds[j] = Math.sqrt(v) || 1;
  }

  const standardized = rawMatrix.map((row) => row.map((val, j) => (val - means[j]) / stds[j]));

  // Run K-Means for requested k
  const maxIter = rows.length > 15000 ? 45 : 80;
  const { labels, inertia } = fitKMeans(standardized, k);
  void maxIter;
  const silhouette = computeSilhouette(standardized, labels, k);

  // Elbow Method across k = 2..min(8, n-1) (subsample to max 2000 rows for speed on large datasets)
  const elbowSampleStep = standardized.length > 2000 ? Math.ceil(standardized.length / 2000) : 1;
  const elbowData =
    elbowSampleStep > 1
      ? standardized.filter((_, idx) => idx % elbowSampleStep === 0)
      : standardized;
  const maxElbowK = Math.min(8, elbowData.length - 1);
  const elbowCurve: ElbowPoint[] = [];
  for (let ek = 2; ek <= maxElbowK; ek++) {
    const res = ek === k && elbowSampleStep === 1 ? { labels, inertia } : fitKMeans(elbowData, ek, 4);
    const sil = ek === k && elbowSampleStep === 1 ? silhouette : computeSilhouette(elbowData, res.labels, ek);
    elbowCurve.push({
      k: ek,
      inertia: Math.round(res.inertia * 100) / 100,
      silhouette: sil.overall,
    });
  }

  // PCA 2D Projection
  const pca = computePCA2D(standardized, features);

  // Detect semantic columns in dataset for behavioral characterization
  const sampleRow = rows[0] || {};
  const idCol = findColumnMatch(sampleRow, ['CustomerID', 'customer_id', 'id']);
  const revCol = findColumnMatch(sampleRow, ['TotalRevenue', 'revenue', 'total_spend', 'monetary', 'amount', 'sales']);
  const incCol = findColumnMatch(sampleRow, ['AnnualIncome', 'income', 'salary']);
  const spendCol = findColumnMatch(sampleRow, ['SpendingScore', 'spending_score', 'score', 'spend']);
  const freqCol = findColumnMatch(sampleRow, ['PurchaseFrequency', 'frequency', 'purchases', 'orders']);
  const ageCol = findColumnMatch(sampleRow, ['Age']);
  const genderCol = findColumnMatch(sampleRow, ['Gender', 'sex']);
  const aovCol = findColumnMatch(sampleRow, ['AvgOrderValue', 'aov', 'order_value']);
  const tenureCol = findColumnMatch(sampleRow, ['TenureMonths', 'tenure', 'months']);
  const recencyCol = findColumnMatch(sampleRow, ['LastPurchaseDaysAgo', 'recency', 'days_since']);

  const metricAvg = (col: string | null, rowIndices?: number[]): number => {
    if (!col) return 0;
    const target = rowIndices ? rowIndices.map((idx) => rows[idx]) : rows;
    const vals = target.map((r) => parseNumericValue(r[col])).filter((v): v is number => v !== null);
    return vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  };

  const globalMeans = {
    revenue: metricAvg(revCol),
    income: metricAvg(incCol),
    spending: metricAvg(spendCol),
    frequency: metricAvg(freqCol),
    recency: metricAvg(recencyCol),
    tenure: metricAvg(tenureCol),
  };

  const totalDatasetRevenue = rows.reduce((s, r) => s + (revCol ? parseNumericValue(r[revCol]) ?? 0 : 0), 0);

  // Build raw cluster statistics
  const rawClusters = Array.from({ length: k }, (_, c) => {
    const memberIndices: number[] = [];
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === c) memberIndices.push(i);
    }

    const centroids: Record<string, number> = {};
    const zScores: Record<string, number> = {};
    for (let j = 0; j < features.length; j++) {
      const avgRaw =
        memberIndices.length > 0
          ? memberIndices.reduce((s, idx) => s + rawMatrix[idx][j], 0) / memberIndices.length
          : 0;
      const avgZ =
        memberIndices.length > 0
          ? memberIndices.reduce((s, idx) => s + standardized[idx][j], 0) / memberIndices.length
          : 0;
      centroids[features[j]] = Math.round(avgRaw * 100) / 100;
      zScores[features[j]] = Math.round(avgZ * 1000) / 1000;
    }

    const totalRevenue = memberIndices.reduce(
      (s, idx) => s + (revCol ? parseNumericValue(rows[idx][revCol]) ?? 0 : 0),
      0
    );

    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      clusterId: c,
      size: memberIndices.length,
      percentage: Math.round((memberIndices.length / rows.length) * 1000) / 10,
      silhouetteAvg: silhouette.perCluster[c] ?? 0,
      totalRevenue: r2(totalRevenue),
      revenueShare: totalDatasetRevenue > 0 ? Math.round((totalRevenue / totalDatasetRevenue) * 1000) / 10 : 0,
      avgRevenue: r2(metricAvg(revCol, memberIndices)),
      avgIncome: r2(metricAvg(incCol, memberIndices)),
      avgSpendingScore: r2(metricAvg(spendCol, memberIndices)),
      avgPurchaseFrequency: r2(metricAvg(freqCol, memberIndices)),
      avgAge: r2(metricAvg(ageCol, memberIndices)),
      avgOrderValue: r2(metricAvg(aovCol, memberIndices)),
      avgTenureMonths: r2(metricAvg(tenureCol, memberIndices)),
      avgRecencyDays: r2(metricAvg(recencyCol, memberIndices)),
      centroids,
      zScores,
    };
  });

  const labelAssignments = assignDataDrivenLabels(rawClusters, globalMeans);

  const clusters: ClusterProfile[] = rawClusters
    .map((c, idx) => ({
      ...c,
      label: labelAssignments[idx].label,
      rationale: labelAssignments[idx].rationale,
      color: labelAssignments[idx].color,
    }))
    .sort((a, b) => b.avgRevenue - a.avgRevenue || b.avgSpendingScore - a.avgSpendingScore);

  const clusterLookup = new Map(clusters.map((c) => [c.clusterId, c]));

  // Sample up to 800 points evenly for fast, crisp 2D PCA scatter rendering
  const pcaStep = rows.length > 800 ? Math.ceil(rows.length / 800) : 1;
  const pcaPoints: PCAPoint[] = [];
  for (let idx = 0; idx < rows.length; idx += pcaStep) {
    const row = rows[idx];
    const cid = labels[idx];
    const cl = clusterLookup.get(cid)!;
    const rev = revCol ? parseNumericValue(row[revCol]) ?? 0 : 0;
    const spend = spendCol ? parseNumericValue(row[spendCol]) ?? 0 : 0;
    const inc = incCol ? parseNumericValue(row[incCol]) ?? 0 : 0;
    const freq = freqCol ? parseNumericValue(row[freqCol]) ?? 0 : 0;
    const age = ageCol ? parseNumericValue(row[ageCol]) ?? 0 : 0;
    const gender = genderCol && row[genderCol] ? String(row[genderCol]) : 'Unknown';
    const custId = idCol && row[idCol] ? String(row[idCol]) : `ROW-${idx + 1}`;

    pcaPoints.push({
      rowIndex: idx,
      customerId: custId,
      clusterId: cid,
      segmentLabel: cl.label,
      pc1: pca.coords[idx][0],
      pc2: pca.coords[idx][1],
      revenue: Math.round(rev * 100) / 100,
      spendingScore: Math.round(spend * 100) / 100,
      annualIncome: Math.round(inc * 100) / 100,
      purchaseFrequency: Math.round(freq * 100) / 100,
      age: Math.round(age),
      gender,
    });
  }

  const clusteredPreview = rows.slice(0, 100).map((row, idx) => ({
    ...row,
    ClusterID: labels[idx],
    CustomerSegment: clusterLookup.get(labels[idx])?.label ?? `Cluster ${labels[idx]}`,
    PCA_1: pca.coords[idx][0],
    PCA_2: pca.coords[idx][1],
  }));

  const rowAssignments = rows.map((_row, idx) => ({
    clusterId: labels[idx],
    segmentLabel: clusterLookup.get(labels[idx])?.label ?? `Cluster ${labels[idx]}`,
    pc1: pca.coords[idx][0],
    pc2: pca.coords[idx][1],
  }));

  return {
    datasetId,
    k,
    features,
    silhouetteScore: silhouette.overall,
    inertia: Math.round(inertia * 100) / 100,
    explainedVariance: pca.explainedVariance,
    totalExplainedVariance: Math.round((pca.explainedVariance[0] + pca.explainedVariance[1]) * 10) / 10,
    pcaLoadings: pca.loadings,
    elbowCurve,
    clusters,
    pcaPoints,
    clusteredPreview,
    rowAssignments,
    createdAt: new Date().toISOString(),
  };
}
