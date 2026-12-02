import type {
  CategoricalSummary,
  CellValue,
  ColumnProfile,
  ColumnType,
  CorrelationMatrix,
  DataRow,
  EDAResult,
  HistogramBin,
  NumericalSummary,
} from '../src/types/analytics.ts';

export function isMissingValue(v: CellValue | undefined): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'number') return Number.isNaN(v) || !Number.isFinite(v);
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    return t === '' || t === 'null' || t === 'nan' || t === 'na' || t === 'n/a' || t === 'none';
  }
  return false;
}

export function parseNumericValue(v: CellValue | undefined): number | null {
  if (isMissingValue(v)) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const cleaned = String(v).trim().replace(/[$,%\s]/g, '').replace(/,/g, '');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function isLikelyIdentifier(name: string, values: CellValue[]): boolean {
  const lower = name.toLowerCase();
  if (
    lower === 'id' ||
    lower.endsWith('id') ||
    lower.endsWith('_id') ||
    lower.includes('customer_id') ||
    lower.includes('customerid') ||
    lower.includes('email') ||
    lower.includes('phone') ||
    lower.includes('name')
  ) {
    return true;
  }
  const nonMissing = values.filter((v) => !isMissingValue(v));
  if (nonMissing.length === 0) return false;
  const uniqueCount = new Set(nonMissing.map((v) => String(v).trim())).size;
  const numericCount = nonMissing.filter((v) => parseNumericValue(v) !== null).length;
  if (numericCount < nonMissing.length * 0.5 && uniqueCount / nonMissing.length > 0.9 && nonMissing.length > 10) {
    return true;
  }
  return false;
}

export function inferColumnType(name: string, rows: DataRow[]): ColumnType {
  const values = rows.map((r) => r[name]);
  const nonMissing = values.filter((v) => !isMissingValue(v));
  if (nonMissing.length === 0) return 'categorical';

  if (isLikelyIdentifier(name, nonMissing)) {
    return 'identifier';
  }

  const lower = name.toLowerCase();
  if (lower.includes('date') || lower.includes('timestamp') || lower.includes('created_at')) {
    const validDates = nonMissing.filter((v) => !Number.isNaN(Date.parse(String(v))) && parseNumericValue(v) === null);
    if (validDates.length > nonMissing.length * 0.7) return 'date';
  }

  const numericCount = nonMissing.filter((v) => parseNumericValue(v) !== null).length;
  if (numericCount >= nonMissing.length * 0.8) {
    return 'numerical';
  }

  return 'categorical';
}

export function countDuplicates(rows: DataRow[]): number {
  const seen = new Set<string>();
  let dupes = 0;
  for (const row of rows) {
    const key = JSON.stringify(row);
    if (seen.has(key)) dupes++;
    else seen.add(key);
  }
  return dupes;
}

export function profileColumns(rows: DataRow[]): ColumnProfile[] {
  if (rows.length === 0) return [];
  const colSet = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row)) colSet.add(k);
  }
  const columns = Array.from(colSet);

  return columns.map((name) => {
    const values = rows.map((r) => r[name]);
    const missingCount = values.filter((v) => isMissingValue(v)).length;
    const nonMissing = values.filter((v) => !isMissingValue(v));
    const uniqueCount = new Set(nonMissing.map((v) => String(v).trim())).size;
    const inferredType = inferColumnType(name, rows);

    // Count inconsistent formatting (trailing/leading spaces or mixed casing variants for categoricals)
    let inconsistentCount = 0;
    if (inferredType === 'categorical') {
      const canonicalCounts = new Map<string, Set<string>>();
      for (const v of nonMissing) {
        const raw = String(v);
        const trimmed = raw.trim();
        const canon = trimmed.toLowerCase();
        if (raw !== trimmed) inconsistentCount++;
        if (!canonicalCounts.has(canon)) canonicalCounts.set(canon, new Set());
        canonicalCounts.get(canon)!.add(trimmed);
      }
      for (const variants of canonicalCounts.values()) {
        if (variants.size > 1) {
          inconsistentCount += variants.size - 1;
        }
      }
    } else if (inferredType === 'numerical') {
      for (const v of nonMissing) {
        if (typeof v === 'string' && parseNumericValue(v) !== null) {
          inconsistentCount++;
        }
      }
    }

    return {
      name,
      inferredType,
      missingCount,
      missingPercent: rows.length > 0 ? Math.round((missingCount / rows.length) * 1000) / 10 : 0,
      uniqueCount,
      inconsistentCount,
      sampleValues: nonMissing.slice(0, 5),
    };
  });
}

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computeNumericalSummary(column: string, rows: DataRow[]): NumericalSummary | null {
  const nums: number[] = [];
  let missing = 0;
  for (const r of rows) {
    const val = parseNumericValue(r[column]);
    if (val === null) {
      missing++;
    } else {
      nums.push(val);
    }
  }
  if (nums.length === 0) return null;

  const sorted = [...nums].sort((a, b) => a - b);
  const count = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / count;
  const variance =
    count > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1) : 0;
  const std = Math.sqrt(variance);
  const min = sorted[0];
  const max = sorted[count - 1];
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outlierCount = sorted.filter((v) => v < lowerFence || v > upperFence).length;

  let skewness = 0;
  if (std > 0 && count > 2) {
    const m3 = sorted.reduce((acc, v) => acc + ((v - mean) / std) ** 3, 0) / count;
    skewness = m3;
  }

  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    column,
    count,
    missing,
    mean: r2(mean),
    std: r2(std),
    min: r2(min),
    q1: r2(q1),
    median: r2(median),
    q3: r2(q3),
    max: r2(max),
    iqr: r2(iqr),
    skewness: r2(skewness),
    outlierCount,
    lowerFence: r2(lowerFence),
    upperFence: r2(upperFence),
  };
}

export function buildHistogram(column: string, rows: DataRow[], binCount = 10): HistogramBin[] {
  const vals: number[] = [];
  for (const r of rows) {
    const n = parseNumericValue(r[column]);
    if (n !== null) vals.push(n);
  }
  if (vals.length === 0) return [];

  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min === max) {
    return [
      {
        range: `${Math.round(min * 100) / 100}`,
        min,
        max,
        count: vals.length,
        percent: 100,
      },
    ];
  }

  const effectiveBins = Math.min(binCount, Math.max(4, Math.ceil(Math.sqrt(vals.length))));
  const width = (max - min) / effectiveBins;
  const bins: HistogramBin[] = Array.from({ length: effectiveBins }, (_, i) => {
    const bMin = min + i * width;
    const bMax = i === effectiveBins - 1 ? max : min + (i + 1) * width;
    const fmt = (x: number) =>
      Math.abs(x) >= 1000 ? `${Math.round(x / 100) / 10}k` : `${Math.round(x * 10) / 10}`;
    return {
      range: `${fmt(bMin)}–${fmt(bMax)}`,
      min: Math.round(bMin * 100) / 100,
      max: Math.round(bMax * 100) / 100,
      count: 0,
      percent: 0,
    };
  });

  for (const v of vals) {
    let idx = Math.floor((v - min) / width);
    if (idx >= effectiveBins) idx = effectiveBins - 1;
    if (idx < 0) idx = 0;
    bins[idx].count++;
  }

  for (const b of bins) {
    b.percent = Math.round((b.count / vals.length) * 1000) / 10;
  }
  return bins;
}

export function computePearsonMatrix(columns: string[], rows: DataRow[]): CorrelationMatrix {
  const activeCols = columns.slice(0, 12);
  const n = activeCols.length;
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const pairs: Array<[number, number]> = [];
      for (const row of rows) {
        const a = parseNumericValue(row[activeCols[i]]);
        const b = parseNumericValue(row[activeCols[j]]);
        if (a !== null && b !== null) pairs.push([a, b]);
      }
      let corr = 0;
      if (pairs.length > 2) {
        const meanA = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
        const meanB = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
        let num = 0;
        let denA = 0;
        let denB = 0;
        for (const [a, b] of pairs) {
          const da = a - meanA;
          const db = b - meanB;
          num += da * db;
          denA += da * da;
          denB += db * db;
        }
        const denom = Math.sqrt(denA * denB);
        corr = denom > 0 ? Math.round((num / denom) * 1000) / 1000 : 0;
      }
      matrix[i][j] = corr;
      matrix[j][i] = corr;
    }
  }
  return { columns: activeCols, matrix };
}

export function computeEDA(rows: DataRow[]): EDAResult {
  const columns = profileColumns(rows);
  const duplicateCount = countDuplicates(rows);
  const missingTotal = columns.reduce((acc, c) => acc + c.missingCount, 0);

  const numericalCols = columns.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
  const categoricalCols = columns.filter((c) => c.inferredType === 'categorical').map((c) => c.name);

  const numericalSummaries: NumericalSummary[] = [];
  const histograms: Record<string, HistogramBin[]> = {};

  for (const col of numericalCols) {
    const summary = computeNumericalSummary(col, rows);
    if (summary) numericalSummaries.push(summary);
    histograms[col] = buildHistogram(col, rows, 10);
  }

  const categoricalSummaries: CategoricalSummary[] = categoricalCols.map((col) => {
    const counts = new Map<string, number>();
    let missing = 0;
    let totalValid = 0;
    for (const r of rows) {
      const val = r[col];
      if (isMissingValue(val)) {
        missing++;
      } else {
        totalValid++;
        const key = String(val).trim();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    return {
      column: col,
      count: totalValid,
      missing,
      unique: sorted.length,
      topValue: sorted[0]?.[0] ?? 'N/A',
      topCount: sorted[0]?.[1] ?? 0,
      distribution: sorted.slice(0, 12).map(([value, count]) => ({
        value,
        count,
        percent: totalValid > 0 ? Math.round((count / totalValid) * 1000) / 10 : 0,
      })),
    };
  });

  const correlations = computePearsonMatrix(numericalCols, rows);

  return {
    rowCount: rows.length,
    columnCount: columns.length,
    duplicateCount,
    missingTotal,
    columns,
    numericalSummaries,
    categoricalSummaries,
    histograms,
    correlations,
  };
}
