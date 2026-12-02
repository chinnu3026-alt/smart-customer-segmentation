import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Download, Play } from 'lucide-react';
import type { DatasetOverview, SegmentationResult, UserPreferences } from '../types/analytics';
import { triggerDownload } from '../utils/api';

interface SegmentationViewProps {
  dataset: DatasetOverview | null;
  segmentation: SegmentationResult | null;
  preferences: UserPreferences;
  onRunSegmentation: (features: string[], k: number) => Promise<void>;
}

export const SegmentationView: React.FC<SegmentationViewProps> = ({
  dataset,
  segmentation,
  preferences,
  onRunSegmentation,
}) => {
  const numericalCols = useMemo(
    () => dataset?.eda.columns.filter((c) => c.inferredType === 'numerical').map((c) => c.name) ?? [],
    [dataset]
  );

  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [kValue, setKValue] = useState<number>(preferences.defaultK || 5);
  const [segmentFilter, setSegmentFilter] = useState<string>('ALL');
  const [training, setTraining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (segmentation) {
      setSelectedFeatures(segmentation.features);
      setKValue(segmentation.k);
    } else if (numericalCols.length >= 2) {
      setSelectedFeatures(numericalCols.slice(0, Math.min(5, numericalCols.length)));
    }
  }, [dataset?.id, segmentation?.k]);

  if (!dataset) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Load or upload a dataset first to train K-Means customer segmentation.
      </div>
    );
  }

  const currency = preferences.currencySymbol || '$';
  const toggleFeature = (col: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(col) ? (prev.length > 2 ? prev.filter((c) => c !== col) : prev) : [...prev, col]
    );
  };

  const handleTrain = async () => {
    if (selectedFeatures.length < 2) {
      setError('Please select at least 2 numerical features.');
      return;
    }
    setTraining(true);
    setError(null);
    try {
      await onRunSegmentation(selectedFeatures, kValue);
      setSegmentFilter('ALL');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clustering failed.');
    } finally {
      setTraining(false);
    }
  };

  const visibleClusters = segmentation
    ? segmentFilter === 'ALL'
      ? segmentation.clusters
      : segmentation.clusters.filter((c) => c.label === segmentFilter)
    : [];

  const filteredPreviewRows = segmentation
    ? segmentation.clusteredPreview
        .filter((r) => segmentFilter === 'ALL' || r.CustomerSegment === segmentFilter)
        .slice(0, 30)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            K-Means Customer Segmentation &amp; PCA
          </h1>
          <p className="text-xs text-[#5C6F6E] mt-1">
            StandardScaler feature normalization, K-Means++ clustering, Silhouette evaluation, and 2D PCA projection
          </p>
        </div>

        <button
          type="button"
          onClick={() => triggerDownload('/api/export/segmented?format=csv')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2E2F] bg-white border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#8C6D23]" />
          Download Segmented CSV
        </button>
      </div>

      {/* Model Configuration Bar */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-7">
            <div className="text-xs font-semibold text-[#0F2E2F] mb-2">
              Clustering Attributes (Select 2+ numerical features)
            </div>
            <div className="flex flex-wrap gap-2">
              {numericalCols.map((col) => {
                const active = selectedFeatures.includes(col);
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => toggleFeature(col)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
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

          <div className="lg:col-span-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#0F2E2F]">Number of Clusters (k)</span>
              <span className="font-mono tabular-nums font-bold text-[#8C6D23]">k = {kValue}</span>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={kValue}
              onChange={(e) => setKValue(Number(e.target.value))}
              className="w-full accent-[#0F3D3E]"
            />
            <div className="flex justify-between text-[10px] font-mono text-[#6E7D7A] mt-0.5">
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6</span>
              <span>7</span>
              <span>8</span>
            </div>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="button"
              disabled={training}
              onClick={handleTrain}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F3D3E] text-[#FAF7F2] text-xs font-semibold rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-[#E5CE8E]" />
              {training ? 'Training...' : 'Train K-Means'}
            </button>
          </div>
        </div>

        {error && (
          <div className="text-xs text-[#8F2D26] bg-[#FDF2F2] border border-[#E6B8B5] rounded-lg px-3 py-2">
            {error}
          </div>
        )}
      </div>

      {segmentation && (
        <>
          {/* Evaluation KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Silhouette Score</div>
              <div className="text-2xl font-display font-semibold text-[#0F3D3E] tabular-nums mt-1">
                {segmentation.silhouetteScore.toFixed(3)}
              </div>
              <div className="text-[11px] text-[#6E7D7A] mt-1">
                {segmentation.silhouetteScore >= 0.45
                  ? 'Strong cluster separation'
                  : segmentation.silhouetteScore >= 0.25
                  ? 'Moderate cluster structure'
                  : 'Overlapping segment boundaries'}
              </div>
            </div>

            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">WCSS Inertia</div>
              <div className="text-2xl font-display font-semibold text-[#0F2E2F] tabular-nums mt-1">
                {segmentation.inertia.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#6E7D7A] mt-1">Within-cluster sum of squares</div>
            </div>

            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">PCA 2D Explained Variance</div>
              <div className="text-2xl font-display font-semibold text-[#8C6D23] tabular-nums mt-1">
                {segmentation.totalExplainedVariance}%
              </div>
              <div className="text-[11px] text-[#6E7D7A] mt-1 tabular-nums">
                PC1: {segmentation.explainedVariance[0]}% · PC2: {segmentation.explainedVariance[1]}%
              </div>
            </div>

            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Active Model Configuration</div>
              <div className="text-2xl font-display font-semibold text-[#0F2E2F] tabular-nums mt-1">
                {segmentation.k} Segments
              </div>
              <div className="text-[11px] text-[#6E7D7A] mt-1 truncate">
                {segmentation.features.length} standardized features
              </div>
            </div>
          </div>

          {/* Segment Filter Controls */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-[#E4DDD0] rounded-xl px-4 py-3">
            <button
              type="button"
              onClick={() => setSegmentFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                segmentFilter === 'ALL'
                  ? 'bg-[#0F3D3E] text-[#FAF7F2]'
                  : 'bg-[#F3EFE6] text-[#3D5252] hover:text-[#0F2E2F]'
              }`}
            >
              All Clusters
            </button>
            {segmentation.clusters.map((c) => (
              <button
                key={c.clusterId}
                type="button"
                onClick={() => setSegmentFilter(c.label)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  segmentFilter === c.label
                    ? 'bg-[#B08D3B] text-[#0A2526] font-semibold'
                    : 'bg-[#F3EFE6] text-[#3D5252] hover:text-[#0F2E2F]'
                }`}
              >
                {c.label} ({c.size})
              </button>
            ))}
          </div>

          {/* PCA Scatter Plot + Elbow Curve */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#E4DDD0] rounded-xl p-5">
              <div className="mb-3">
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  PCA 2D Cluster Projection
                </h2>
                <p className="text-xs text-[#5C6F6E] mt-0.5">
                  Customers projected onto Principal Component 1 ({segmentation.explainedVariance[0]}%) vs Principal Component 2 ({segmentation.explainedVariance[1]}%)
                </p>
              </div>

              <div className="h-[330px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" />
                    <XAxis
                      type="number"
                      dataKey="pc1"
                      name="PC1"
                      tick={{ fontSize: 11, fill: '#3D5252' }}
                      label={{ value: 'PC1', position: 'insideBottom', offset: -8, fontSize: 11, fill: '#5C6F6E' }}
                    />
                    <YAxis
                      type="number"
                      dataKey="pc2"
                      name="PC2"
                      tick={{ fontSize: 11, fill: '#3D5252' }}
                      label={{ value: 'PC2', angle: -90, position: 'insideLeft', fontSize: 11, fill: '#5C6F6E' }}
                    />
                    <ZAxis range={[45, 45]} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const pt = payload[0].payload as SegmentationResult['pcaPoints'][number];
                        return (
                          <div className="bg-[#FAF7F2] border border-[#E4DDD0] rounded-lg p-3 shadow-sm text-xs space-y-1">
                            <div className="font-semibold text-[#0F3D3E]">
                              {pt.customerId} · {pt.segmentLabel}
                            </div>
                            <div className="text-[#3D5252] font-mono tabular-nums">
                              Revenue: {currency}{pt.revenue.toLocaleString()}
                            </div>
                            <div className="text-[#3D5252] font-mono tabular-nums">
                              Spending Score: {pt.spendingScore} · Freq: {pt.purchaseFrequency}
                            </div>
                            <div className="text-[#5C6F6E] font-mono tabular-nums">
                              PC1: {pt.pc1.toFixed(2)}, PC2: {pt.pc2.toFixed(2)}
                            </div>
                          </div>
                        );
                      }}
                    />
                    {visibleClusters.map((c) => (
                      <Scatter
                        key={c.clusterId}
                        name={c.label}
                        data={segmentation.pcaPoints.filter((p) => p.clusterId === c.clusterId)}
                        fill={c.color}
                      />
                    ))}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl p-5">
              <div className="mb-3">
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  Elbow Method &amp; Silhouette Evaluation
                </h2>
                <p className="text-xs text-[#5C6F6E] mt-0.5">
                  WCSS Inertia and Silhouette coefficient across k = 2 to {segmentation.elbowCurve[segmentation.elbowCurve.length - 1]?.k ?? 8}
                </p>
              </div>

              <div className="h-[330px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={segmentation.elbowCurve} margin={{ top: 10, right: 12, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" />
                    <XAxis dataKey="k" tick={{ fontSize: 11, fill: '#3D5252' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#0F3D3E' }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 1]}
                      tick={{ fontSize: 11, fill: '#8C6D23' }}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E4DDD0', backgroundColor: '#FAF7F2', fontSize: '12px' }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="inertia"
                      name="WCSS Inertia"
                      stroke="#0F3D3E"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="silhouette"
                      name="Silhouette Score"
                      stroke="#B08D3B"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Data-Driven Segment Profiles */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleClusters.map((c) => (
              <div key={c.clusterId} className="bg-white border border-[#E4DDD0] rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                      <h3 className="text-sm font-semibold text-[#0F2E2F] truncate">
                        {c.label}
                      </h3>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#5C6F6E] shrink-0">
                      {c.size} ({c.percentage}%)
                    </span>
                  </div>

                  <p className="text-xs text-[#3D5252] mt-2.5 leading-relaxed">{c.rationale}</p>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-4 pt-3 border-t border-[#EFEAE0] text-xs">
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Avg Revenue</div>
                    <div className="font-mono tabular-nums font-semibold text-[#0F3D3E]">
                      {currency}{c.avgRevenue.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Revenue Share</div>
                    <div className="font-mono tabular-nums font-semibold text-[#8C6D23]">
                      {c.revenueShare}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Avg Spending Score</div>
                    <div className="font-mono tabular-nums text-[#0F2E2F]">{c.avgSpendingScore}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Avg Frequency</div>
                    <div className="font-mono tabular-nums text-[#0F2E2F]">{c.avgPurchaseFrequency}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Avg Income</div>
                    <div className="font-mono tabular-nums text-[#0F2E2F]">
                      {currency}{c.avgIncome.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6E7D7A]">Cluster Silhouette</div>
                    <div className="font-mono tabular-nums text-[#0F2E2F]">{c.silhouetteAvg.toFixed(3)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Cluster Centroids Comparison + PCA Loadings */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#E4DDD0] rounded-xl p-5">
              <h2 className="text-base font-display font-semibold text-[#0F2E2F] mb-3">
                Segment Comparison (Average Revenue)
              </h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={visibleClusters} margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#3D5252' }}
                      interval={0}
                      angle={-10}
                      textAnchor="end"
                      height={44}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#3D5252' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E4DDD0', backgroundColor: '#FAF7F2', fontSize: '12px' }}
                    />
                    <Bar dataKey="avgRevenue" name="Avg Revenue" radius={[4, 4, 0, 0]}>
                      {visibleClusters.map((c) => (
                        <Cell key={c.clusterId} fill={c.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E4DDD0]">
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  PCA Feature Loadings
                </h2>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2.5 px-4">Feature</th>
                    <th className="py-2.5 px-4 text-right">PC1 Weight</th>
                    <th className="py-2.5 px-4 text-right">PC2 Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {segmentation.pcaLoadings.map((l) => (
                    <tr key={l.feature}>
                      <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{l.feature}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                        {l.pc1.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                        {l.pc2.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cluster Assignments Preview */}
          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4DDD0] flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  Cluster Assignments Table (Sample)
                </h2>
                <p className="text-xs text-[#5C6F6E] mt-0.5">
                  Showing {filteredPreviewRows.length} assigned records with PCA coordinates
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#FAF7F2] border-b border-[#E4DDD0]">
                  <tr className="text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2.5 px-4">Customer ID</th>
                    <th className="py-2.5 px-4">Assigned Segment</th>
                    {segmentation.features.slice(0, 4).map((f) => (
                      <th key={f} className="py-2.5 px-3 text-right">
                        {f}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right">PC1</th>
                    <th className="py-2.5 px-4 text-right">PC2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {filteredPreviewRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#FAF7F2]">
                      <td className="py-2 px-4 font-mono text-[#0F3D3E]">
                        {String(row.CustomerID ?? row.customer_id ?? `ROW-${idx + 1}`)}
                      </td>
                      <td className="py-2 px-4 font-medium text-[#0F2E2F]">
                        {String(row.CustomerSegment)}
                      </td>
                      {segmentation.features.slice(0, 4).map((f) => (
                        <td key={f} className="py-2 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                          {row[f] !== null && row[f] !== undefined ? Number(row[f]).toLocaleString() : '—'}
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                        {Number(row.PCA_1).toFixed(2)}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">
                        {Number(row.PCA_2).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
