import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AIInsightsResult,
  BehaviorAnalysisResult,
  DatasetOverview,
  SegmentationResult,
  UserPreferences,
} from '../types/analytics';

function fmtMoney(val: number, currency: string): string {
  return `${currency}${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function generatePdfReport(params: {
  dataset: DatasetOverview;
  segmentation: SegmentationResult | null;
  behavior: BehaviorAnalysisResult | null;
  aiInsights: AIInsightsResult | null;
  preferences: UserPreferences;
}): void {
  const { dataset, segmentation, behavior, aiInsights, preferences } = params;
  const currency = preferences.currencySymbol || '$';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 20;
    }
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 61, 62); // Deep Teal
    doc.text(title, margin, y);
    y += 2.5;
    doc.setDrawColor(176, 141, 59); // Olive Gold
    doc.setLineWidth(0.6);
    doc.line(margin, y, margin + contentWidth, y);
    y += 6;
  };

  const addParagraph = (text: string, fontSize = 9.5) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(47, 66, 66);
    const lines = doc.splitTextToSize(text, contentWidth);
    ensureSpace(lines.length * 4.6 + 4);
    doc.text(lines, margin, y);
    y += lines.length * 4.6 + 3;
  };

  // Cover / Header Banner
  doc.setFillColor(15, 61, 62);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(250, 247, 242);
  doc.text('SMART CUSTOMER SEGMENTATION &', margin, 16);
  doc.text('BEHAVIOUR ANALYSIS REPORT', margin, 23);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(227, 212, 173);
  doc.text(
    `Dataset: ${dataset.name} (${dataset.filename})  |  Generated: ${new Date().toLocaleDateString()}`,
    margin,
    32
  );
  doc.text(
    `Prepared by: ${preferences.analystName} · ${preferences.organizationName}`,
    margin,
    37.5
  );
  y = 52;

  // 1. Executive Summary
  addSectionTitle('1. Executive Summary');
  const execText =
    aiInsights?.executiveSummary ||
    `This analytical report presents end-to-end data wrangling, exploratory statistical analysis, K-Means clustering, and customer behaviour evaluation performed on ${dataset.name} (${dataset.rowCount.toLocaleString()} records across ${dataset.columnCount} attributes). ${
      behavior
        ? `Total analyzed revenue is ${fmtMoney(behavior.totalRevenue, currency)} with an average customer spend of ${fmtMoney(behavior.avgCustomerSpending, currency)} and mean purchase frequency of ${behavior.avgPurchaseFrequency} orders.`
        : ''
    } ${
      segmentation
        ? `Clustering with K=${segmentation.k} achieved a Silhouette Score of ${segmentation.silhouetteScore} and ${segmentation.totalExplainedVariance}% cumulative PCA variance explained.`
        : ''
    }`;
  addParagraph(execText);

  // 2. Dataset Description
  addSectionTitle('2. Dataset Description');
  const numCols = dataset.eda.columns.filter((c) => c.inferredType === 'numerical').map((c) => c.name);
  const catCols = dataset.eda.columns.filter((c) => c.inferredType === 'categorical').map((c) => c.name);
  addParagraph(
    `Active Dataset State: ${dataset.usingCleaned ? 'Cleaned & Preprocessed Snapshot' : 'Original Raw Dataset'} | Records: ${dataset.rowCount.toLocaleString()} | Columns: ${dataset.columnCount} | Missing Cells: ${dataset.eda.missingTotal} | Duplicate Records: ${dataset.eda.duplicateCount}.`
  );
  addParagraph(
    `Numerical Features (${numCols.length}): ${numCols.join(', ') || 'None'}. Categorical Features (${catCols.length}): ${catCols.join(', ') || 'None'}.`
  );

  // 3. Data Cleaning Operations
  addSectionTitle('3. Data Wrangling & Cleaning Operations');
  const cc = dataset.cleaningComparison;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Metric', 'Before Cleaning', 'After Cleaning']],
    body: [
      ['Total Rows', String(cc.beforeRows), String(cc.afterRows)],
      ['Total Columns', String(cc.beforeCols), String(cc.afterCols)],
      ['Missing Values', String(cc.beforeMissing), String(cc.afterMissing)],
      ['Duplicate Records', String(cc.beforeDuplicates), String(cc.afterDuplicates)],
      ['IQR Outliers Flagged', String(cc.beforeOutliers), String(cc.afterOutliers)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 61, 62], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  if (cc.operationsApplied.length > 0) {
    addParagraph(
      `Applied Pipeline Steps: ${cc.operationsApplied.map((op) => `${op.operation} (${op.details})`).join('; ')}.`
    );
  } else {
    addParagraph('No destructive cleaning operations applied yet; baseline profiling metrics recorded.');
  }

  // 4. Exploratory Data Analysis
  addSectionTitle('4. Exploratory Data Analysis (Numerical Summary)');
  if (dataset.eda.numericalSummaries.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Attribute', 'Mean', 'Std Dev', 'Min', 'Median', 'Max', 'IQR', 'Outliers']],
      body: dataset.eda.numericalSummaries.slice(0, 10).map((s) => [
        s.column,
        s.mean.toLocaleString(),
        s.std.toLocaleString(),
        s.min.toLocaleString(),
        s.median.toLocaleString(),
        s.max.toLocaleString(),
        s.iqr.toLocaleString(),
        String(s.outlierCount),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [29, 78, 216], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // 5. Clustering Methodology & 6. Model Evaluation
  if (segmentation) {
    addSectionTitle('5. Clustering Methodology & Model Evaluation');
    addParagraph(
      `Methodology: Numerical attributes [${segmentation.features.join(', ')}] were standardized using Z-score normalization (StandardScaler) prior to fitting K-Means++ clustering (k=${segmentation.k}, multiple deterministic restarts). Dimensionality reduction to 2 components was computed via Principal Component Analysis (PCA) on the standardized covariance matrix.`
    );
    addParagraph(
      `Evaluation Metrics: Overall Silhouette Score = ${segmentation.silhouetteScore} | WCSS Inertia = ${segmentation.inertia.toLocaleString()} | PC1 Variance = ${segmentation.explainedVariance[0]}% | PC2 Variance = ${segmentation.explainedVariance[1]}% | Total 2D Variance Explained = ${segmentation.totalExplainedVariance}%.`
    );

    // 7. Customer Segment Descriptions
    addSectionTitle('6. Customer Segment Profiles');
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Segment', 'Customers', 'Share', 'Total Revenue', 'Rev Share', 'Avg Freq', 'Silhouette']],
      body: segmentation.clusters.map((c) => [
        c.label,
        String(c.size),
        `${c.percentage}%`,
        fmtMoney(c.totalRevenue, currency),
        `${c.revenueShare}%`,
        c.avgPurchaseFrequency.toFixed(1),
        String(c.silhouetteAvg),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [10, 37, 64], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

    for (const c of segmentation.clusters) {
      addParagraph(`• ${c.label}: ${c.rationale}`, 9);
    }

    // 8. Embedded Vector Visualization: Revenue Share by Segment
    ensureSpace(58);
    addSectionTitle('7. Segment Revenue & Size Visualization');
    const maxRev = Math.max(1, ...segmentation.clusters.map((c) => c.totalRevenue));
    const chartTop = y;
    const barAreaWidth = contentWidth - 52;
    segmentation.clusters.forEach((c, idx) => {
      const rowY = chartTop + idx * 9.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(c.label.slice(0, 24), margin, rowY + 4.5);

      const barW = Math.max(2, (c.totalRevenue / maxRev) * barAreaWidth);
      doc.setFillColor(15, 61, 62);
      doc.rect(margin + 46, rowY + 0.8, barW, 5.2, 'F');

      doc.setTextColor(15, 23, 42);
      doc.text(
        `${fmtMoney(c.totalRevenue, currency)} (${c.revenueShare}%)`,
        margin + 48 + barW,
        rowY + 4.5
      );
    });
    y = chartTop + segmentation.clusters.length * 9.5 + 6;
  }

  // 9. AI-Generated Insights & Business Recommendations
  addSectionTitle('8. AI Insights & Strategic Recommendations');
  if (aiInsights) {
    if (aiInsights.purchasingBehaviourInsights.length > 0) {
      addParagraph('Purchasing Behaviour Insights:', 9.5);
      aiInsights.purchasingBehaviourInsights.forEach((item) => addParagraph(`• ${item}`, 8.8));
    }
    if (aiInsights.retentionStrategies.length > 0) {
      addParagraph('Retention Strategies:', 9.5);
      aiInsights.retentionStrategies.forEach((item) => addParagraph(`• ${item}`, 8.8));
    }
    if (aiInsights.marketingRecommendations.length > 0) {
      addParagraph('Marketing Recommendations:', 9.5);
      aiInsights.marketingRecommendations.forEach((item) => addParagraph(`• ${item}`, 8.8));
    }
    if (aiInsights.growthOpportunities.length > 0) {
      addParagraph('Growth Opportunities:', 9.5);
      aiInsights.growthOpportunities.forEach((item) => addParagraph(`• ${item}`, 8.8));
    }
  } else {
    addParagraph(
      'AI Insights were not generated prior to PDF export. Run "Generate AI Insights" on the AI Insights tab to include Gemini-synthesized recommendations in future exports.'
    );
  }

  // 10. Conclusion
  addSectionTitle('9. Conclusion');
  addParagraph(
    `This automated Data Mining pipeline successfully transformed raw customer records into ${segmentation ? segmentation.k : 'distinct'} empirically validated segments. By combining IQR outlier diagnostics, StandardScaler normalization, K-Means++ clustering, PCA visualization, and behaviour attribution, decision-makers can allocate retention and acquisition budgets directly toward high-impact customer cohorts.`
  );

  // Page footer numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Smart Customer Segmentation & Behaviour Analysis System · Page ${p} of ${totalPages}`,
      margin,
      pageHeight - 8
    );
  }

  const safeName = dataset.name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  doc.save(`${safeName}_analysis_report.pdf`);
}
