import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, RefreshCw, Search, Upload } from 'lucide-react';
import type { DatasetOverview } from '../types/analytics';
import { triggerDownload } from '../utils/api';

interface UploadViewProps {
  dataset: DatasetOverview | null;
  loading: boolean;
  onUploadFile: (file: File) => Promise<void>;
  onLoadSample: () => Promise<void>;
}

export const UploadView: React.FC<UploadViewProps> = ({
  dataset,
  loading,
  onUploadFile,
  onLoadSample,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploadError(null);
    try {
      await onUploadFile(file);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse dataset.');
    }
  };

  const previewColumns = dataset?.eda.columns.map((c) => c.name) ?? [];
  const filteredPreview = (dataset?.preview ?? []).filter((row) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return Object.values(row).some((val) => val !== null && String(val).toLowerCase().includes(q));
  });

  const numCols = dataset?.eda.columns.filter((c) => c.inferredType === 'numerical') ?? [];
  const catCols = dataset?.eda.columns.filter((c) => c.inferredType === 'categorical') ?? [];
  const idCols = dataset?.eda.columns.filter((c) => c.inferredType === 'identifier' || c.inferredType === 'date') ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
            Dataset Upload &amp; Ingestion
          </h1>
          <p className="text-xs text-[#5C6F6E] mt-1">
            Import CSV or Excel (.xlsx, .xls) customer datasets for profiling, wrangling, and segmentation
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerDownload('/api/sample-dataset')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2E2F] bg-white border border-[#E4DDD0] rounded-lg hover:bg-[#F3EFE6] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#8C6D23]" />
            Download Sample CSV
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E5CE8E] ${loading ? 'animate-spin' : ''}`} />
            Load Sample Dataset
          </button>
        </div>
      </div>

      {/* Drag & Drop Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`bg-white border-2 border-dashed rounded-2xl p-9 text-center transition-colors ${
          dragActive ? 'border-[#0F3D3E] bg-[#F3EFE6]/60' : 'border-[#D5CCB9] hover:border-[#B08D3B]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="w-12 h-12 rounded-xl bg-[#F3EFE6] border border-[#E4DDD0] text-[#0F3D3E] flex items-center justify-center mx-auto mb-3">
          <Upload className="w-6 h-6 text-[#8C6D23]" />
        </div>
        <h2 className="text-lg font-display font-semibold text-[#0F2E2F]">
          Drag and drop your customer dataset here
        </h2>
        <p className="text-xs text-[#5C6F6E] mt-1 max-w-md mx-auto">
          Supports CSV (.csv) and Excel (.xlsx, .xls) files up to 30 MB. Original files are preserved intact.
        </p>

        <button
          type="button"
          disabled={loading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F3D3E] text-[#FAF7F2] text-xs font-semibold rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#E5CE8E]" />
          {loading ? 'Processing Dataset...' : 'Select File from Computer'}
        </button>

        {uploadError && (
          <div className="mt-4 text-xs text-[#8F2D26] bg-[#FDF2F2] border border-[#E6B8B5] rounded-lg px-4 py-2.5 max-w-lg mx-auto">
            {uploadError}
          </div>
        )}
      </div>

      {dataset && (
        <>
          {/* Structural Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Total Rows</div>
              <div className="text-xl font-display font-semibold text-[#0F3D3E] tabular-nums mt-1">
                {dataset.rowCount.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Total Columns</div>
              <div className="text-xl font-display font-semibold text-[#0F3D3E] tabular-nums mt-1">
                {dataset.columnCount}
              </div>
            </div>
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Missing Values</div>
              <div className="text-xl font-display font-semibold text-[#8C6D23] tabular-nums mt-1">
                {dataset.eda.missingTotal.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Duplicate Records</div>
              <div className="text-xl font-display font-semibold text-[#8C6D23] tabular-nums mt-1">
                {dataset.eda.duplicateCount.toLocaleString()}
              </div>
            </div>
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Numerical Features</div>
              <div className="text-xl font-display font-semibold text-[#1E6B52] tabular-nums mt-1">
                {numCols.length}
              </div>
            </div>
            <div className="bg-white border border-[#E4DDD0] rounded-xl p-4">
              <div className="text-xs text-[#5C6F6E]">Categorical / IDs</div>
              <div className="text-xl font-display font-semibold text-[#0F3D3E] tabular-nums mt-1">
                {catCols.length} / {idCols.length}
              </div>
            </div>
          </div>

          {/* Column Schema & Data Quality Summary */}
          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4DDD0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  Column Schema &amp; Data Quality Profile
                </h2>
                <p className="text-xs text-[#5C6F6E] mt-0.5">
                  Automated type inference, missing counts, cardinality, and formatting anomalies
                </p>
              </div>
              <div className="text-xs text-[#5C6F6E]">
                Active source: <span className="font-medium text-[#0F3D3E]">{dataset.filename}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DDD0] bg-[#FAF7F2] text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2.5 px-4">Column Name</th>
                    <th className="py-2.5 px-4">Inferred Type</th>
                    <th className="py-2.5 px-4 text-right">Missing</th>
                    <th className="py-2.5 px-4 text-right">Missing %</th>
                    <th className="py-2.5 px-4 text-right">Unique Values</th>
                    <th className="py-2.5 px-4 text-right">Inconsistent</th>
                    <th className="py-2.5 px-4">Sample Values</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-xs">
                  {dataset.eda.columns.map((col) => (
                    <tr key={col.name} className="hover:bg-[#FAF7F2]">
                      <td className="py-2.5 px-4 font-medium text-[#0F2E2F]">{col.name}</td>
                      <td className="py-2.5 px-4 capitalize text-[#3D5252]">{col.inferredType}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                        {col.missingCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#5C6F6E]">
                        {col.missingPercent}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3D5252]">
                        {col.uniqueCount}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          col.inconsistentCount > 0 ? 'text-[#8C6D23] font-semibold' : 'text-[#6E7D7A]'
                        }`}
                      >
                        {col.inconsistentCount}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#5C6F6E] max-w-[260px] truncate">
                        {col.sampleValues.map((v) => String(v)).join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dataset Preview Table */}
          <div className="bg-white border border-[#E4DDD0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4DDD0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold text-[#0F2E2F]">
                  Dataset Preview (Top 50 Rows)
                </h2>
                <p className="text-xs text-[#5C6F6E] mt-0.5">
                  Showing {filteredPreview.length} of {dataset.preview.length} previewed records
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6E7D7A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search preview rows..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF7F2] border border-[#E4DDD0] rounded-lg focus:outline-none focus:border-[#0F3D3E]"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#FAF7F2] border-b border-[#E4DDD0] z-10">
                  <tr className="text-[11px] font-semibold text-[#5C6F6E]">
                    <th className="py-2.5 px-3">#</th>
                    {previewColumns.map((col) => (
                      <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] text-xs">
                  {filteredPreview.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#FAF7F2]">
                      <td className="py-2 px-3 font-mono tabular-nums text-[#6E7D7A]">{idx + 1}</td>
                      {previewColumns.map((col) => {
                        const val = row[col];
                        const isNull = val === null || val === undefined || val === '';
                        return (
                          <td
                            key={col}
                            className={`py-2 px-3 whitespace-nowrap ${
                              typeof val === 'number' ? 'font-mono tabular-nums text-[#0F2E2F]' : 'text-[#3D5252]'
                            } ${isNull ? 'text-[#8C6D23] italic' : ''}`}
                          >
                            {isNull ? 'null' : String(val)}
                          </td>
                        );
                      })}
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
