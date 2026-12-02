import React, { useState } from 'react';
import { Download, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import type {
  AIInsightsResult,
  BehaviorAnalysisResult,
  DatasetOverview,
  SegmentationResult,
  UserPreferences,
} from '../types/analytics';
import { triggerDownload } from '../utils/api';
import { generatePdfReport } from '../utils/pdfReport';

interface ReportsViewProps {
  dataset: DatasetOverview | null;
  segmentation: SegmentationResult | null;
  behavior: BehaviorAnalysisResult | null;
  aiInsights: AIInsightsResult | null;
  preferences: UserPreferences;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  dataset,
  segmentation,
  behavior,
  aiInsights,
  preferences,
}) => {
  const [exportingPdf, setExportingPdf] = useState(false);

  if (!dataset) {
    return (
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-8 text-center text-sm text-[#5C6F6E]">
        Load a dataset first to export reports and analytical artifacts.
      </div>
    );
  }

  const handleDownloadPdf = () => {
    setExportingPdf(true);
    try {
      generatePdfReport({
        dataset,
        segmentation,
        behavior,
        aiInsights,
        preferences,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const exportItems = [
    {
      title: 'Original Dataset',
      description: 'Unmodified raw uploaded records preserved before any wrangling steps.',
      icon: FileSpreadsheet,
      actions: [
        { label: 'Download CSV', onClick: () => triggerDownload('/api/export/original?format=csv') },
        { label: 'Download Excel', onClick: () => triggerDownload('/api/export/original?format=xlsx') },
      ],
    },
    {
      title: 'Cleaned Dataset',
      description: 'Preprocessed records after duplicate removal, imputation, and outlier handling.',
      icon: FileSpreadsheet,
      actions: [
        { label: 'Download CSV', onClick: () => triggerDownload('/api/export/cleaned?format=csv') },
        { label: 'Download Excel', onClick: () => triggerDownload('/api/export/cleaned?format=xlsx') },
      ],
    },
    {
      title: 'Segmented Customer Dataset',
      description: 'Full dataset appended with ClusterID, CustomerSegment labels, and PCA coordinates.',
      icon: FileSpreadsheet,
      actions: [
        { label: 'Download CSV', onClick: () => triggerDownload('/api/export/segmented?format=csv') },
        { label: 'Download Excel', onClick: () => triggerDownload('/api/export/segmented?format=xlsx') },
      ],
    },
    {
      title: 'Clustering Results & Evaluation',
      description: 'K-Means centroids, Silhouette score, WCSS Elbow curve, and PCA variance ratios.',
      icon: FileJson,
      actions: [
        { label: 'Download JSON', onClick: () => triggerDownload('/api/export/clustering') },
      ],
    },
    {
      title: 'Statistical Summaries',
      description: 'EDA descriptive stats, correlation matrix, categorical distributions, and behaviour KPIs.',
      icon: FileJson,
      actions: [
        { label: 'Download JSON', onClick: () => triggerDownload('/api/export/statistics') },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            Academic &amp; Executive Reports Export
          </h1>
          <p className="text-xs text-[#5C6F6E] mt-1">
            Generate complete multi-section PDF reports and export datasets at every pipeline stage
          </p>
        </div>

        <button
          type="button"
          disabled={exportingPdf}
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-4 h-4 text-[#E5CE8E]" />
          {exportingPdf ? 'Building PDF...' : 'Download Full PDF Report'}
        </button>
      </div>

      {/* PDF Report Contents Checklist */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E4DDD0]">
          <div>
            <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
              Comprehensive PDF Report Blueprint
            </h2>
            <p className="text-xs text-[#5C6F6E] mt-0.5">
              Includes computed tables, embedded segment revenue chart, evaluation scores, and AI recommendations
            </p>
          </div>
          <span className="text-xs font-mono text-[#5C6F6E]">
            Format: A4 Vector PDF · 9 Sections
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs">
          {[
            { num: '01', title: 'Project Title & Executive Summary', status: 'Ready' },
            { num: '02', title: 'Dataset Description & Schema', status: `${dataset.rowCount} rows` },
            { num: '03', title: 'Data Cleaning Before & After', status: `${dataset.cleaningComparison.operationsApplied.length} steps` },
            { num: '04', title: 'Exploratory Data Analysis', status: `${dataset.eda.numericalSummaries.length} features` },
            { num: '05', title: 'Clustering Methodology & Evaluation', status: segmentation ? `Sil: ${segmentation.silhouetteScore}` : 'Pending' },
            { num: '06', title: 'Customer Segment Descriptions', status: segmentation ? `${segmentation.k} segments` : 'Pending' },
            { num: '07', title: 'Embedded Revenue Visualization', status: 'Included' },
            { num: '08', title: 'AI Insights & Recommendations', status: aiInsights ? 'Included' : 'Optional' },
            { num: '09', title: 'Academic & Business Conclusion', status: 'Ready' },
          ].map((sec) => (
            <div key={sec.num} className="border border-[#E4DDD0] rounded-lg p-3 bg-[#FAF7F2]/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-[#8C6D23] font-semibold">{sec.num}</span>
                <span className="font-medium text-[#0F2E2F] truncate">{sec.title}</span>
              </div>
              <span className="text-[11px] font-mono text-[#6E7D7A] ml-2 shrink-0">{sec.status}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Downloadable Artifacts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {exportItems.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="bg-white border border-[#E4DDD0] rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-2">
                  <Icon className="w-4 h-4 text-[#8C6D23]" />
                  <h3 className="text-sm font-display font-semibold text-[#0F2E2F]">{item.title}</h3>
                </div>
                <p className="text-xs text-[#5C6F6E] leading-relaxed">{item.description}</p>
              </div>

              <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-[#EFEAE0]">
                {item.actions.map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2E2F] bg-[#FAF7F2] border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#8C6D23]" />
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

