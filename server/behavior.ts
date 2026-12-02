import type {
  BehaviorAnalysisResult,
  DataRow,
  DemographicSpendingPoint,
  FrequencyBucket,
  SegmentComparisonRow,
  SegmentationResult,
  TenureTrendPoint,
  TopCustomerRow,
} from '../src/types/analytics.ts';
import { findColumnMatch } from './ml.ts';
import { parseNumericValue } from './stats.ts';

export function computeBehaviorAnalysis(
  rows: DataRow[],
  segmentation: SegmentationResult | null
): BehaviorAnalysisResult {
  const sampleRow = rows[0] || {};
  const idCol = findColumnMatch(sampleRow, ['CustomerID', 'customer_id', 'id']);
  const revCol = findColumnMatch(sampleRow, ['TotalRevenue', 'revenue', 'total_spend', 'monetary', 'amount', 'sales']);
  const aovCol = findColumnMatch(sampleRow, ['AvgOrderValue', 'aov', 'order_value']);
  const freqCol = findColumnMatch(sampleRow, ['PurchaseFrequency', 'frequency', 'purchases', 'orders']);
  const spendCol = findColumnMatch(sampleRow, ['SpendingScore', 'spending_score', 'score', 'spend']);
  const incCol = findColumnMatch(sampleRow, ['AnnualIncome', 'income', 'salary']);
  const ageCol = findColumnMatch(sampleRow, ['Age']);
  const genderCol = findColumnMatch(sampleRow, ['Gender', 'sex']);
  const catCol = findColumnMatch(sampleRow, ['PreferredCategory', 'category', 'product_category']);
  const regionCol = findColumnMatch(sampleRow, ['Region', 'country', 'city', 'location']);
  const tenureCol = findColumnMatch(sampleRow, ['TenureMonths', 'tenure', 'months']);
  const recencyCol = findColumnMatch(sampleRow, ['LastPurchaseDaysAgo', 'recency', 'days_since']);

  const r2 = (n: number) => Math.round(n * 100) / 100;

  // Map row index -> segment from clustering
  const pointByRow = new Map<number, { segment: string; clusterId: number; color: string }>();
  if (segmentation) {
    const colorMap = new Map(segmentation.clusters.map((c) => [c.clusterId, c.color]));
    for (const pt of segmentation.pcaPoints) {
      pointByRow.set(pt.rowIndex, {
        segment: pt.segmentLabel,
        clusterId: pt.clusterId,
        color: colorMap.get(pt.clusterId) ?? '#1d4ed8',
      });
    }
  }

  let totalRevenue = 0;
  let spendingSum = 0;
  let spendingCount = 0;
  let freqSum = 0;
  let freqCount = 0;
  let aovSum = 0;
  let aovCount = 0;
  let clvSum = 0;
  let clvCount = 0;

  const enrichedRows = rows.map((row, idx) => {
    const rawRev = revCol ? parseNumericValue(row[revCol]) : null;
    const freq = freqCol ? parseNumericValue(row[freqCol]) : null;
    const rawAov = aovCol ? parseNumericValue(row[aovCol]) : null;
    const spend = spendCol ? parseNumericValue(row[spendCol]) : null;
    const inc = incCol ? parseNumericValue(row[incCol]) : null;
    const age = ageCol ? parseNumericValue(row[ageCol]) : null;
    const tenure = tenureCol ? parseNumericValue(row[tenureCol]) : null;
    const recency = recencyCol ? parseNumericValue(row[recencyCol]) : null;

    const aov = rawAov !== null ? rawAov : rawRev !== null && freq && freq > 0 ? rawRev / freq : null;
    const revenue = rawRev !== null ? rawRev : aov !== null && freq !== null ? aov * freq : spend ?? 0;

    // CLV estimate when frequency and monetary/AOV and tenure/revenue exist
    let estimatedCLV: number | null = null;
    if (freq !== null && aov !== null) {
      const tenureYears = tenure !== null ? Math.max(1, tenure / 12) : 2.5;
      estimatedCLV = r2(aov * freq * Math.min(5, Math.max(1.5, tenureYears)));
    } else if (rawRev !== null && tenure !== null && tenure > 0) {
      estimatedCLV = r2((rawRev / Math.max(1, tenure / 12)) * 3);
    }

    totalRevenue += revenue;
    if (spend !== null) {
      spendingSum += spend;
      spendingCount++;
    } else if (rawRev !== null) {
      spendingSum += rawRev;
      spendingCount++;
    }
    if (freq !== null) {
      freqSum += freq;
      freqCount++;
    }
    if (aov !== null) {
      aovSum += aov;
      aovCount++;
    }
    if (estimatedCLV !== null) {
      clvSum += estimatedCLV;
      clvCount++;
    }

    const segInfo = pointByRow.get(idx);

    return {
      customerId: idCol && row[idCol] ? String(row[idCol]) : `CUST-${idx + 1}`,
      segment: segInfo?.segment ?? 'Unassigned',
      segmentColor: segInfo?.color ?? '#64748b',
      clusterId: segInfo?.clusterId ?? -1,
      age: age !== null ? Math.round(age) : null,
      gender: genderCol && row[genderCol] ? String(row[genderCol]).trim() : 'Unknown',
      region: regionCol && row[regionCol] ? String(row[regionCol]).trim() : 'All Regions',
      preferredCategory: catCol && row[catCol] ? String(row[catCol]).trim() : 'General',
      annualIncome: inc !== null ? r2(inc) : null,
      spendingScore: spend !== null ? r2(spend) : null,
      purchaseFrequency: freq !== null ? r2(freq) : null,
      avgOrderValue: aov !== null ? r2(aov) : null,
      totalRevenue: r2(revenue),
      estimatedCLV,
      recencyDays: recency !== null ? Math.round(recency) : null,
      tenureMonths: tenure !== null ? Math.round(tenure) : null,
    };
  });

  // Pareto Top 20% Revenue Share
  const sortedByRev = [...enrichedRows].sort((a, b) => b.totalRevenue - a.totalRevenue);
  const top20Count = Math.max(1, Math.ceil(sortedByRev.length * 0.2));
  const top20Rev = sortedByRev.slice(0, top20Count).reduce((s, r) => s + r.totalRevenue, 0);
  const top20RevenueShare = totalRevenue > 0 ? Math.round((top20Rev / totalRevenue) * 1000) / 10 : 0;

  // Segment Comparisons
  const segmentComparisons: SegmentComparisonRow[] = segmentation
    ? segmentation.clusters.map((cluster) => {
        const members = enrichedRows.filter((r) => r.clusterId === cluster.clusterId);
        const avgCLV =
          members.filter((m) => m.estimatedCLV !== null).length > 0
            ? members.reduce((s, m) => s + (m.estimatedCLV ?? 0), 0) /
              members.filter((m) => m.estimatedCLV !== null).length
            : r2(cluster.avgRevenue * 2.5);
        const maxFreq = Math.max(1, ...enrichedRows.map((e) => e.purchaseFrequency ?? 1));
        const engagementIndex = Math.round(
          Math.min(
            100,
            ((cluster.avgPurchaseFrequency / maxFreq) * 55 + (cluster.avgSpendingScore / 100) * 45) * 100
          ) / 100
        );

        return {
          clusterId: cluster.clusterId,
          segment: cluster.label,
          color: cluster.color,
          customers: cluster.size,
          sharePercent: cluster.percentage,
          totalRevenue: cluster.totalRevenue,
          revenuePercent: cluster.revenueShare,
          avgSpending: r2(cluster.avgRevenue || cluster.avgSpendingScore),
          avgIncome: cluster.avgIncome,
          avgFrequency: cluster.avgPurchaseFrequency,
          avgOrderValue: cluster.avgOrderValue,
          estimatedCLV: r2(avgCLV),
          engagementIndex,
        };
      })
    : [];

  // Frequency Buckets
  const freqBucketsDef = [
    { label: '1–3 Orders', min: 0, max: 3 },
    { label: '4–8 Orders', min: 4, max: 8 },
    { label: '9–14 Orders', min: 9, max: 14 },
    { label: '15–20 Orders', min: 15, max: 20 },
    { label: '21+ Orders', min: 21, max: Infinity },
  ];
  const frequencyDistribution: FrequencyBucket[] = freqBucketsDef.map((b) => {
    const items = enrichedRows.filter(
      (r) => r.purchaseFrequency !== null && r.purchaseFrequency >= b.min && r.purchaseFrequency <= b.max
    );
    const rev = items.reduce((s, r) => s + r.totalRevenue, 0);
    return {
      bucket: b.label,
      customers: items.length,
      totalRevenue: r2(rev),
      avgRevenue: items.length > 0 ? r2(rev / items.length) : 0,
    };
  });

  // Spending by Age Group
  const ageGroupsDef = [
    { label: '18–25', min: 0, max: 25 },
    { label: '26–35', min: 26, max: 35 },
    { label: '36–45', min: 36, max: 45 },
    { label: '46–55', min: 46, max: 55 },
    { label: '56+', min: 56, max: 200 },
  ];
  const spendingByAgeGroup: DemographicSpendingPoint[] = ageGroupsDef
    .map((g) => {
      const items = enrichedRows.filter((r) => r.age !== null && r.age >= g.min && r.age <= g.max);
      return {
        group: g.label,
        customers: items.length,
        avgSpending:
          items.length > 0
            ? r2(items.reduce((s, r) => s + (r.spendingScore ?? r.totalRevenue), 0) / items.length)
            : 0,
        avgRevenue: items.length > 0 ? r2(items.reduce((s, r) => s + r.totalRevenue, 0) / items.length) : 0,
      };
    })
    .filter((d) => d.customers > 0);

  // Spending by Gender
  const groupByKey = (extractor: (r: (typeof enrichedRows)[number]) => string): DemographicSpendingPoint[] => {
    const map = new Map<string, typeof enrichedRows>();
    for (const r of enrichedRows) {
      const key = extractor(r) || 'Unknown';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return Array.from(map.entries())
      .map(([group, items]) => ({
        group,
        customers: items.length,
        avgSpending: r2(items.reduce((s, r) => s + (r.spendingScore ?? r.totalRevenue), 0) / items.length),
        avgRevenue: r2(items.reduce((s, r) => s + r.totalRevenue, 0) / items.length),
      }))
      .sort((a, b) => b.avgRevenue - a.avgRevenue)
      .slice(0, 8);
  };

  const spendingByGender = groupByKey((r) => r.gender);
  const spendingByCategory = groupByKey((r) => r.preferredCategory);

  // Tenure Cohort Trend
  const tenureBucketsDef = [
    { label: '0–12 mo', min: 0, max: 12 },
    { label: '13–24 mo', min: 13, max: 24 },
    { label: '25–36 mo', min: 25, max: 36 },
    { label: '37–48 mo', min: 37, max: 48 },
    { label: '49+ mo', min: 49, max: 1000 },
  ];
  const tenureTrend: TenureTrendPoint[] = tenureBucketsDef
    .map((b) => {
      const items = enrichedRows.filter((r) => r.tenureMonths !== null && r.tenureMonths >= b.min && r.tenureMonths <= b.max);
      return {
        tenureBucket: b.label,
        customers: items.length,
        avgRevenue: items.length > 0 ? r2(items.reduce((s, r) => s + r.totalRevenue, 0) / items.length) : 0,
        avgFrequency:
          items.length > 0
            ? r2(items.reduce((s, r) => s + (r.purchaseFrequency ?? 0), 0) / items.length)
            : 0,
      };
    })
    .filter((t) => t.customers > 0);

  const highValueSegment = segmentation?.clusters.find((c) => c.label === 'High-Value Customers');

  const topCustomers: TopCustomerRow[] = sortedByRev.slice(0, 30).map((r) => ({
    customerId: r.customerId,
    segment: r.segment,
    segmentColor: r.segmentColor,
    age: r.age,
    gender: r.gender,
    region: r.region,
    preferredCategory: r.preferredCategory,
    annualIncome: r.annualIncome,
    spendingScore: r.spendingScore,
    purchaseFrequency: r.purchaseFrequency,
    avgOrderValue: r.avgOrderValue,
    totalRevenue: r.totalRevenue,
    estimatedCLV: r.estimatedCLV,
    recencyDays: r.recencyDays,
    tenureMonths: r.tenureMonths,
  }));

  return {
    totalCustomers: rows.length,
    totalRevenue: r2(totalRevenue),
    avgCustomerSpending: rows.length > 0 ? r2(totalRevenue / rows.length) : 0,
    avgPurchaseFrequency: freqCount > 0 ? r2(freqSum / freqCount) : 0,
    avgOrderValue: aovCount > 0 ? r2(aovSum / aovCount) : 0,
    avgEstimatedCLV: clvCount > 0 ? r2(clvSum / clvCount) : null,
    clvAvailable: clvCount > 0,
    top20RevenueShare,
    highValueCount: highValueSegment ? highValueSegment.size : top20Count,
    segmentComparisons,
    frequencyDistribution,
    spendingByAgeGroup,
    spendingByGender,
    spendingByCategory,
    tenureTrend,
    topCustomers,
  };
}
