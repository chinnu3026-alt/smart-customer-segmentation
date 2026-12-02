import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DatasetOverview } from '../types/analytics';

interface EDAViewProps {
  dataset: DatasetOverview | null;
}

const CAT_COLORS = ['#0F3D3E', '#1E6B52', '#B08D3B', '#5C6F6E', '#B4433A', '#2C5E5A', '#8C6D23'];

function correlationBg(r: number): string {
  const abs = Math.min(1, Math.abs(r));
  if (r >= 0) {
    return `rgba(15, 61, 62, ${0.08 + abs * 0.78})`;
  }
  return `rgba(180, 67, 58, ${0.08 + abs * 0.78})`;
}

export const EDAView: React.FC<EDAViewProps> = ({ dataset }) => {
  const numericalCols = dataset?.eda.numericalSummaries.map((s) => s.column) ?? [];
  const categoricalCols = dataset?.eda.categoricalSummaries.map((s) => s.column) ?? [];

  const [selectedHistCol, setSelectedHistCol] = useState<string>('');
  const [selectedCatCol, setSelectedCatCol] = useState<string>('');

  const activeHistCol = useMemo(() => {
    if (selectedHistCol && numericalCols.includes(selectedHistCol)) return selectedHistCol;
    return numericalCols[0] ?? '';
  }, [selectedHistCol, numericalCols]);

  const activeCatCol = useMemo(() => {
    if (selectedCatCol && categoricalCols.includes(selectedCatCol)) return selectedCatCol;
    return categoricalCols[0] ?? '';
  }, [selectedCatCol, categoricalCols]);

  if (!dataset) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Load or upload a dataset first to inspect exploratory data analysis.
      </div>
    );
  }

  const { eda } = dataset;

  const priorityCols = ['Age', 'AnnualIncome', 'SpendingScore', 'PurchaseFrequency', 'TotalRevenue'];
  const coreHistCols = priorityCols.filter((c) => eda.histograms[c]);
  const extraHistCols = numericalCols.filter((c) => !coreHistCols.includes(c));
  const displayedHistCols = [...coreHistCols, ...extraHistCols].slice(0, 4);

  const activeCatSummary = eda.categoricalSummaries.find((c) => c.column === activeCatCol);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            Exploratory Data Analysis (EDA)
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6F6E] mt-1">
            <span>{eda.rowCount.toLocaleString()} records</span>
            <span aria-hidden="true">·</span>
            <span>{eda.numericalSummaries.length} numerical features</span>
            <span aria-hidden="true">·</span>
            <span>{eda.categoricalSummaries.length} categorical features</span>
            <span aria-hidden="true">·</span>
            <span>{dataset.usingCleaned ? 'Cleaned Data' : 'Original Raw Data'}</span>
          </div>
        </div>
      </div>

      {/* Interactive Custom Histogram + Categorical Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                Interactive Attribute Distribution
              </h2>
              <p className="text-xs text-[#5C6F6E] mt-0.5">
                Inspect frequency histogram for any numerical variable
              </p>
            </div>
            <select
              value={activeHistCol}
              onChange={(e) => setSelectedHistCol(e.target.value)}
              className="text-xs border border-[#E4DDD0] rounded-lg px-3 py-1.5 bg-[#FAF7F2] text-[#0F2E2F]"
            >
              {numericalCols.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={eda.histograms[activeHistCol] ?? []}
                margin={{ top: 10, right: 12, left: 0, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis
                  dataKey="range"
                  tick={{ fontSize: 10, fill: '#3D5252' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={44}
                />
                <YAxis tick={{ fontSize: 11, fill: '#3D5252' }} />
                <Tooltip
                  formatter={(value: unknown) => [`${value} records`, 'Count']}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E4DDD0', backgroundColor: '#FAF7F2', fontSize: '12px' }}
                />
                <Bar dataKey="count" fill="#0F3D3E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                Categorical Breakdown
              </h2>
              <p className="text-xs text-[#5C6F6E] mt-0.5">
                Gender, region, or category shares
              </p>
            </div>
            <select
              value={activeCatCol}
              onChange={(e) => setSelectedCatCol(e.target.value)}
              className="text-xs border border-[#E4DDD0] rounded-lg px-3 py-1.5 bg-[#FAF7F2] text-[#0F2E2F]"
            >
              {categoricalCols.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          {activeCatSummary ? (
            <>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeCatSummary.distribution}
                      dataKey="count"
                      nameKey="value"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {activeCatSummary.distribution.map((entry, idx) => (
                        <Cell key={entry.value} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        `${val} (${((Number(val) / Math.max(1, activeCatSummary.count)) * 100).toFixed(1)}%)`,
                        String(name),
                      ]}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E4DDD0', backgroundColor: '#FAF7F2', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2 pt-2 border-t border-[#EFEAE0] max-h-24 overflow-y-auto">
                {activeCatSummary.distribution.map((d, idx) => (
                  <div key={d.value} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CAT_COLORS[idx % CAT_COLORS.length] }}
                      />
                      <span className="text-[#3D5252]">{d.value}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[#0F3D3E]">
                      {d.count} ({d.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#5C6F6E] py-12 text-center">
              No categorical columns found in this dataset.
            </div>
          )}
        </div>
      </div>

      {/* Multi-Attribute Histograms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {displayedHistCols.map((col, idx) => (
          <div key={col} className="bg-white border border-[#E4DDD0] rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#0F2E2F]">
                {col} Distribution
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#5C6F6E]">
                Mean:{' '}
                {eda.numericalSummaries.find((s) => s.column === col)?.mean.toLocaleString()}
              </span>
            </div>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eda.histograms[col] ?? []} margin={{ top: 6, right: 8, left: -10, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                  <XAxis
                    dataKey="range"
                    tick={{ fontSize: 10, fill: '#3D5252' }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={38}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#3D5252' }} />
                  <Tooltip
                    formatter={(v: unknown) => [`${v} customers`, col]}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #E4DDD0', backgroundColor: '#FAF7F2', fontSize: '12px' }}
                  />
                  <Bar dataKey="count" fill={idx % 2 === 0 ? '#0F3D3E' : '#B08D3B'} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* Pearson Correlation Heatmap */}
      {eda.correlations.columns.length >= 2 && (
        <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Pearson Correlation Matrix Heatmap
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Pairwise linear correlation coefficients (−1.00 inverse to +1.00 positive)
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-2 text-left text-[11px] font-semibold text-[#5C6F6E]" />
                  {eda.correlations.columns.map((col) => (
                    <th
                      key={col}
                      className="p-2 text-center text-[11px] font-semibold text-[#3D5252] max-w-[96px] truncate"
                      title={col}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {eda.correlations.columns.map((rowCol, i) => (
                  <tr key={rowCol}>
                    <td className="p-2 pr-3 font-medium text-[#0F2E2F] whitespace-nowrap">
                      {rowCol}
                    </td>
                    {eda.correlations.matrix[i].map((val, j) => {
                      const highContrast = Math.abs(val) > 0.55;
                      return (
                        <td
                          key={`${i}-${j}`}
                          style={{ backgroundColor: correlationBg(val) }}
                          title={`${rowCol} vs ${eda.correlations.columns[j]}: r = ${val}`}
                          className={`p-2 text-center font-mono tabular-nums border border-white min-w-[64px] ${
                            highContrast ? 'text-[#FAF7F2] font-semibold' : 'text-[#0F2E2F]'
                          }`}
                        >
                          {val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Numerical Summaries Table */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DDD0]">
          <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
            Numerical Statistical Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                <th className="py-2.5 px-4">Feature</th>
                <th className="py-2.5 px-3 text-right">Count</th>
                <th className="py-2.5 px-3 text-right">Mean</th>
                <th className="py-2.5 px-3 text-right">Std Dev</th>
                <th className="py-2.5 px-3 text-right">Min</th>
                <th className="py-2.5 px-3 text-right">Q1 (25%)</th>
                <th className="py-2.5 px-3 text-right">Median</th>
                <th className="py-2.5 px-3 text-right">Q3 (75%)</th>
                <th className="py-2.5 px-3 text-right">Max</th>
                <th className="py-2.5 px-3 text-right">IQR</th>
                <th className="py-2.5 px-3 text-right">Skew</th>
                <th className="py-2.5 px-4 text-right">Outliers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-xs">
              {eda.numericalSummaries.map((s) => (
                <tr key={s.column} className="hover:bg-[#FAF7F2]">
                  <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{s.column}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">{s.count}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F3D3E] font-semibold">
                    {s.mean.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.std.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.min.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.q1.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F2E2F]">
                    {s.median.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.q3.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.max.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.iqr.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C6F6E]">
                    {s.skewness.toFixed(2)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      s.outlierCount > 0 ? 'text-[#8C6D23] font-semibold' : 'text-[#6E7D7A]'
                    }`}
                  >
                    {s.outlierCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Categorical Summaries Table */}
      {eda.categoricalSummaries.length > 0 && (
        <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4DDD0]">
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Categorical Statistical Summary
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                  <th className="py-2.5 px-4">Attribute</th>
                  <th className="py-2.5 px-4 text-right">Valid Count</th>
                  <th className="py-2.5 px-4 text-right">Missing</th>
                  <th className="py-2.5 px-4 text-right">Cardinality</th>
                  <th className="py-2.5 px-4">Mode (Top Category)</th>
                  <th className="py-2.5 px-4 text-right">Top Frequency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] text-xs">
                {eda.categoricalSummaries.map((c) => (
                  <tr key={c.column} className="hover:bg-[#FAF7F2]">
                    <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{c.column}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">{c.count}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">{c.missing}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">{c.unique}</td>
                    <td className="py-2.5 px-4 text-[#0F3D3E] font-medium">{c.topValue}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">{c.topCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
