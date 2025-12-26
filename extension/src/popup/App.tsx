import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../shared/api';
import { CurrentContext } from './CurrentContext';

// Types
interface Stats {
  users_scored: number;
  seed_trolls_count: number;
  average_score: number;
  last_calculation: string | null;
}

interface RecentTroll {
  username: string;
  troll_score: number;
  classified_at: string;
  status: string;
}

type TabType = 'dashboard' | 'trolls' | 'add' | 'settings';

interface ExportOptions {
  format: 'json' | 'csv';
  minScore: number;
  status: 'all' | 'confirmed' | 'suspected';
}

function App() {
  const { t, i18n } = useTranslation();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [recentTrolls, setRecentTrolls] = useState<RecentTroll[]>([]);
  const [offlineCount, setOfflineCount] = useState(0);

  useEffect(() => {
    checkConnection();
    checkOfflineQueue();
  }, []);

  const checkConnection = async () => {
    try {
      await api.health();
      setConnected(true);
      const scoringStatus = await api.getScoringStatus();
      setStats(scoringStatus as Stats);
      // Process any queued requests
      await api.processOfflineQueue();
    } catch {
      setConnected(false);
    } finally {
      setLoading(false);
    }
  };

  const checkOfflineQueue = async () => {
    try {
      const result = await chrome.storage.local.get('trollhunter_offline_queue');
      const queue = result['trollhunter_offline_queue'] || [];
      setOfflineCount(queue.length);
    } catch {
      setOfflineCount(0);
    }
  };

  const loadRecentTrolls = async () => {
    try {
      const response = await api.getRecentTrolls(20);
      setRecentTrolls(response.users as RecentTroll[]);
    } catch (error) {
      console.error('Failed to load recent trolls:', error);
    }
  };

  useEffect(() => {
    if (activeTab === 'trolls' && connected) {
      loadRecentTrolls();
    }
  }, [activeTab, connected]);

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'pl' : 'en';
    i18n.changeLanguage(newLang);
  };

  /**
   * Handle quick classify from CurrentContext component.
   * Switches to Add tab with username pre-filled (via state).
   */
  const handleQuickClassify = (username: string) => {
    setActiveTab('add');
    // The AddTrollTab will need to accept initial username
    // For now, just switch to the tab
    // TODO: Pass username to AddTrollTab via prop or context
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-white flex items-center gap-2">
          <span className="text-xl">🎯</span>
          TrollHunter
        </h1>
        <div className="flex items-center gap-2">
          {offlineCount > 0 && (
            <span className="text-xs px-2 py-1 bg-yellow-600 rounded" title={t('status.pendingSync')}>
              {offlineCount} pending
            </span>
          )}
          <button
            onClick={toggleLanguage}
            className="text-xs px-2 py-1 bg-slate-700 rounded hover:bg-slate-600"
          >
            {i18n.language === 'en' ? 'PL' : 'EN'}
          </button>
        </div>
      </div>

      {/* Current Context - TDD-001 */}
      <CurrentContext
        onClassify={handleQuickClassify}
        connected={connected || false}
      />

      {/* Connection Status */}
      <div className={`p-2 rounded-lg ${connected ? 'bg-green-900/30' : 'bg-red-900/30'}`}>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
          <span className="text-sm">
            {connected ? t('status.connected') : t('status.disconnected')}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-700">
        <TabButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')}>
          {t('tabs.dashboard')}
        </TabButton>
        <TabButton active={activeTab === 'trolls'} onClick={() => setActiveTab('trolls')}>
          {t('tabs.trolls')}
        </TabButton>
        <TabButton active={activeTab === 'add'} onClick={() => setActiveTab('add')}>
          {t('tabs.add')}
        </TabButton>
        <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')}>
          {t('tabs.settings')}
        </TabButton>
      </div>

      {/* Tab Content */}
      <div className="min-h-[200px]">
        {activeTab === 'dashboard' && (
          <DashboardTab connected={connected} stats={stats} t={t} />
        )}
        {activeTab === 'trolls' && (
          <TrollsListTab trolls={recentTrolls} connected={connected} t={t} />
        )}
        {activeTab === 'add' && (
          <AddTrollTab connected={connected} t={t} onSuccess={loadRecentTrolls} />
        )}
        {activeTab === 'settings' && (
          <SettingsTab t={t} />
        )}
      </div>

      {/* Footer */}
      <div className="text-xs text-gray-500 text-center pt-2 border-t border-gray-700">
        TrollHunter v0.1.0 • {t('footer.localOnly')}
      </div>
    </div>
  );
}

// Tab Button Component
function TabButton({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-2 text-xs font-medium transition-colors ${
        active
          ? 'text-blue-400 border-b-2 border-blue-400'
          : 'text-gray-400 hover:text-gray-300'
      }`}
    >
      {children}
    </button>
  );
}

// Dashboard Tab
function DashboardTab({ connected, stats, t }: { connected: boolean | null; stats: Stats | null; t: (key: string) => string }) {
  const [showExport, setShowExport] = useState(false);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'json',
    minScore: 0.3,
    status: 'all',
  });
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setExportMessage(null);

    try {
      const params: Record<string, string> = {
        format: exportOptions.format,
        min_score: exportOptions.minScore.toString(),
      };
      if (exportOptions.status !== 'all') {
        params.status = exportOptions.status;
      }

      const data = await api.exportUsers(params);

      // Create and download file
      let content: string;
      let mimeType: string;
      let extension: string;

      if (exportOptions.format === 'csv') {
        // For CSV, the API returns CSV text or we need to convert
        if (typeof data === 'string') {
          content = data;
        } else {
          // Convert JSON to CSV
          const users = (data as { users?: unknown[] }).users || [];
          if (users.length === 0) {
            content = 'username,troll_score,status,classified_at\n';
          } else {
            const headers = Object.keys(users[0] as object).join(',');
            const rows = users.map((u: unknown) => Object.values(u as object).join(','));
            content = [headers, ...rows].join('\n');
          }
        }
        mimeType = 'text/csv';
        extension = 'csv';
      } else {
        content = JSON.stringify(data, null, 2);
        mimeType = 'application/json';
        extension = 'json';
      }

      // Trigger download
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trollhunter-export-${new Date().toISOString().split('T')[0]}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportMessage({ type: 'success', text: t('export.success') || 'Export downloaded!' });
      setShowExport(false);
    } catch (error) {
      console.error('Export failed:', error);
      setExportMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Export failed',
      });
    } finally {
      setExporting(false);
    }
  };

  if (!connected) {
    return (
      <div className="text-center py-8 text-gray-400">
        <p>{t('status.startBackend')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {stats && (
        <div className="grid grid-cols-2 gap-2">
          <StatCard label={t('stats.trackedUsers')} value={stats.users_scored.toString()} />
          <StatCard label={t('stats.confirmedTrolls')} value={stats.seed_trolls_count.toString()} highlight />
          <StatCard label={t('stats.avgScore')} value={`${(stats.average_score * 100).toFixed(1)}%`} />
          <StatCard
            label={t('stats.lastUpdate')}
            value={stats.last_calculation ? new Date(stats.last_calculation).toLocaleDateString() : t('stats.never')}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <ActionButton onClick={() => api.recalculateScores()} icon="🔄">
          {t('actions.recalculate')}
        </ActionButton>
        <ActionButton onClick={() => setShowExport(true)} icon="📤">
          {t('actions.export')}
        </ActionButton>
      </div>

      {exportMessage && (
        <div className={`text-xs p-2 rounded ${
          exportMessage.type === 'success' ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
        }`}>
          {exportMessage.text}
        </div>
      )}

      {/* Export Modal */}
      {showExport && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-slate-800 rounded-lg p-4 w-72 max-w-full mx-4">
            <h3 className="text-sm font-bold text-white mb-3">
              {t('export.title') || 'Export Users'}
            </h3>

            <div className="space-y-3">
              {/* Format selection */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  {t('export.format') || 'Format'}
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setExportOptions({ ...exportOptions, format: 'json' })}
                    className={`flex-1 py-1.5 text-xs rounded ${
                      exportOptions.format === 'json'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-700 text-gray-300'
                    }`}
                  >
                    JSON
                  </button>
                  <button
                    onClick={() => setExportOptions({ ...exportOptions, format: 'csv' })}
                    className={`flex-1 py-1.5 text-xs rounded ${
                      exportOptions.format === 'csv'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-700 text-gray-300'
                    }`}
                  >
                    CSV
                  </button>
                </div>
              </div>

              {/* Minimum score */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  {t('export.minScore') || 'Min Score'}: {(exportOptions.minScore * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="0.9"
                  step="0.1"
                  value={exportOptions.minScore}
                  onChange={(e) => setExportOptions({ ...exportOptions, minScore: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>

              {/* Status filter */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  {t('export.status') || 'Status'}
                </label>
                <select
                  value={exportOptions.status}
                  onChange={(e) => setExportOptions({ ...exportOptions, status: e.target.value as ExportOptions['status'] })}
                  className="w-full px-2 py-1.5 bg-slate-700 border border-slate-600 rounded text-xs text-white"
                >
                  <option value="all">{t('export.all') || 'All'}</option>
                  <option value="confirmed">{t('export.confirmed') || 'Confirmed only'}</option>
                  <option value="suspected">{t('export.suspected') || 'Suspected only'}</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setShowExport(false)}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 rounded text-xs"
              >
                {t('common.cancel') || 'Cancel'}
              </button>
              <button
                onClick={handleExport}
                disabled={exporting}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded text-xs"
              >
                {exporting ? (t('export.exporting') || 'Exporting...') : (t('export.download') || 'Download')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Trolls List Tab
function TrollsListTab({ trolls, connected, t }: { trolls: RecentTroll[]; connected: boolean | null; t: (key: string) => string }) {
  if (!connected) {
    return <div className="text-center py-8 text-gray-400">{t('status.startBackend')}</div>;
  }

  if (trolls.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400">
        <p>{t('trolls.empty')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2 max-h-[250px] overflow-y-auto">
      {trolls.map((troll) => (
        <div
          key={troll.username}
          className="flex items-center justify-between p-2 bg-slate-800 rounded-lg"
        >
          <div>
            <a
              href={`https://twitter.com/${troll.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline text-sm font-medium"
            >
              @{troll.username}
            </a>
            <div className="text-xs text-gray-500">
              {new Date(troll.classified_at).toLocaleDateString()}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ScoreBadge score={troll.troll_score} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Add Troll Tab
function AddTrollTab({ connected, t, onSuccess }: { connected: boolean | null; t: (key: string) => string; onSuccess: () => void }) {
  const [username, setUsername] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;

    setSubmitting(true);
    setMessage(null);

    try {
      await api.classifyUser({
        username: username.replace('@', ''),
        twitter_id: username.replace('@', ''),
        classification: {
          source: 'manual',
          reason: reason || 'Manually flagged from popup',
          confidence: 0.9,
        },
        user_data: null,
      });

      setMessage({ type: 'success', text: t('add.success') });
      setUsername('');
      setReason('');
      onSuccess();
    } catch (error) {
      setMessage({ type: 'error', text: t('add.error') });
      console.error('Failed to add troll:', error);
    } finally {
      setSubmitting(false);
    }
  };

  if (!connected) {
    return <div className="text-center py-8 text-gray-400">{t('status.startBackend')}</div>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs text-gray-400 mb-1">{t('add.username')}</label>
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="@username"
          className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">{t('add.reason')}</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('add.reasonPlaceholder')}
          rows={2}
          className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none"
        />
      </div>

      {message && (
        <div className={`text-xs p-2 rounded ${message.type === 'success' ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'}`}>
          {message.text}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || !username.trim()}
        className="w-full py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition-colors"
      >
        {submitting ? t('add.submitting') : t('add.submit')}
      </button>
    </form>
  );
}

// Settings Tab
function SettingsTab({ t }: { t: (key: string) => string }) {
  const [settings, setSettings] = useState({
    showBadges: true,
    showFlagButton: true,
    minScoreForBadge: 0.3,
    autoSync: true,
  });
  const [isOnListPage, setIsOnListPage] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error' | 'loading'; text: string } | null>(null);

  useEffect(() => {
    // Load settings from storage
    chrome.storage.sync.get(['trollhunterSettings'], (result) => {
      if (result.trollhunterSettings) {
        setSettings(result.trollhunterSettings);
      }
    });

    // Check if current tab is a Twitter list page
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const url = tabs[0]?.url || '';
      setIsOnListPage(/^https:\/\/(x|twitter)\.com\/i\/lists\/\d+/.test(url));
    });
  }, []);

  const updateSetting = (key: string, value: unknown) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    chrome.storage.sync.set({ trollhunterSettings: newSettings });
  };

  const handleImportList = async () => {
    setImportStatus({ type: 'loading', text: t('import.scraping') || 'Scraping list...' });

    try {
      // Send message to content script to scrape the list
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error('No active tab');

      const response = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_LIST' });

      if (!response?.success) {
        throw new Error(response?.error || 'Failed to scrape list');
      }

      const { members, metadata } = response.data;

      // Send to backend
      const result = await api.importTwitterList({
        users: members.map((m: { username: string; displayName?: string; bio?: string }) => ({
          username: m.username,
          display_name: m.displayName,
          bio: m.bio,
        })),
        source: {
          type: 'twitter_list',
          name: metadata.listName || `List ${metadata.listId}`,
          url: metadata.url,
          credibility: 0.8,
        },
      });

      setImportStatus({
        type: 'success',
        text: `${t('import.success') || 'Imported'} ${members.length} ${t('import.users') || 'users'}`,
      });
    } catch (error) {
      console.error('Import failed:', error);
      setImportStatus({
        type: 'error',
        text: error instanceof Error ? error.message : 'Import failed',
      });
    }
  };

  return (
    <div className="space-y-3">
      <SettingToggle
        label={t('settings.showBadges')}
        checked={settings.showBadges}
        onChange={(v) => updateSetting('showBadges', v)}
      />
      <SettingToggle
        label={t('settings.showFlagButton')}
        checked={settings.showFlagButton}
        onChange={(v) => updateSetting('showFlagButton', v)}
      />
      <SettingToggle
        label={t('settings.autoSync')}
        checked={settings.autoSync}
        onChange={(v) => updateSetting('autoSync', v)}
      />

      <div>
        <label className="block text-xs text-gray-400 mb-1">
          {t('settings.minScore')}: {(settings.minScoreForBadge * 100).toFixed(0)}%
        </label>
        <input
          type="range"
          min="0.1"
          max="0.9"
          step="0.1"
          value={settings.minScoreForBadge}
          onChange={(e) => updateSetting('minScoreForBadge', parseFloat(e.target.value))}
          className="w-full"
        />
      </div>

      <button
        onClick={() => chrome.storage.local.clear()}
        className="w-full py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs transition-colors"
      >
        {t('settings.clearCache')}
      </button>

      {/* List Import Section */}
      <div className="pt-3 mt-3 border-t border-slate-700">
        <div className="text-xs text-gray-400 mb-2">{t('import.title') || 'Import Troll List'}</div>
        {isOnListPage ? (
          <button
            onClick={handleImportList}
            disabled={importStatus?.type === 'loading'}
            className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg text-xs transition-colors"
          >
            {importStatus?.type === 'loading' ? importStatus.text : (t('import.fromThisList') || 'Import from this List')}
          </button>
        ) : (
          <div className="text-xs text-gray-500 text-center py-2">
            {t('import.navigateToList') || 'Navigate to a Twitter List page to import'}
          </div>
        )}
        {importStatus && importStatus.type !== 'loading' && (
          <div className={`mt-2 text-xs p-2 rounded ${
            importStatus.type === 'success' ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
          }`}>
            {importStatus.text}
          </div>
        )}
      </div>
    </div>
  );
}

// Helper Components
function StatCard({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="bg-slate-800 rounded-lg p-2">
      <div className="text-xs text-gray-400">{label}</div>
      <div className={`text-base font-bold ${highlight ? 'text-red-400' : 'text-white'}`}>{value}</div>
    </div>
  );
}

function ActionButton({ children, onClick, icon }: { children: React.ReactNode; onClick: () => void; icon: string }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-center gap-2 px-3 py-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors text-xs"
    >
      <span>{icon}</span>
      <span>{children}</span>
    </button>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const percent = Math.round(score * 100);
  const color = score >= 0.7 ? 'bg-red-500' : score >= 0.5 ? 'bg-orange-500' : 'bg-yellow-500';
  return (
    <span className={`${color} text-white text-xs px-2 py-0.5 rounded-full font-medium`}>
      {percent}%
    </span>
  );
}

function SettingToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-sm text-gray-300">{label}</span>
      <div
        onClick={() => onChange(!checked)}
        className={`w-10 h-5 rounded-full transition-colors ${checked ? 'bg-blue-500' : 'bg-gray-600'}`}
      >
        <div
          className={`w-4 h-4 rounded-full bg-white transform transition-transform mt-0.5 ${checked ? 'translate-x-5' : 'translate-x-0.5'}`}
        />
      </div>
    </label>
  );
}

export default App;
