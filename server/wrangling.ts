import type {
  CleaningComparison,
  CleaningConfig,
  CleaningLogEntry,
  DataRow,
  OutlierDetail,
} from '../src/types/analytics.ts';
import {
  computeNumericalSummary,
  countDuplicates,
  isMissingValue,
  parseNumericValue,
  profileColumns,
  quantile,
} from './stats.ts';

function canonicalCategoryLabel(raw: string, colName: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  const lower = trimmed.toLowerCase();
  if (colName.toLowerCase().includes('gender') || colName.toLowerCase() === 'sex') {
    if (lower === 'm' || lower === 'male' || lower === 'man') return 'Male';
    if (lower === 'f' || lower === 'female' || lower === 'woman') return 'Female';
    if (lower === 'nb' || lower === 'non-binary' || lower === 'nonbinary') return 'Non-Binary';
  }
  return trimmed
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

function countAllOutliers(rows: DataRow[], numericalCols: string[], iqrMult = 1.5): { total: number; details: OutlierDetail[] } {
  let total = 0;
  const details: OutlierDetail[] = [];

  for (const col of numericalCols) {
    const nums = rows
      .map((r) => parseNumericValue(r[col]))
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    if (nums.length < 4) continue;
    const q1 = quantile(nums, 0.25);
    const q3 = quantile(nums, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - iqrMult * iqr;
    const upperFence = q3 + iqrMult * iqr;
    const outliers = nums.filter((v) => v < lowerFence || v > upperFence);
    total += outliers.length;
    if (outliers.length > 0) {
      details.push({
        column: col,
        lowerFence: Math.round(lowerFence * 100) / 100,
        upperFence: Math.round(upperFence * 100) / 100,
        outlierCount: outliers.length,
        sampleOutliers: outliers.slice(0, 5),
      });
    }
  }
  return { total, details };
}

export function applyDataCleaning(
  originalRows: DataRow[],
  config: CleaningConfig
): { cleanedRows: DataRow[]; comparison: CleaningComparison } {
  const originalProfiles = profileColumns(originalRows);
  const originalNumCols = originalProfiles.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
  const beforeMissing = originalProfiles.reduce((s, c) => s + c.missingCount, 0);
  const beforeDuplicates = countDuplicates(originalRows);
  const beforeOutlierReport = countAllOutliers(originalRows, originalNumCols, config.iqrMultiplier || 1.5);

  let working: DataRow[] = originalRows.map((r) => ({ ...r }));
  const operationsApplied: CleaningLogEntry[] = [];

  // 1. Column Selection
  const allCols = originalProfiles.map((c) => c.name);
  const keepCols =
    config.selectedColumns && config.selectedColumns.length > 0
      ? config.selectedColumns.filter((c) => allCols.includes(c))
      : allCols;

  if (keepCols.length > 0 && keepCols.length < allCols.length) {
    const dropped = allCols.filter((c) => !keepCols.includes(c));
    working = working.map((row) => {
      const next: DataRow = {};
      for (const col of keepCols) next[col] = row[col] ?? null;
      return next;
    });
    operationsApplied.push({
      operation: 'Column Selection',
      details: `Retained ${keepCols.length} columns; excluded ${dropped.join(', ')}`,
      affectedRows: working.length,
      affectedColumns: dropped,
    });
  }

  let currentProfiles = profileColumns(working);

  // 2. Fix Inconsistent Values (trimming, gender aliases, casing normalization)
  if (config.fixInconsistentValues) {
    const catCols = currentProfiles.filter((c) => c.inferredType === 'categorical').map((c) => c.name);
    let touchedCells = 0;
    const touchedCols = new Set<string>();

    for (const row of working) {
      for (const col of catCols) {
        const val = row[col];
        if (!isMissingValue(val) && typeof val === 'string') {
          const normalized = canonicalCategoryLabel(val, col);
          if (normalized !== val) {
            row[col] = normalized;
            touchedCells++;
            touchedCols.add(col);
          }
        }
      }
    }
    operationsApplied.push({
      operation: 'Standardize Inconsistent Values',
      details: `Trimmed whitespace and unified categorical aliases/casing across ${touchedCells} cells`,
      affectedRows: touchedCells,
      affectedColumns: Array.from(touchedCols),
    });
  }

  // 3. Data Type Correction
  if (config.correctDataTypes) {
    const numCols = currentProfiles.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
    let coercedCount = 0;
    const touchedCols = new Set<string>();

    for (const row of working) {
      for (const col of numCols) {
        const val = row[col];
        if (isMissingValue(val)) {
          if (val !== null) {
            row[col] = null;
          }
          continue;
        }
        if (typeof val !== 'number') {
          const parsed = parseNumericValue(val);
          if (parsed !== null) {
            row[col] = parsed;
            coercedCount++;
            touchedCols.add(col);
          } else {
            row[col] = null;
            coercedCount++;
            touchedCols.add(col);
          }
        }
      }
    }
    operationsApplied.push({
      operation: 'Data Type Correction',
      details: `Coerced ${coercedCount} values to clean numeric/null types`,
      affectedRows: coercedCount,
      affectedColumns: Array.from(touchedCols),
    });
  }

  // 4. Duplicate Detection and Removal
  if (config.removeDuplicates) {
    const seen = new Set<string>();
    const deduped: DataRow[] = [];
    for (const row of working) {
      const key = JSON.stringify(row);
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(row);
      }
    }
    const removed = working.length - deduped.length;
    working = deduped;
    operationsApplied.push({
      operation: 'Duplicate Removal',
      details: `Removed ${removed} exact duplicate record(s)`,
      affectedRows: removed,
      affectedColumns: keepCols,
    });
  }

  currentProfiles = profileColumns(working);

  // 5. Missing Value Treatment
  if (config.missingStrategy && config.missingStrategy !== 'none') {
    const activeCols = currentProfiles.map((c) => c.name);
    const numCols = currentProfiles.filter((c) => c.inferredType === 'numerical').map((c) => c.name);

    if (config.missingStrategy === 'drop') {
      const before = working.length;
      working = working.filter((row) => activeCols.every((col) => !isMissingValue(row[col])));
      const dropped = before - working.length;
      operationsApplied.push({
        operation: 'Missing Value Treatment (Drop Rows)',
        details: `Dropped ${dropped} row(s) containing missing values`,
        affectedRows: dropped,
        affectedColumns: activeCols,
      });
    } else {
      const fillValues: Record<string, string | number> = {};
      const touchedCols: string[] = [];
      let imputedCells = 0;

      for (const col of activeCols) {
        const isNum = numCols.includes(col);
        if (isNum && (config.missingStrategy === 'mean' || config.missingStrategy === 'median')) {
          const summary = computeNumericalSummary(col, working);
          if (summary) {
            fillValues[col] = config.missingStrategy === 'mean' ? summary.mean : summary.median;
          }
        } else {
          // Mode fallback for categoricals or explicit mode strategy
          const counts = new Map<string, number>();
          for (const r of working) {
            if (!isMissingValue(r[col])) {
              const key = String(r[col]);
              counts.set(key, (counts.get(key) ?? 0) + 1);
            }
          }
          let bestKey = '';
          let bestCount = -1;
          for (const [k, c] of counts.entries()) {
            if (c > bestCount) {
              bestCount = c;
              bestKey = k;
            }
          }
          if (bestKey !== '') {
            fillValues[col] = isNum ? Number(bestKey) : bestKey;
          }
        }
      }

      for (const row of working) {
        for (const col of activeCols) {
          if (isMissingValue(row[col]) && fillValues[col] !== undefined) {
            row[col] = fillValues[col];
            imputedCells++;
            if (!touchedCols.includes(col)) touchedCols.push(col);
          }
        }
      }

      operationsApplied.push({
        operation: `Missing Value Imputation (${config.missingStrategy.toUpperCase()})`,
        details: `Imputed ${imputedCells} missing cell(s) using column ${config.missingStrategy} (mode for categoricals)`,
        affectedRows: imputedCells,
        affectedColumns: touchedCols,
      });
    }
  }

  currentProfiles = profileColumns(working);
  const currentNumCols = currentProfiles.filter((c) => c.inferredType === 'numerical').map((c) => c.name);

  // 6. Outlier Detection & Treatment (IQR Method)
  if (config.outlierStrategy && config.outlierStrategy !== 'none') {
    const mult = config.iqrMultiplier || 1.5;
    const fences: Record<string, { lower: number; upper: number }> = {};

    for (const col of currentNumCols) {
      const nums = working
        .map((r) => parseNumericValue(r[col]))
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);
      if (nums.length >= 4) {
        const q1 = quantile(nums, 0.25);
        const q3 = quantile(nums, 0.75);
        const iqr = q3 - q1;
        fences[col] = {
          lower: q1 - mult * iqr,
          upper: q3 + mult * iqr,
        };
      }
    }

    if (config.outlierStrategy === 'cap') {
      let cappedCount = 0;
      const touchedCols = new Set<string>();
      for (const row of working) {
        for (const [col, fence] of Object.entries(fences)) {
          const val = parseNumericValue(row[col]);
          if (val !== null) {
            if (val < fence.lower) {
              row[col] = Math.round(fence.lower * 100) / 100;
              cappedCount++;
              touchedCols.add(col);
            } else if (val > fence.upper) {
              row[col] = Math.round(fence.upper * 100) / 100;
              cappedCount++;
              touchedCols.add(col);
            }
          }
        }
      }
      operationsApplied.push({
        operation: `IQR Outlier Winsorization (${mult}x IQR)`,
        details: `Capped ${cappedCount} extreme numerical value(s) to upper/lower IQR fences`,
        affectedRows: cappedCount,
        affectedColumns: Array.from(touchedCols),
      });
    } else if (config.outlierStrategy === 'remove') {
      const before = working.length;
      working = working.filter((row) => {
        for (const [col, fence] of Object.entries(fences)) {
          const val = parseNumericValue(row[col]);
          if (val !== null && (val < fence.lower || val > fence.upper)) {
            return false;
          }
        }
        return true;
      });
      const removed = before - working.length;
      operationsApplied.push({
        operation: `IQR Outlier Removal (${mult}x IQR)`,
        details: `Removed ${removed} record(s) exceeding ${mult}x IQR fence thresholds`,
        affectedRows: removed,
        affectedColumns: Object.keys(fences),
      });
    }
  }

  // 7. Log1p Data Transformation (for selected skewed columns)
  if (config.logTransformColumns && config.logTransformColumns.length > 0) {
    const validLogCols = config.logTransformColumns.filter((c) => currentNumCols.includes(c));
    if (validLogCols.length > 0) {
      for (const row of working) {
        for (const col of validLogCols) {
          const val = parseNumericValue(row[col]);
          if (val !== null) {
            row[`${col}_Log`] = Math.round(Math.log1p(Math.max(0, val)) * 10000) / 10000;
          }
        }
      }
      operationsApplied.push({
        operation: 'Log1p Transformation',
        details: `Created log-transformed features (${validLogCols.map((c) => `${c}_Log`).join(', ')})`,
        affectedRows: working.length,
        affectedColumns: validLogCols,
      });
    }
  }

  // 8. Categorical Encoding (Label or One-Hot)
  currentProfiles = profileColumns(working);
  if (config.categoricalEncoding && config.categoricalEncoding !== 'none') {
    const catCols = currentProfiles.filter((c) => c.inferredType === 'categorical').map((c) => c.name);
    const createdCols: string[] = [];

    if (config.categoricalEncoding === 'label') {
      for (const col of catCols) {
        const categories = Array.from(
          new Set(working.map((r) => (isMissingValue(r[col]) ? 'Unknown' : String(r[col]).trim())))
        ).sort();
        const mapping = new Map(categories.map((c, idx) => [c, idx]));
        const encodedCol = `${col}_Encoded`;
        createdCols.push(encodedCol);
        for (const row of working) {
          const key = isMissingValue(row[col]) ? 'Unknown' : String(row[col]).trim();
          row[encodedCol] = mapping.get(key) ?? 0;
        }
      }
      operationsApplied.push({
        operation: 'Categorical Label Encoding',
        details: `Generated integer-encoded columns: ${createdCols.join(', ')}`,
        affectedRows: working.length,
        affectedColumns: createdCols,
      });
    } else if (config.categoricalEncoding === 'onehot') {
      for (const col of catCols) {
        const categories = Array.from(
          new Set(working.map((r) => (isMissingValue(r[col]) ? 'Unknown' : String(r[col]).trim())))
        )
          .sort()
          .slice(0, 8);
        for (const cat of categories) {
          const ohCol = `${col}_${cat.replace(/[^a-zA-Z0-9]/g, '_')}`;
          createdCols.push(ohCol);
          for (const row of working) {
            const key = isMissingValue(row[col]) ? 'Unknown' : String(row[col]).trim();
            row[ohCol] = key === cat ? 1 : 0;
          }
        }
      }
      operationsApplied.push({
        operation: 'Categorical One-Hot Encoding',
        details: `Generated ${createdCols.length} binary dummy feature columns`,
        affectedRows: working.length,
        affectedColumns: createdCols,
      });
    }
  }

  // 9. Numerical Normalization (Standard Z-Score or Min-Max) - creates _Norm columns to preserve interpretable originals
  if (config.numericalNormalization && config.numericalNormalization !== 'none') {
    const baseNumCols = currentProfiles
      .filter((c) => c.inferredType === 'numerical' && !c.name.endsWith('_Encoded'))
      .map((c) => c.name);
    const normCols: string[] = [];

    for (const col of baseNumCols) {
      const vals = working.map((r) => parseNumericValue(r[col])).filter((v): v is number => v !== null);
      if (vals.length === 0) continue;
      const normName = `${col}_Scaled`;
      normCols.push(normName);

      if (config.numericalNormalization === 'standard') {
        const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
        const std = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length) || 1;
        for (const row of working) {
          const v = parseNumericValue(row[col]);
          row[normName] = v !== null ? Math.round(((v - mean) / std) * 10000) / 10000 : null;
        }
      } else {
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const range = max - min || 1;
        for (const row of working) {
          const v = parseNumericValue(row[col]);
          row[normName] = v !== null ? Math.round(((v - min) / range) * 10000) / 10000 : null;
        }
      }
    }

    operationsApplied.push({
      operation:
        config.numericalNormalization === 'standard'
          ? 'Z-Score Standardization (StandardScaler)'
          : 'Min-Max Normalization [0, 1]',
      details: `Added normalized features (${normCols.slice(0, 4).join(', ')}${normCols.length > 4 ? '...' : ''})`,
      affectedRows: working.length,
      affectedColumns: normCols,
    });
  }

  const afterProfiles = profileColumns(working);
  const afterNumCols = afterProfiles.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
  const afterMissing = afterProfiles.reduce((s, c) => s + c.missingCount, 0);
  const afterDuplicates = countDuplicates(working);
  const afterOutlierReport = countAllOutliers(working, afterNumCols, config.iqrMultiplier || 1.5);

  return {
    cleanedRows: working,
    comparison: {
      beforeRows: originalRows.length,
      afterRows: working.length,
      beforeCols: originalProfiles.length,
      afterCols: afterProfiles.length,
      beforeMissing,
      afterMissing,
      beforeDuplicates,
      afterDuplicates,
      beforeOutliers: beforeOutlierReport.total,
      afterOutliers: afterOutlierReport.total,
      operationsApplied,
      outlierDetails: beforeOutlierReport.details,
      sampleBefore: originalRows.slice(0, 8),
      sampleAfter: working.slice(0, 8),
      cleanedColumns: afterProfiles,
      usingCleaned: true,
    },
  };
}
