import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search } from 'lucide-react';
import type { BehaviorAnalysisResult, UserPreferences } from '../types/analytics';

interface BehaviourViewProps {
  behavior: BehaviorAnalysisResult | null;
  preferences: UserPreferences;
}

export const BehaviourView: React.FC<BehaviourViewProps> = ({ behavior, preferences }) => {
  const [segmentFilter, setSegmentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const currency = preferences.currencySymbol || '$';

  const fmtMoney = (n: number | null) =>
    n === null ? '—' : `${currency}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  const segments = useMemo(() => {
    if (!behavior) return [];
    return behavior.segmentComparisons.map((s) => s.segment);
  }, [behavior]);

  const filteredTopCustomers = useMemo(() => {
    if (!behavior) return [];
    return behavior.topCustomers.filter((c) => {
      if (segmentFilter !== 'ALL' && c.segment !== segmentFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.customerId.toLowerCase().includes(q) ||
          c.segment.toLowerCase().includes(q) ||
          c.region.toLowerCase().includes(q) ||
          c.preferredCategory.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [behavior, segmentFilter, searchQuery]);

  if (!behavior) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Load a dataset to inspect customer behaviour analytics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
          Customer Behaviour &amp; Revenue Attribution
        </h1>
        <p className="text-xs text-[#5C6F6E] mt-1">
          Purchase frequency, transaction value, estimated CLV, engagement index, and top revenue contributors
        </p>
      </div>

      {/* Behaviour KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
          <div className="text-xs text-[#5C6F6E]">Avg Transaction Value (AOV)</div>
          <div className="text-2xl font-display font-semibold text-[#0F2E2F] tabular-nums mt-1">
            {fmtMoney(behavior.avgOrderValue)}
          </div>
          <div className="text-[11px] text-[#6E7D7A] mt-1">
            Mean order frequency: {behavior.avgPurchaseFrequency.toFixed(1)}
          </div>
        </div>

        <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
          <div className="text-xs text-[#5C6F6E]">Estimated Avg CLV</div>
          <div className="text-2xl font-display font-semibold text-[#8C6D23] tabular-nums mt-1">
            {behavior.clvAvailable && behavior.avgEstimatedCLV !== null
              ? fmtMoney(behavior.avgEstimatedCLV)
              : 'Insufficient Columns'}
          </div>
          <div className="text-[11px] text-[#6E7D7A] mt-1">
            AOV × Purchase Frequency × Tenure Horizon
          </div>
        </div>

        <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
          <div className="text-xs text-[#5C6F6E]">Top 20% Revenue Concentration</div>
          <div className="text-2xl font-display font-semibold text-[#0F2E2F] tabular-nums mt-1">
            {behavior.top20RevenueShare}%
          </div>
          <div className="text-[11px] text-[#6E7D7A] mt-1">Pareto revenue contribution ratio</div>
        </div>

        <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
          <div className="text-xs text-[#5C6F6E]">Avg Customer Revenue</div>
          <div className="text-2xl font-display font-semibold text-[#0F2E2F] tabular-nums mt-1">
            {fmtMoney(behavior.avgCustomerSpending)}
          </div>
          <div className="text-[11px] text-[#6E7D7A] mt-1">
            Across {behavior.totalCustomers.toLocaleString()} customers
          </div>
        </div>
      </div>

      {/* Segment Comparison Chart + Demographic Spending */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <h2 className="text-sm font-display font-semibold text-[#0F2E2F]">
            Segment Engagement &amp; Average Revenue Comparison
          </h2>
          <p className="text-xs text-[#5C6F6E] mt-0.5 mb-4">
            Comparing average revenue and estimated CLV across K-Means segments
          </p>

          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={behavior.segmentComparisons}
                margin={{ top: 10, right: 16, left: 4, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis
                  dataKey="segment"
                  tick={{ fontSize: 10, fill: '#5C6F6E' }}
                  interval={0}
                  angle={-10}
                  textAnchor="end"
                  height={44}
                />
                <YAxis tick={{ fontSize: 11, fill: '#5C6F6E' }} />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [fmtMoney(Number(val)), String(name)]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                    color: '#0F2E2F',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="avgSpending" name="Avg Revenue" fill="#0F3D3E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="estimatedCLV" name="Estimated CLV" fill="#B08D3B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4DDD0] rounded-xl p-5">
          <h2 className="text-sm font-display font-semibold text-[#0F2E2F]">
            Spending Habits by Age Group
          </h2>
          <p className="text-xs text-[#5C6F6E] mt-0.5 mb-4">
            Average customer revenue across age cohorts
          </p>

          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={behavior.spendingByAgeGroup} margin={{ top: 10, right: 12, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" vertical={false} />
                <XAxis dataKey="group" tick={{ fontSize: 11, fill: '#5C6F6E' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5C6F6E' }} />
                <Tooltip
                  formatter={(val: unknown) => [fmtMoney(Number(val)), 'Avg Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                    color: '#0F2E2F',
                  }}
                />
                <Bar dataKey="avgRevenue" fill="#1E6B52" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category & Segment Behaviour Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
          <h2 className="text-sm font-display font-semibold text-[#0F2E2F] mb-3">
            Average Revenue by Product Category
          </h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={behavior.spendingByCategory}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 30, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#5C6F6E' }} />
                <YAxis type="category" dataKey="group" tick={{ fontSize: 11, fill: '#3D5252' }} width={100} />
                <Tooltip
                  formatter={(val: unknown) => [fmtMoney(Number(val)), 'Avg Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4DDD0',
                    backgroundColor: '#FAF7F2',
                    fontSize: '12px',
                    color: '#0F2E2F',
                  }}
                />
                <Bar dataKey="avgRevenue" fill="#0F3D3E" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4DDD0]">
            <h2 className="text-sm font-display font-semibold text-[#0F2E2F]">
              Segment Behaviour Comparison Matrix
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                  <th className="py-2.5 px-4">Segment</th>
                  <th className="py-2.5 px-3 text-right">Rev Share</th>
                  <th className="py-2.5 px-3 text-right">Avg Freq</th>
                  <th className="py-2.5 px-3 text-right">AOV</th>
                  <th className="py-2.5 px-4 text-right">Engagement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {behavior.segmentComparisons.map((row) => (
                  <tr key={row.clusterId} className="hover:bg-[#FAF7F2]/80">
                    <td className="py-2.5 px-4 font-medium text-[#0F2E2F] flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: row.color }} />
                      <span>{row.segment}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#8C6D23] font-medium">
                      {row.revenuePercent}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                      {row.avgFrequency.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                      {fmtMoney(row.avgOrderValue)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F3D3E] font-semibold">
                      {row.engagementIndex}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Highest Revenue-Contributing Customers Leaderboard */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DDD0] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-semibold text-[#0F2E2F]">
              Top Revenue-Contributing Customers
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Ranked by cumulative customer revenue contribution
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="text-xs border border-[#E4DDD0] rounded-lg px-2.5 py-1.5 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            >
              <option value="ALL">All Segments</option>
              {segments.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-[#6E7D7A] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter ID, category..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#E4DDD0] rounded-lg bg-[#FAF7F2] text-[#0F2E2F] placeholder:text-[#6E7D7A] focus:outline-none focus:border-[#0F3D3E]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#FAF7F2] border-b border-[#E4DDD0]">
              <tr className="text-[11px] font-semibold text-[#5C6F6E]">
                <th className="py-2.5 px-4">Rank</th>
                <th className="py-2.5 px-4">Customer ID</th>
                <th className="py-2.5 px-4">Segment</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">Frequency</th>
                <th className="py-2.5 px-3 text-right">AOV</th>
                <th className="py-2.5 px-3 text-right">Est. CLV</th>
                <th className="py-2.5 px-4 text-right">Total Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {filteredTopCustomers.map((c, idx) => (
                <tr key={`${c.customerId}-${idx}`} className="hover:bg-[#FAF7F2]/80">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#6E7D7A]">{idx + 1}</td>
                  <td className="py-2.5 px-4 font-mono font-medium text-[#0F2E2F]">{c.customerId}</td>
                  <td className="py-2.5 px-4 font-medium text-[#3D5252]">{c.segment}</td>
                  <td className="py-2.5 px-3 text-[#5C6F6E]">{c.preferredCategory}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                    {c.purchaseFrequency ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                    {fmtMoney(c.avgOrderValue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3D5252]">
                    {fmtMoney(c.estimatedCLV)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F3D3E]">
                    {fmtMoney(c.totalRevenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

