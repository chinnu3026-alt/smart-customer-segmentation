import React, { useState } from 'react';
import { Brain, RefreshCw } from 'lucide-react';
import type { AIInsightsResult, DatasetOverview, SegmentationResult } from '../types/analytics';

interface AIInsightsViewProps {
  dataset: DatasetOverview | null;
  segmentation: SegmentationResult | null;
  aiInsights: AIInsightsResult | null;
  onGenerateInsights: () => Promise<void>;
}

export const AIInsightsView: React.FC<AIInsightsViewProps> = ({
  dataset,
  segmentation,
  aiInsights,
  onGenerateInsights,
}) => {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      await onGenerateInsights();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI insights.');
    } finally {
      setGenerating(false);
    }
  };

  if (!dataset || !segmentation) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Run K-Means clustering on your dataset first before synthesizing AI strategic insights.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            AI-Powered Analytical Insights
          </h1>
          <p className="text-xs text-[#5C6F6E] mt-1">
            Grounded executive interpretation generated via server-side Google Gemini API from computed ML &amp; EDA statistics
          </p>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {generating ? (
            <RefreshCw className="w-4 h-4 animate-spin text-[#E5CE8E]" />
          ) : (
            <Brain className="w-4 h-4 text-[#E5CE8E]" />
          )}
          {generating
            ? 'Synthesizing Insights...'
            : aiInsights
            ? 'Regenerate AI Insights'
            : 'Generate AI Insights'}
        </button>
      </div>

      {/* Grounding Guarantee Strip */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl px-5 py-3.5 text-xs text-[#5C6F6E] flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-[#0F2E2F]">Grounded Input Context:</span>{' '}
          {dataset.rowCount.toLocaleString()} records · K={segmentation.k} clusters · Silhouette{' '}
          <span className="font-mono text-[#0F3D3E]">{segmentation.silhouetteScore}</span> · PCA Variance{' '}
          <span className="font-mono text-[#0F3D3E]">{segmentation.totalExplainedVariance}%</span>
        </div>
        {aiInsights && (
          <div className="text-[#6E7D7A] font-mono text-[11px]">
            Source: {aiInsights.model} · {new Date(aiInsights.generatedAt).toLocaleString()}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-[#FDF2F1] border border-[#ECC9C5] text-[#9E3229] rounded-xl px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {!aiInsights ? (
        <div className="bg-white border border-[#E4DDD0] rounded-xl p-10 text-center max-w-2xl mx-auto">
          <Brain className="w-10 h-10 text-[#8C6D23] mx-auto mb-3" />
          <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
            Ready to Interpret Your Clustering Results
          </h2>
          <p className="text-xs text-[#5C6F6E] mt-2 leading-relaxed">
            Click &ldquo;Generate AI Insights&rdquo; to send your aggregated cluster centroids, silhouette metrics, correlations, and purchasing behaviour summaries to the Gemini API for structured business recommendations.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {!aiInsights.apiAvailable && aiInsights.notice && (
            <div className="bg-[#FAF5E6] border border-[#E5D39E] text-[#6B5118] rounded-xl px-4 py-3 text-xs">
              {aiInsights.notice}
            </div>
          )}

          {/* Executive Summary */}
          <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
            <h2 className="text-sm font-display font-semibold text-[#0F2E2F] mb-2">
              Executive Analytical Summary
            </h2>
            <p className="text-sm text-[#3D5252] leading-relaxed">{aiInsights.executiveSummary}</p>
          </div>

          {/* Segment Explanations */}
          <div className="bg-white border border-[#E4DDD0] rounded-xl p-5">
            <h2 className="text-sm font-display font-semibold text-[#0F2E2F] mb-4">
              Customer Segment Explanations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {aiInsights.segmentExplanations.map((seg, i) => (
                <div key={i} className="border border-[#E4DDD0] rounded-lg p-4 bg-[#FAF7F2]/60">
                  <div className="text-xs font-display font-semibold text-[#0F3D3E]">
                    {seg.segment}
                  </div>
                  <p className="text-xs text-[#3D5252] mt-1.5 leading-relaxed">{seg.explanation}</p>
                  {seg.keyDrivers.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[#E4DDD0]/70 text-[11px] font-mono text-[#5C6F6E]">
                      {seg.keyDrivers.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 2x3 Strategic Insights Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[
              {
                title: 'Purchasing Behaviour Insights',
                items: aiInsights.purchasingBehaviourInsights,
              },
              {
                title: 'Important Statistical Patterns',
                items: aiInsights.importantPatterns,
              },
              {
                title: 'Unusual Observations & Anomalies',
                items: aiInsights.unusualObservations,
              },
              {
                title: 'Customer Retention Strategies',
                items: aiInsights.retentionStrategies,
              },
              {
                title: 'Marketing Recommendations',
                items: aiInsights.marketingRecommendations,
              },
              {
                title: 'Business Growth Opportunities',
                items: aiInsights.growthOpportunities,
              },
            ].map((block) => (
              <div key={block.title} className="bg-white border border-[#E4DDD0] rounded-xl p-5">
                <h3 className="text-sm font-display font-semibold text-[#0F2E2F] mb-3">
                  {block.title}
                </h3>
                <ul className="space-y-2 text-xs text-[#3D5252]">
                  {block.items.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="font-mono text-[11px] text-[#8C6D23] font-semibold mt-0.5">
                        0{idx + 1}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

