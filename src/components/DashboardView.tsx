import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
import { ArrowRight, ArrowUpRight, Database, Layers, TrendingUp, Users } from 'lucide-react';
import type {
  AnalysisHistoryItem,
  BehaviorAnalysisResult,
  DatasetOverview,
  SegmentationResult,
  UserPreferences,
} from '../types/analytics';
import type { NavSection } from './Sidebar';

interface DashboardViewProps {
  dataset: DatasetOverview | null;
  segmentation: SegmentationResult | null;
  behavior: BehaviorAnalysisResult | null;
  history: AnalysisHistoryItem[];
  preferences: UserPreferences;
  onNavigate: (section: NavSection) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dataset,
  segmentation,
  behavior,
  history,
  preferences,
  onNavigate,
}) => {
  const [selectedSegmentFilter, setSelectedSegmentFilter] = useState<string>('ALL');
  const currency = preferences.currencySymbol || '$';

  const fmtMoney = (n: number) =>
    `${currency}${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

  const filteredClusters = useMemo(() => {
    if (!segmentation) return [];
    if (selectedSegmentFilter === 'ALL') return segmentation.clusters;
    return segmentation.clusters.filter((c) => c.label === selectedSegmentFilter);
  }, [segmentation, selectedSegmentFilter]);

  if (!dataset || !behavior) {
    return (
      <div className="bg-[#FDFBF7] border border-[#E4DDD0] rounded-2xl p-12 text-center max-w-2xl mx-auto mt-8">
        <Database className="w-10 h-10 text-[#0F3D3E] mx-auto mb-4" />
        <h2 className="text-2xl font-display font-semibold text-[#0F2E2F]">
          No Active Customer Dataset
        </h2>
        <p className="text-sm text-[#4A6161] mt-2 max-w-md mx-auto leading-relaxed">
          Upload a CSV or Excel customer dataset, or load the built-in retail ledger to compute segmentation and behavioural telemetry.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F3D3E] text-[#FAF7F2] text-sm font-medium rounded-lg hover:bg-[#0A2C2D] transition-colors"
        >
          Go to Dataset Upload
          <ArrowRight className="w-4 h-4 text-[#E5CE8E]" />
        </button>
      </div>
    );
  }

  const kpiCards = [
    {
      label: 'Total Customers',
      value: behavior.totalCustomers.toLocaleString(),
      subtext: `${dataset.usingCleaned ? 'Cleaned snapshot' : 'Raw dataset'} · ${dataset.columnCount} columns`,
    },
    {
      label: 'Total Revenue',
      value: fmtMoney(behavior.totalRevenue),
      subtext: `Top 20% drive ${behavior.top20RevenueShare}% of revenue`,
    },
    {
      label: 'Avg Customer Spending',
      value: fmtMoney(behavior.avgCustomerSpending),
      subtext: `Avg order value ${fmtMoney(behavior.avgOrderValue)}`,
    },
    {
      label: 'Avg Purchase Frequency',
      value: `${behavior.avgPurchaseFrequency.toFixed(1)}`,
      subtext: 'Orders per customer record',
    },
    {
      label: 'Customer Segments',
      value: segmentation ? `${segmentation.k}` : '—',
      subtext: segmentation ? `Silhouette ${segmentation.silhouetteScore}` : 'Pending clustering',
    },
    {
      label: 'High-Value Customers',
      value: behavior.highValueCount.toLocaleString(),
      subtext:
        behavior.totalCustomers > 0
          ? `${((behavior.highValueCount / behavior.totalCustomers) * 100).toFixed(1)}% of active base`
          : 'Top revenue tier',
    },
  ];

  const distributionData = (segmentation?.clusters ?? []).map((c) => ({
    name: c.label,
    value: c.size,
    percentage: c.percentage,
    color: c.color,
    revenue: c.totalRevenue,
  }));

  return (
    <div className="space-y-6">
      {/* Teal Treasury Editorial Hero & Live Ledger Split */}
      <section className="bg-[#0F3D3E] text-[#FAF7F2] rounded-2xl border border-[#174647] p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5CE8E]">
              <span>{dataset.name}</span>
              <span aria-hidden="true">·</span>
              <span>{dataset.filename}</span>
              <span aria-hidden="true">·</span>
              <span>{dataset.usingCleaned ? 'Preprocessed Snapshot' : 'Raw Ingestion'}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-display font-semibold tracking-tight text-[#FAF7F2] leading-[1.15] [text-wrap:balance]">
              Precision Customer Segmentation &amp; Revenue Intelligence
            </h1>

            <p className="text-sm text-[#D2DDD9] max-w-2xl leading-relaxed">
              Interactive data wrangling, K-Means++ clustering, PCA dimensionality reduction, and Gemini-grounded strategic recommendations unified in one analytical ledger.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('segmentation')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#B08D3B] text-[#0A2526] rounded-lg hover:bg-[#C29E47] transition-colors whitespace-nowrap"
              >
                Configure K-Means Model
                <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#FAF7F2] border border-white/20 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Synthesize AI Insights
              </button>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#E5CE8E] hover:text-white transition-colors whitespace-nowrap"
              >
                Upload New Dataset
              </button>
            </div>
          </div>

          {/* Interactive Hero Telemetry Card (Teal Treasury Workbench Preview) */}
          <div className="lg:col-span-5 bg-[#FAF7F2] text-[#0F2E2F] rounded-xl border border-[#E4DDD0] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4DDD0] pb-3">
              <div>
                <div className="text-[11px] font-medium text-[#5C6F6E]">Active Portfolio Revenue</div>
                <div className="text-2xl font-display font-bold text-[#0F3D3E] tabular-nums mt-0.5">
                  {fmtMoney(behavior.totalRevenue)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium text-[#5C6F6E]">Silhouette / PCA</div>
                <div className="text-sm font-mono font-semibold text-[#8C6D23] tabular-nums mt-0.5">
                  {segmentation ? `${segmentation.silhouetteScore} · ${segmentation.totalExplainedVariance}%` : 'Pending'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {(segmentation?.clusters ?? []).slice(0, 3).map((cluster) => (
                <div
                  key={cluster.clusterId}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-[#EFEAE0] last:border-b-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: cluster.color }}
                    />
                    <span className="font-medium text-[#0F2E2F] truncate">{cluster.label}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                    <span className="text-[#5C6F6E]">{cluster.size}</span>
                    <span className="font-semibold text-[#0F3D3E]">{cluster.revenueShare}% rev</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-[#E4DDD0] rounded-xl p-4 flex flex-col justify-between"
          >
            <div className="text-xs font-medium text-[#5C6F6E] truncate">{kpi.label}</div>
            <div className="text-2xl font-display font-semibold text-[#0F3D3E] tabular-nums mt-2">
              {kpi.value}
            </div>
            <div className="text-[11px] text-[#6E7D7A] mt-2 leading-snug">{kpi.subtext}</div>
          </div>
        ))}
      </div>

      {/* Segment Filter Bar */}
      {segmentation && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E4DDD0] rounded-xl px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0F3D3E]">
            <Layers className="w-4 h-4 text-[#B08D3B]" />
            <span>Filter Dashboard Segments</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSegmentFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedSegmentFilter === 'ALL'
                  ? 'bg-[#0F3D3E] text-[#FAF7F2]'
                  : 'bg-[#F3EFE6] text-[#3D5252] hover:text-[#0F2E2F]'
              }`}
            >
              All Segments ({segmentation.k})
            </button>
            {segmentation.clusters.map((c) => (
              <button
                key={c.clusterId}
                type="button"
                onClick={() => setSelectedSegmentFilter(c.label)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedSegmentFilter === c.label
                    ? 'bg-[#B08D3B] text-[#0A2526] font-semibold'
                    : 'bg-[#F3EFE6] text-[#3D5252] hover:text-[#0F2E2F]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Primary Charts Row: Customer Distribution + Revenue by Segment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                Customer Segment Distribution
              </h2>
              <p className="text-xs text-[#5C6F6E] mt-0.5">
                Proportional headcount across K-Means clusters
              </p>
            </div>
            <Users className="w-4 h-4 text-[#8C6D23]" />
          </div>

          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distributionData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={2}
                >
                  {distributionData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color}
                      opacity={
                        selectedSegmentFilter === 'ALL' || selectedSegmentFilter === entry.name
                          ? 1
                          : 0.25
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value).toLocaleString()} customers`,
                    String(name),
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 pt-3 border-t border-[#EFEAE0]">
            {distributionData.map((d) => (
              <div key={d.name} className="flex items-center justify-between text-xs py-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: d.color }}
                  />
                  <span className="text-[#3D5252] truncate">{d.name}</span>
                </div>
                <span className="font-mono tabular-nums text-[#0F3D3E] font-medium ml-2">
                  {d.value} ({d.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                Revenue Contribution by Segment
              </h2>
              <p className="text-xs text-[#5C6F6E] mt-0.5">
                Total and average revenue generated per customer cluster
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#8C6D23]" />
          </div>

          <div className="h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={filteredClusters}
                margin={{ top: 10, right: 16, left: 8, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#3D5252' }}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#3D5252' }}
                  tickFormatter={(v) => `${currency}${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: unknown) => [fmtMoney(Number(value)), 'Total Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="totalRevenue" radius={[6, 6, 0, 0]}>
                  {filteredClusters.map((c) => (
                    <Cell key={c.clusterId} fill={c.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Charts Row: Spending Trends + Purchase Behaviour Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Customer Spending Trends Across Tenure
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Average revenue trajectory by customer relationship tenure
            </p>
          </div>

          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={
                  behavior.tenureTrend.length > 0
                    ? behavior.tenureTrend
                    : behavior.spendingByAgeGroup.map((d) => ({
                        tenureBucket: d.group,
                        avgRevenue: d.avgRevenue,
                        avgFrequency: d.avgSpending,
                      }))
                }
                margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="revTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F3D3E" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0F3D3E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis dataKey="tenureBucket" tick={{ fontSize: 11, fill: '#3D5252' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#3D5252' }}
                  tickFormatter={(v) => fmtMoney(Number(v))}
                />
                <Tooltip
                  formatter={(value: unknown) => [fmtMoney(Number(value)), 'Avg Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avgRevenue"
                  stroke="#0F3D3E"
                  strokeWidth={2}
                  fill="url(#revTrendFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Purchase Behaviour Distribution
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Customer count and average revenue by order frequency tier
            </p>
          </div>

          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={behavior.frequencyDistribution}
                margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#3D5252' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#3D5252' }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#8C6D23' }}
                  tickFormatter={(v) => fmtMoney(Number(v))}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                  }}
                />
                <Bar yAxisId="left" dataKey="customers" name="Customers" fill="#0F3D3E" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="right" dataKey="avgRevenue" name="Avg Revenue" fill="#B08D3B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Analysis History (Persisted in SQLite) */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DDD0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Recent Analysis Ledger
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Persistent SQLite execution log of clustering and dataset runs
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-semibold text-[#0F3D3E] hover:text-[#B08D3B] transition-colors"
          >
            Export Reports
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                <th className="py-2.5 px-4">Dataset</th>
                <th className="py-2.5 px-4 text-right">Clusters (k)</th>
                <th className="py-2.5 px-4">Features</th>
                <th className="py-2.5 px-4 text-right">Silhouette</th>
                <th className="py-2.5 px-4 text-right">Customers</th>
                <th className="py-2.5 px-4 text-right">Total Revenue</th>
                <th className="py-2.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-xs">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#5C6F6E]">
                    No historical runs recorded yet.
                  </td>
                </tr>
              ) : (
                history.slice(0, 8).map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF7F2] transition-colors">
                    <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{item.datasetName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                      {item.k}
                    </td>
                    <td className="py-2.5 px-4 text-[#5C6F6E] max-w-[260px] truncate">
                      {item.features.join(', ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F3D3E] font-semibold">
                      {item.silhouetteScore.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                      {item.totalCustomers.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F2E2F] font-medium">
                      {fmtMoney(item.totalRevenue)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#6E7D7A]">
                      {new Date(item.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
