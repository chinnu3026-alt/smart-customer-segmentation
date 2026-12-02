import { GoogleGenAI, Type } from '@google/genai';
import type {
  AIInsightsResult,
  BehaviorAnalysisResult,
  DatasetOverview,
  SegmentationResult,
} from '../src/types/analytics.ts';

function buildStatisticalFallback(
  dataset: DatasetOverview,
  segmentation: SegmentationResult,
  behavior: BehaviorAnalysisResult,
  notice: string
): AIInsightsResult {
  const topCluster = segmentation.clusters[0];
  const riskCluster = segmentation.clusters.find((c) => c.label.includes('At-Risk')) ?? segmentation.clusters[segmentation.clusters.length - 1];

  return {
    apiAvailable: false,
    model: 'statistical-fallback',
    generatedAt: new Date().toISOString(),
    notice,
    executiveSummary: `Analysis of ${dataset.rowCount.toLocaleString()} customer records across ${segmentation.k} K-Means segments achieved a Silhouette Score of ${segmentation.silhouetteScore} with ${segmentation.totalExplainedVariance}% variance explained by the first two Principal Components. ${topCluster ? `${topCluster.label} accounts for ${topCluster.revenueShare}% of total revenue (${topCluster.totalRevenue.toLocaleString()}).` : ''}`,
    segmentExplanations: segmentation.clusters.map((c) => ({
      segment: c.label,
      explanation: `${c.label} represents ${c.size} customers (${c.percentage}% of base) generating ${c.revenueShare}% of revenue with an average spending score of ${c.avgSpendingScore} and mean purchase frequency of ${c.avgPurchaseFrequency}.`,
      keyDrivers: [
        `Avg Revenue: ${c.avgRevenue.toLocaleString()}`,
        `Avg Frequency: ${c.avgPurchaseFrequency}`,
        `Cluster Silhouette: ${c.silhouetteAvg}`,
      ],
    })),
    purchasingBehaviourInsights: [
      `Top 20% of customers contribute ${behavior.top20RevenueShare}% of total revenue across the dataset.`,
      `Average purchase frequency stands at ${behavior.avgPurchaseFrequency} orders with an average order value of ${behavior.avgOrderValue.toLocaleString()}.`,
      `Overall mean customer spending is ${behavior.avgCustomerSpending.toLocaleString()} across ${dataset.rowCount} active profiles.`,
    ],
    importantPatterns: [
      `PCA dimensionality reduction captures ${segmentation.explainedVariance[0]}% variance on PC1 and ${segmentation.explainedVariance[1]}% on PC2.`,
      `${dataset.cleaningComparison.beforeMissing} missing cells and ${dataset.cleaningComparison.beforeDuplicates} duplicate rows were identified during data profiling.`,
    ],
    unusualObservations: [
      riskCluster
        ? `${riskCluster.label} shows an average recency of ${riskCluster.avgRecencyDays} days since last purchase, signaling elevated churn exposure.`
        : 'Monitor low-frequency clusters for early churn indicators.',
      `${dataset.cleaningComparison.beforeOutliers} statistical IQR outliers were detected in the raw dataset prior to wrangling.`,
    ],
    retentionStrategies: [
      'Launch automated win-back sequences targeting customers in the At-Risk cohort whose recency exceeds 90 days.',
      'Introduce tiered loyalty perks for Loyal Customers to defend repeat purchase cadence.',
    ],
    marketingRecommendations: [
      'Prioritize cross-sell campaigns toward Potential Customers who exhibit high annual income but moderate order frequency.',
      'Use value-bundled promotions for Budget-Conscious segments to lift average order value without eroding margin.',
    ],
    growthOpportunities: [
      'Convert top-quartile Potential Customers into High-Value tiers via personalized category recommendations.',
      'Expand VIP early-access programs for High-Value Customers who drive disproportionate revenue share.',
    ],
  };
}

export async function generateAIInsights(
  dataset: DatasetOverview,
  segmentation: SegmentationResult,
  behavior: BehaviorAnalysisResult
): Promise<AIInsightsResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return buildStatisticalFallback(
      dataset,
      segmentation,
      behavior,
      'Gemini API key is not configured in the server environment. Displaying deterministic statistical interpretation derived directly from your computed clustering and EDA results.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const payloadSummary = {
    datasetName: dataset.name,
    rowCount: dataset.rowCount,
    columnCount: dataset.columnCount,
    usingCleanedData: dataset.usingCleaned,
    dataQuality: {
      missingBefore: dataset.cleaningComparison.beforeMissing,
      missingAfter: dataset.cleaningComparison.afterMissing,
      duplicatesBefore: dataset.cleaningComparison.beforeDuplicates,
      duplicatesAfter: dataset.cleaningComparison.afterDuplicates,
      outliersBefore: dataset.cleaningComparison.beforeOutliers,
      outliersAfter: dataset.cleaningComparison.afterOutliers,
      operationsApplied: dataset.cleaningComparison.operationsApplied.map((o) => o.operation),
    },
    clustering: {
      algorithm: 'K-Means++ with StandardScaler',
      k: segmentation.k,
      featuresUsed: segmentation.features,
      silhouetteScore: segmentation.silhouetteScore,
      inertiaWCSS: segmentation.inertia,
      pcaExplainedVariancePercent: segmentation.explainedVariance,
      totalPcaVariancePercent: segmentation.totalExplainedVariance,
      clusters: segmentation.clusters.map((c) => ({
        label: c.label,
        size: c.size,
        sharePercent: c.percentage,
        silhouetteAvg: c.silhouetteAvg,
        totalRevenue: c.totalRevenue,
        revenueSharePercent: c.revenueShare,
        avgRevenue: c.avgRevenue,
        avgAnnualIncome: c.avgIncome,
        avgSpendingScore: c.avgSpendingScore,
        avgPurchaseFrequency: c.avgPurchaseFrequency,
        avgOrderValue: c.avgOrderValue,
        avgTenureMonths: c.avgTenureMonths,
        avgRecencyDays: c.avgRecencyDays,
        rationale: c.rationale,
      })),
    },
    behaviourMetrics: {
      totalRevenue: behavior.totalRevenue,
      avgCustomerSpending: behavior.avgCustomerSpending,
      avgPurchaseFrequency: behavior.avgPurchaseFrequency,
      avgOrderValue: behavior.avgOrderValue,
      avgEstimatedCLV: behavior.avgEstimatedCLV,
      top20PercentCustomerRevenueShare: behavior.top20RevenueShare,
      spendingByAgeGroup: behavior.spendingByAgeGroup,
      spendingByGender: behavior.spendingByGender,
      spendingByCategory: behavior.spendingByCategory,
    },
    topCorrelations: dataset.eda.correlations.columns.flatMap((c1, i) =>
      dataset.eda.correlations.columns
        .slice(i + 1)
        .map((c2, j) => ({
          pair: `${c1} vs ${c2}`,
          r: dataset.eda.correlations.matrix[i][i + 1 + j],
        }))
    )
      .sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
      .slice(0, 6),
  };

  const systemInstruction = `You are a Principal Data Scientist and Customer Analytics Strategist evaluating real outputs from a Data Mining & K-Means Clustering pipeline.
CRITICAL GROUNDING RULES:
1. Base every claim, number, percentage, and segment name STRICTLY on the computed JSON statistics provided below.
2. NEVER invent, fabricate, or extrapolate numbers that are not present in the provided metrics.
3. NEVER claim that you executed K-Means, PCA, or data cleaning yourself; state clearly that you are interpreting the analytical pipeline's computed outputs.
4. Keep prose crisp, authoritative, academic-ready, and commercially actionable.`;

  const prompt = `Analyze these computed Data Mining, EDA, K-Means Clustering, and Customer Behaviour results and generate structured insights:\n\n${JSON.stringify(payloadSummary, null, 2)}`;

  try {
    let response;
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                executiveSummary: { type: Type.STRING },
                segmentExplanations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      segment: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      keyDrivers: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                  },
                },
                purchasingBehaviourInsights: { type: Type.ARRAY, items: { type: Type.STRING } },
                importantPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
                unusualObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
                retentionStrategies: { type: Type.ARRAY, items: { type: Type.STRING } },
                marketingRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                growthOpportunities: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        });
        break;
      } catch (retryErr) {
        lastError = retryErr;
        const msg = retryErr instanceof Error ? retryErr.message : '';
        if ((msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        throw retryErr;
      }
    }
    if (!response) throw lastError;

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      apiAvailable: true,
      model: 'gemini-4-hydrogen',
      generatedAt: new Date().toISOString(),
      executiveSummary: parsed.executiveSummary || 'Analysis completed.',
      segmentExplanations: Array.isArray(parsed.segmentExplanations) ? parsed.segmentExplanations : [],
      purchasingBehaviourInsights: Array.isArray(parsed.purchasingBehaviourInsights)
        ? parsed.purchasingBehaviourInsights
        : [],
      importantPatterns: Array.isArray(parsed.importantPatterns) ? parsed.importantPatterns : [],
      unusualObservations: Array.isArray(parsed.unusualObservations) ? parsed.unusualObservations : [],
      retentionStrategies: Array.isArray(parsed.retentionStrategies) ? parsed.retentionStrategies : [],
      marketingRecommendations: Array.isArray(parsed.marketingRecommendations)
        ? parsed.marketingRecommendations
        : [],
      growthOpportunities: Array.isArray(parsed.growthOpportunities) ? parsed.growthOpportunities : [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown Gemini API error';
    return buildStatisticalFallback(
      dataset,
      segmentation,
      behavior,
      `Gemini API call failed (${msg}). Showing deterministic statistical interpretation derived from your computed analytics.`
    );
  }
}
