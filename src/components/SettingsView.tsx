import React, { useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import type { AnalysisHistoryItem, UserPreferences } from '../types/analytics';

interface SettingsViewProps {
  preferences: UserPreferences;
  history: AnalysisHistoryItem[];
  onSavePreferences: (next: Partial<UserPreferences>) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  history,
  onSavePreferences,
  onClearHistory,
}) => {
  const [form, setForm] = useState<UserPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSavePreferences(form);
      setSavedNotice('Preferences persisted to SQLite database.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#0F2E2F] tracking-tight">
          System Settings &amp; Preferences
        </h1>
        <p className="text-xs text-[#5C6F6E] mt-1">
          Configure analytical defaults and manage persisted SQLite analysis history
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#E4DDD0] rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#3D5252] mb-1">
              Analyst / Author Name
            </label>
            <input
              type="text"
              value={form.analystName}
              onChange={(e) => setForm({ ...form, analystName: e.target.value })}
              className="w-full text-xs border border-[#E4DDD0] rounded-lg px-3 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3D5252] mb-1">
              Department / Organization
            </label>
            <input
              type="text"
              value={form.organizationName}
              onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
              className="w-full text-xs border border-[#E4DDD0] rounded-lg px-3 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3D5252] mb-1">
              Display Currency Symbol
            </label>
            <select
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full text-xs border border-[#E4DDD0] rounded-lg px-3 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            >
              <option value="$">$ (USD)</option>
              <option value="€">€ (EUR)</option>
              <option value="£">£ (GBP)</option>
              <option value="₹">₹ (INR)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3D5252] mb-1">
              Default K-Means Clusters (k)
            </label>
            <input
              type="number"
              min={2}
              max={8}
              value={form.defaultK}
              onChange={(e) => setForm({ ...form, defaultK: Number(e.target.value) })}
              className="w-full text-xs font-mono border border-[#E4DDD0] rounded-lg px-3 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3D5252] mb-1">
              Default IQR Outlier Multiplier
            </label>
            <select
              value={form.defaultIqrMultiplier}
              onChange={(e) => setForm({ ...form, defaultIqrMultiplier: Number(e.target.value) })}
              className="w-full text-xs font-mono border border-[#E4DDD0] rounded-lg px-3 py-2 bg-[#FAF7F2] text-[#0F2E2F] focus:outline-none focus:border-[#0F3D3E]"
            >
              <option value={1.5}>1.5x IQR (Standard Tukey Fence)</option>
              <option value={3.0}>3.0x IQR (Extreme Outliers Only)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#EFEAE0]">
          {savedNotice ? (
            <span className="text-xs text-[#1E6B52] font-medium">{savedNotice}</span>
          ) : (
            <span className="text-xs text-[#6E7D7A]">Stored in SQLite (analytics.db)</span>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F3D3E] text-[#FAF7F2] text-xs font-semibold rounded-lg hover:bg-[#0A2C2D] disabled:opacity-50 transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-[#E5CE8E]" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* SQLite History Management */}
      <div className="bg-white border border-[#E4DDD0] rounded-xl p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-display font-semibold text-[#0F2E2F]">
            SQLite Analysis History Log
          </h2>
          <p className="text-xs text-[#5C6F6E] mt-0.5">
            {history.length} saved clustering &amp; analytical execution records in database
          </p>
        </div>

        <button
          type="button"
          disabled={history.length === 0}
          onClick={onClearHistory}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#9E3229] bg-[#FDF2F1] border border-[#ECC9C5] rounded-lg hover:bg-[#FAE4E1] disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear History
        </button>
      </div>
    </div>
  );
};

