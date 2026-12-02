import React, { useEffect, useState } from 'react';
import { Check, Download, Eye, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { CleaningComparison, CleaningConfig, DatasetOverview } from '../types/analytics';
import { api, triggerDownload } from '../utils/api';

interface CleaningViewProps {
  dataset: DatasetOverview | null;
  onDatasetUpdated: () => Promise<void>;
}

export const CleaningView: React.FC<CleaningViewProps> = ({ dataset, onDatasetUpdated }) => {
  const [config, setConfig] = useState<CleaningConfig>({
    removeDuplicates: true,
    fixInconsistentValues: true,
    correctDataTypes: true,
    missingStrategy: 'median',
    outlierStrategy: 'cap',
    iqrMultiplier: 1.5,
    categoricalEncoding: 'none',
    numericalNormalization: 'none',
    logTransformColumns: [],
    selectedColumns: [],
    confirmed: false,
  });

  const [previewData, setPreviewData] = useState<CleaningComparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (dataset) {
      setConfig((prev) => ({
        ...prev,
        selectedColumns: dataset.eda.columns.map((c) => c.name),
        confirmed: false,
      }));
      setPreviewData(dataset.cleaningComparison);
    }
  }, [dataset?.id]);

  if (!dataset) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Upload or load a dataset first to configure data wrangling and cleaning operations.
      </div>
    );
  }

  const allColumns = dataset.eda.columns.map((c) => c.name);
  const numericalColumns = dataset.eda.columns
    .filter((c) => c.inferredType === 'numerical')
    .map((c) => c.name);

  const toggleColumn = (col: string) => {
    setConfig((prev) => {
      const exists = prev.selectedColumns.includes(col);
      const next = exists
        ? prev.selectedColumns.filter((c) => c !== col)
        : [...prev.selectedColumns, col];
      return { ...prev, selectedColumns: next.length >= 2 ? next : prev.selectedColumns };
    });
  };

  const toggleLogCol = (col: string) => {
    setConfig((prev) => ({
      ...prev,
      logTransformColumns: prev.logTransformColumns.includes(col)
        ? prev.logTransformColumns.filter((c) => c !== col)
        : [...prev.logTransformColumns, col],
    }));
  };

  const handlePreview = async () => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const comparison = await api.previewCleaning({ ...config, confirmed: false });
      setPreviewData(comparison);
      setStatusMessage('Preview generated. Original dataset remains untouched until you confirm.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    if (!config.confirmed) {
      setError('Please check the confirmation box before applying cleaning transformations.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      await api.applyCleaning(config);
      await onDatasetUpdated();
      setStatusMessage('Cleaned dataset snapshot saved. Original raw dataset remains preserved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply data cleaning.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevert = async () => {
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      await api.revertCleaning();
      await onDatasetUpdated();
      setStatusMessage('Reverted active workspace back to the original raw dataset.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revert dataset.');
    } finally {
      setBusy(false);
    }
  };

  const activeComparison = previewData ?? dataset.cleaningComparison;
  const sampleCols = activeComparison.sampleAfter[0]
    ? Object.keys(activeComparison.sampleAfter[0]).slice(0, 8)
    : allColumns.slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            Data Wrangling &amp; Cleaning Pipeline
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6F6E] mt-1">
            <span>Active State: {dataset.usingCleaned ? 'Cleaned Snapshot' : 'Original Raw Data'}</span>
            <span aria-hidden="true">·</span>
            <span>Original raw records are always preserved</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {dataset.usingCleaned && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRevert}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2E2F] bg-white border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#8C6D23]" />
              Revert to Original
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerDownload('/api/export/cleaned?format=csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2E2F] bg-white border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#8C6D23]" />
            Download Cleaned CSV
          </button>
          <button
            type="button"
            onClick={() => triggerDownload('/api/export/cleaned?format=xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#E5CE8E]" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Pipeline Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#EFEAE0]">
            <SlidersHorizontal className="w-4 h-4 text-[#B08D3B]" />
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Select Preprocessing Operations
            </h2>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.removeDuplicates}
                onChange={(e) => setConfig({ ...config, removeDuplicates: e.target.checked })}
                className="mt-0.5 rounded border-[#D5CCB9] accent-[#0F3D3E]"
              />
              <div>
                <div className="text-xs font-medium text-[#0F2E2F]">Duplicate Detection &amp; Removal</div>
                <div className="text-[11px] text-[#5C6F6E]">
                  Identifies and drops exact duplicate customer rows ({dataset.eda.duplicateCount} detected)
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.fixInconsistentValues}
                onChange={(e) => setConfig({ ...config, fixInconsistentValues: e.target.checked })}
                className="mt-0.5 rounded border-[#D5CCB9] accent-[#0F3D3E]"
              />
              <div>
                <div className="text-xs font-medium text-[#0F2E2F]">Standardize Inconsistent Values</div>
                <div className="text-[11px] text-[#5C6F6E]">
                  Trims whitespace and harmonizes casing &amp; aliases (e.g. "m" / "FEMALE" to "Male" / "Female")
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.correctDataTypes}
                onChange={(e) => setConfig({ ...config, correctDataTypes: e.target.checked })}
                className="mt-0.5 rounded border-[#D5CCB9] accent-[#0F3D3E]"
              />
              <div>
                <div className="text-xs font-medium text-[#0F2E2F]">Data Type Correction</div>
                <div className="text-[11px] text-[#5C6F6E]">
                  Coerces numeric strings/currency formatting into clean floats and canonical nulls
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFEAE0]">
            <div>
              <label className="block text-xs font-medium text-[#3D5252] mb-1">
                Missing Value Treatment
              </label>
              <select
                value={config.missingStrategy}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    missingStrategy: e.target.value as CleaningConfig['missingStrategy'],
                  })
                }
                className="w-full text-xs border border-[#E4DDD0] rounded-lg px-2.5 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
              >
                <option value="none">Leave Unchanged</option>
                <option value="median">Impute Median (Mode for Cat.)</option>
                <option value="mean">Impute Mean (Mode for Cat.)</option>
                <option value="mode">Impute Mode (Most Frequent)</option>
                <option value="drop">Drop Rows with Missing</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D5252] mb-1">
                IQR Outlier Treatment
              </label>
              <select
                value={config.outlierStrategy}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    outlierStrategy: e.target.value as CleaningConfig['outlierStrategy'],
                  })
                }
                className="w-full text-xs border border-[#E4DDD0] rounded-lg px-2.5 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
              >
                <option value="none">Leave Outliers Unchanged</option>
                <option value="cap">Cap at IQR Fences (Winsorize)</option>
                <option value="remove">Remove Outlier Rows</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D5252] mb-1">
                Categorical Encoding
              </label>
              <select
                value={config.categoricalEncoding}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    categoricalEncoding: e.target.value as CleaningConfig['categoricalEncoding'],
                  })
                }
                className="w-full text-xs border border-[#E4DDD0] rounded-lg px-2.5 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
              >
                <option value="none">None (Keep Text Labels)</option>
                <option value="label">Label Encoding (_Encoded)</option>
                <option value="onehot">One-Hot Encoding (Dummies)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D5252] mb-1">
                Numerical Normalization
              </label>
              <select
                value={config.numericalNormalization}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    numericalNormalization: e.target.value as CleaningConfig['numericalNormalization'],
                  })
                }
                className="w-full text-xs border border-[#E4DDD0] rounded-lg px-2.5 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
              >
                <option value="none">None (Scale in ML Step)</option>
                <option value="standard">Z-Score StandardScaler (_Scaled)</option>
                <option value="minmax">Min-Max [0, 1] (_Scaled)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EFEAE0] space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-[#3D5252]">IQR Multiplier</span>
                <span className="font-mono tabular-nums text-[#0F3D3E] font-semibold">{config.iqrMultiplier}x IQR</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={3.0}
                step={0.5}
                value={config.iqrMultiplier}
                onChange={(e) => setConfig({ ...config, iqrMultiplier: Number(e.target.value) })}
                className="w-full accent-[#0F3D3E]"
              />
            </div>

            <div>
              <div className="text-xs font-medium text-[#3D5252] mb-1.5">
                Log1p Skewness Transformation (Optional)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {numericalColumns.slice(0, 6).map((col) => {
                  const active = config.logTransformColumns.includes(col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleLogCol(col)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-[#0F3D3E] text-[#FAF7F2] border-[#0F3D3E]'
                          : 'bg-[#FAF7F2] text-[#3D5252] border-[#E4DDD0] hover:bg-[#F3EFE6]'
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-[#3D5252] mb-1.5">
                Column Selection ({config.selectedColumns.length}/{allColumns.length})
              </div>
              <div className="max-h-28 overflow-y-auto border border-[#E4DDD0] rounded-lg p-2 grid grid-cols-2 gap-1.5 bg-[#FAF7F2]">
                {allColumns.map((col) => (
                  <label key={col} className="flex items-center gap-1.5 text-[11px] text-[#3D5252] cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={config.selectedColumns.includes(col)}
                      onChange={() => toggleColumn(col)}
                      className="rounded border-[#D5CCB9] accent-[#0F3D3E]"
                    />
                    <span className="truncate">{col}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E4DDD0] space-y-3">
            <label className="flex items-start gap-2 cursor-pointer bg-[#FAF7F2] border border-[#E4DDD0] rounded-lg p-2.5">
              <input
                type="checkbox"
                checked={config.confirmed}
                onChange={(e) => setConfig({ ...config, confirmed: e.target.checked })}
                className="mt-0.5 rounded border-[#D5CCB9] accent-[#0F3D3E]"
              />
              <span className="text-[11px] text-[#3D5252] leading-snug">
                I confirm applying these wrangling transformations to generate the cleaned dataset snapshot (original raw data remains preserved).
              </span>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2E2F] bg-white border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] disabled:opacity-50"
              >
                <Eye className="w-3.5 h-3.5 text-[#8C6D23]" />
                Preview Impact
              </button>
              <button
                type="button"
                disabled={busy || !config.confirmed}
                onClick={handleApply}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-[#E5CE8E]" />
                Apply Cleaning
              </button>
            </div>

            {error && (
              <div className="text-xs text-[#8F2D26] bg-[#FDF2F2] border border-[#E6B8B5] rounded-lg px-3 py-2">
                {error}
              </div>
            )}
            {statusMessage && (
              <div className="text-xs text-[#1E6B52] bg-[#F2F9F5] border border-[#BBDAC9] rounded-lg px-3 py-2">
                {statusMessage}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Before-and-After Comparison & Diagnostics */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4DDD0]">
              <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                Before &amp; After Wrangling Comparison
              </h2>
              <p className="text-xs text-[#5C6F6E] mt-0.5">
                Quantitative verification of row retention, missingness, duplicates, and IQR outliers
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2.5 px-4">Quality Dimension</th>
                    <th className="py-2.5 px-4 text-right">Before Cleaning</th>
                    <th className="py-2.5 px-4 text-right">After Cleaning</th>
                    <th className="py-2.5 px-4 text-right">Net Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-xs">
                  {[
                    {
                      label: 'Total Records',
                      before: activeComparison.beforeRows,
                      after: activeComparison.afterRows,
                    },
                    {
                      label: 'Total Attributes',
                      before: activeComparison.beforeCols,
                      after: activeComparison.afterCols,
                    },
                    {
                      label: 'Missing Cells',
                      before: activeComparison.beforeMissing,
                      after: activeComparison.afterMissing,
                    },
                    {
                      label: 'Duplicate Rows',
                      before: activeComparison.beforeDuplicates,
                      after: activeComparison.afterDuplicates,
                    },
                    {
                      label: 'IQR Outliers Flagged',
                      before: activeComparison.beforeOutliers,
                      after: activeComparison.afterOutliers,
                    },
                  ].map((row) => {
                    const delta = row.after - row.before;
                    return (
                      <tr key={row.label} className="hover:bg-[#FAF7F2]">
                        <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{row.label}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">
                          {row.before.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F3D3E] font-semibold">
                          {row.after.toLocaleString()}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                            delta === 0 ? 'text-[#6E7D7A]' : delta < 0 ? 'text-[#1E6B52]' : 'text-[#8C6D23]'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4DDD0]">
              <h3 className="text-sm font-semibold text-[#0F2E2F]">
                IQR Outlier Detection Report
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2 px-4">Column</th>
                    <th className="py-2 px-4 text-right">Lower Fence</th>
                    <th className="py-2 px-4 text-right">Upper Fence</th>
                    <th className="py-2 px-4 text-right">Outliers</th>
                    <th className="py-2 px-4">Sample Outlier Values</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-xs">
                  {activeComparison.outlierDetails.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-[#5C6F6E]">
                        No values fell outside the {config.iqrMultiplier}x IQR fences.
                      </td>
                    </tr>
                  ) : (
                    activeComparison.outlierDetails.map((d) => (
                      <tr key={d.column}>
                        <td className="py-2 px-4 font-medium text-[#0F2E2F]">{d.column}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">
                          {d.lowerFence.toLocaleString()}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">
                          {d.upperFence.toLocaleString()}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-[#8C6D23] font-semibold">
                          {d.outlierCount}
                        </td>
                        <td className="py-2 px-4 font-mono text-[11px] text-[#5C6F6E]">
                          {d.sampleOutliers.map((v) => v.toLocaleString()).join(', ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F2E2F] mb-3">
              Transformation Log
            </h3>
            {activeComparison.operationsApplied.length === 0 ? (
              <p className="text-xs text-[#5C6F6E]">
                No operations executed yet. Select options on the left and click Preview Impact or Apply Cleaning.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFEAE0] text-xs">
                {activeComparison.operationsApplied.map((op, i) => (
                  <li key={i} className="py-2 flex items-start justify-between gap-4">
                    <div>
                      <div className="font-medium text-[#0F2E2F]">{op.operation}</div>
                      <div className="text-[#5C6F6E] mt-0.5">{op.details}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[#0F3D3E] shrink-0">
                      {op.affectedRows} affected
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4DDD0]">
              <h3 className="text-sm font-semibold text-[#0F2E2F]">
                Transformed Output Sample (First 8 Rows)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                    {sampleCols.map((c) => (
                      <th key={c} className="py-2 px-3 whitespace-nowrap">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-xs">
                  {activeComparison.sampleAfter.map((row, idx) => (
                    <tr key={idx}>
                      {sampleCols.map((c) => (
                        <td
                          key={c}
                          className={`py-2 px-3 whitespace-nowrap ${
                            typeof row[c] === 'number' ? 'font-mono tabular-nums text-[#0F2E2F]' : 'text-[#3D5252]'
                          }`}
                        >
                          {row[c] === null || row[c] === undefined ? 'null' : String(row[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
