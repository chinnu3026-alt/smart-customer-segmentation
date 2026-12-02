import type { DataRow } from '../src/types/analytics.ts';

function mulberry32(seed: number): () => number {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function generateSampleCustomerDataset(): DataRow[] {
  const rng = mulberry32(20261117);
  const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
  const categories = ['Electronics', 'Apparel', 'Home & Living', 'Beauty & Health', 'Sports'];
  const rows: DataRow[] = [];

  // 5 well-defined customer archetypes for realistic clustering & behaviour analysis
  const archetypes = [
    // 1. High-Value Customers (high income, high spending, high frequency)
    {
      count: 44,
      age: [38, 8],
      income: [118000, 16000],
      score: [84, 7],
      freq: [19, 4],
      aov: [245, 42],
      tenure: [42, 12],
      recency: [11, 6],
      cats: ['Electronics', 'Home & Living', 'Apparel'],
    },
    // 2. Loyal Customers (moderate-high income, high frequency, long tenure, low recency)
    {
      count: 48,
      age: [44, 9],
      income: [74000, 11000],
      score: [67, 8],
      freq: [16, 3],
      aov: [135, 25],
      tenure: [54, 14],
      recency: [14, 7],
      cats: ['Apparel', 'Beauty & Health', 'Home & Living'],
    },
    // 3. Potential Customers (high income, moderate-low spending/freq, newer tenure)
    {
      count: 42,
      age: [31, 6],
      income: [98000, 14000],
      score: [42, 9],
      freq: [6, 2],
      aov: [185, 35],
      tenure: [11, 5],
      recency: [28, 11],
      cats: ['Electronics', 'Sports', 'Apparel'],
    },
    // 4. Budget-Conscious Customers (lower income, modest spending, moderate freq)
    {
      count: 46,
      age: [27, 6],
      income: [36000, 7500],
      score: [38, 8],
      freq: [8, 3],
      aov: [58, 14],
      tenure: [24, 10],
      recency: [32, 12],
      cats: ['Apparel', 'Beauty & Health', 'Sports'],
    },
    // 5. At-Risk Customers (low frequency, high recency days, dropping spending)
    {
      count: 40,
      age: [47, 11],
      income: [61000, 13000],
      score: [19, 6],
      freq: [2.5, 1.1],
      aov: [82, 22],
      tenure: [30, 12],
      recency: [138, 28],
      cats: ['Home & Living', 'Electronics', 'Beauty & Health'],
    },
  ];

  let idx = 1001;
  for (const arch of archetypes) {
    for (let i = 0; i < arch.count; i++) {
      const age = Math.round(clamp(normal(rng, arch.age[0], arch.age[1]), 19, 76));
      const gender = rng() < 0.52 ? 'Female' : 'Male';
      const annualIncome = Math.round(clamp(normal(rng, arch.income[0], arch.income[1]), 22000, 175000));
      const spendingScore = Math.round(clamp(normal(rng, arch.score[0], arch.score[1]), 3, 99));
      const purchaseFrequency = Math.max(1, Math.round(normal(rng, arch.freq[0], arch.freq[1])));
      const avgOrderValue = Math.round(clamp(normal(rng, arch.aov[0], arch.aov[1]), 22, 420) * 100) / 100;
      const tenureMonths = Math.max(2, Math.round(normal(rng, arch.tenure[0], arch.tenure[1])));
      const lastPurchaseDaysAgo = Math.max(1, Math.round(normal(rng, arch.recency[0], arch.recency[1])));
      const totalRevenue = Math.round(purchaseFrequency * avgOrderValue * (0.85 + rng() * 0.3) * 100) / 100;
      const preferredCategory = arch.cats[Math.floor(rng() * arch.cats.length)] || categories[0];
      const region = regions[Math.floor(rng() * regions.length)];

      rows.push({
        CustomerID: `CUST-${idx}`,
        Age: age,
        Gender: gender,
        AnnualIncome: annualIncome,
        SpendingScore: spendingScore,
        PurchaseFrequency: purchaseFrequency,
        AvgOrderValue: avgOrderValue,
        TotalRevenue: totalRevenue,
        TenureMonths: tenureMonths,
        LastPurchaseDaysAgo: lastPurchaseDaysAgo,
        PreferredCategory: preferredCategory,
        Region: region,
      });
      idx++;
    }
  }

  // Inject realistic data quality issues for Data Wrangling & Cleaning demonstration
  // 1. Missing values
  if (rows[7]) rows[7].Age = null;
  if (rows[23]) rows[23].AnnualIncome = null;
  if (rows[58]) rows[58].Gender = null;
  if (rows[91]) rows[91].SpendingScore = null;
  if (rows[134]) rows[134].Age = null;
  if (rows[178]) rows[178].AnnualIncome = null;

  // 2. Inconsistent categorical casing & whitespace
  if (rows[12]) rows[12].Gender = 'female ';
  if (rows[41]) rows[41].Gender = 'MALE';
  if (rows[83]) rows[83].Gender = 'm';
  if (rows[119]) rows[119].PreferredCategory = ' electronics';
  if (rows[152]) rows[152].Region = 'europe ';

  // 3. Extreme IQR outliers (visibly flagged by 1.5x IQR without collapsing raw K-Means into 1-point clusters)
  if (rows[19]) rows[19].AnnualIncome = 245000;
  if (rows[66]) rows[66].Age = 94;
  if (rows[145]) rows[145].TotalRevenue = 14500;

  // 4. Duplicate records
  rows.splice(30, 0, { ...rows[29] });
  rows.splice(105, 0, { ...rows[104] });
  rows.splice(185, 0, { ...rows[184] });

  return rows;
}
