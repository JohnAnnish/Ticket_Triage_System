import React, { useMemo, useState } from 'react';
import { useTicketSocket } from './hooks/useTicketSocket';
import { SAMPLE_PRESETS } from './data/demoTriage';

const CATEGORY_LABELS = {
  technical_bug: 'Technical Bug',
  billing: 'Billing',
  account_issue: 'Account Issue',
  general: 'General Inquiry'
};

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function TicketEditor({ ticket, onSave, onDelete, onBackMobile }) {
  const [draft, setDraft] = useState(() => ticket.drafted_response || '');
  const [category, setCategory] = useState(() => ticket.classification?.category || 'general');
  const [priority, setPriority] = useState(() => ticket.classification?.priority || 'medium');
  const [sentiment, setSentiment] = useState(() => ticket.classification?.sentiment || 'neutral');
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isCompleted = ticket.status === 'completed';

  const handleSave = async () => {
    setSaving(true);
    setSaveToast('');
    try {
      await onSave(ticket.id, {
        drafted_response: draft,
        classification: { category, priority, sentiment }
      });
      setSaveToast('Response approved & saved');
      setTimeout(() => setSaveToast(''), 2500);
    } catch (err) {
      setSaveToast(`Failed to save (${err.message})`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="detail-inner">
      <button type="button" className="mobile-back-btn" onClick={onBackMobile}>
        ← Back to Inbox
      </button>

      {/* Ticket Header */}
      <div className="detail-header">
        <div className="detail-header-info">
          <div className="detail-title-row">
            <h1>{ticket.customer_mail}</h1>
            <span className={`badge ${ticket.status || 'pending'}`}>
              {ticket.status === 'processing' && <span className="spinner" />}
              {ticket.status || 'pending'}
            </span>
            {ticket.trace?.cacheHit && (
              <span className="badge cache-hit">pgvector Cache Hit · -40% LLM Cost</span>
            )}
          </div>
          <p className="detail-meta-line">
            <span>ID: {ticket.id}</span>
            <span>•</span>
            <span>Received {formatTime(ticket.created_at)}</span>
            {ticket.classification?.category && (
              <>
                <span>•</span>
                <span>{CATEGORY_LABELS[ticket.classification.category] || ticket.classification.category}</span>
              </>
            )}
          </p>
        </div>

        <div className="detail-actions">
          {confirmDelete ? (
            <div className="confirm-delete-group">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => onDelete(ticket.id)}
              >
                Confirm Delete
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-ghost-danger"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Customer Message */}
      <section className="section-card">
        <div className="section-title">
          <span>Customer Message</span>
          <span className="subtle-meta">Inbound Support Ticket</span>
        </div>
        <p className="ticket-raw-text">{ticket.raw_text}</p>
      </section>

      {/* Unified AI Classification + Response Draft */}
      <section className="section-card">
        <div className="section-title">
          <span>AI Triage &amp; Draft Response</span>
          {!isCompleted ? (
            <span className="badge processing">
              <span className="spinner" />
              {ticket.status === 'pending' ? 'Queued in Redis...' : 'Classifying & drafting...'}
            </span>
          ) : (
            <span className="badge completed">Ready for Review</span>
          )}
        </div>

        <div className="classification-row">
          <div className="form-group">
            <label htmlFor="cat-select">Category</label>
            <select
              id="cat-select"
              className="form-control"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={!isCompleted}
            >
              <option value="technical_bug">Technical Bug</option>
              <option value="billing">Billing</option>
              <option value="account_issue">Account Issue</option>
              <option value="general">General Inquiry</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="pri-select">Priority</label>
            <select
              id="pri-select"
              className="form-control"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              disabled={!isCompleted}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="sen-select">Sentiment</label>
            <select
              id="sen-select"
              className="form-control"
              value={sentiment}
              onChange={(e) => setSentiment(e.target.value)}
              disabled={!isCompleted}
            >
              <option value="happy">Happy</option>
              <option value="neutral">Neutral</option>
              <option value="frustrated">Frustrated</option>
              <option value="angry">Angry</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="draft-box">Suggested Reply</label>
          <textarea
            id="draft-box"
            className="draft-textarea"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              isCompleted
                ? 'Edit or approve the AI-drafted reply...'
                : 'AI worker is generating classification and reply...'
            }
            disabled={!isCompleted}
          />
        </div>

        <div className="draft-footer">
          <span className="save-toast" role="status" aria-live="polite">
            {saveToast}
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving || !isCompleted}
          >
            {saving ? 'Saving...' : 'Approve & Save Reply'}
          </button>
        </div>

        {/* Collapsible Pipeline Execution Trace */}
        {ticket.trace && (
          <details className="trace-details">
            <summary className="trace-summary">
              <span>Pipeline Execution Trace</span>
              <span className="trace-summary-pills">
                <span className="trace-pill">Queue {ticket.trace.queueTimeMs}ms</span>
                {ticket.trace.latencyMs !== null && (
                  <span className="trace-pill">Total {ticket.trace.latencyMs}ms</span>
                )}
                <span className={`trace-pill ${ticket.trace.cacheHit ? 'pill-hit' : 'pill-llm'}`}>
                  {ticket.trace.cacheHit ? 'PGVECTOR CACHE HIT' : 'DEEPSEEK INFERENCE'}
                </span>
              </span>
            </summary>
            <div className="trace-steps">
              <div className="trace-step">
                <strong>1. BullMQ / Redis Queue</strong>
                <span>Accepted ticket <code>{ticket.id}</code> and dispatched worker job ({ticket.trace.queueTimeMs}ms)</span>
              </div>
              <div className="trace-step">
                <strong>2. Embedding + Supabase pgvector Cache</strong>
                <span>
                  Model: {ticket.trace.embeddingModel} ·{' '}
                  {ticket.trace.cacheHit
                    ? `Matched ${ticket.trace.matchedId} (similarity ${ticket.trace.similarity}) → LLM bypassed`
                    : `Max similarity ${ticket.trace.similarity ?? '—'} (< 0.85 threshold) → Cache miss`}
                </span>
              </div>
              <div className="trace-step">
                <strong>3. AI Triage &amp; Socket.io Delivery</strong>
                <span>
                  {ticket.trace.model} · Status pushed live to agent dashboard
                </span>
              </div>
            </div>
          </details>
        )}
      </section>
    </div>
  );
}

export default function App() {
  const {
    tickets,
    isConnected,
    activeTicket,
    setActiveTicketId,
    loading,
    isDemoMode,
    apiBase,
    createTicket,
    saveOverride,
    deleteTicket,
    connectBackend,
    switchToDemo,
    resetDemo
  } = useTicketSocket();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Modals / Popovers
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [customerMail, setCustomerMail] = useState('');
  const [rawText, setRawText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiInput, setApiInput] = useState(() => apiBase || '');
  const [settingsMsg, setSettingsMsg] = useState('');

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'completed' && t.status !== 'completed') return false;
      if (statusFilter === 'queue' && t.status === 'completed') return false;
      if (!q) return true;
      return (
        t.customer_mail.toLowerCase().includes(q) ||
        t.raw_text.toLowerCase().includes(q) ||
        (t.classification?.category || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter]);

  const queueCount = useMemo(
    () => tickets.filter((t) => t.status !== 'completed').length,
    [tickets]
  );

  const handleSelectTicket = (id) => {
    setActiveTicketId(id);
    setMobileShowDetail(true);
  };

  const handleNewTicketSubmit = async (e) => {
    e.preventDefault();
    if (!customerMail.trim() || !rawText.trim()) return;
    setSubmitting(true);
    try {
      await createTicket(customerMail.trim(), rawText.trim());
      setCustomerMail('');
      setRawText('');
      setNewTicketOpen(false);
      setMobileShowDetail(true);
    } finally {
      setSubmitting(false);
    }
  };

  const applyPreset = (preset) => {
    setCustomerMail(preset.email);
    setRawText(preset.text);
  };

  const handleBackendConnect = async (e) => {
    e.preventDefault();
    const res = await connectBackend(apiInput);
    setSettingsMsg(res.message);
  };

  const editorKey = activeTicket
    ? `${activeTicket.id}:${activeTicket.status}:${activeTicket.drafted_response || ''}`
    : 'empty';

  return (
    <div className="app-shell">
      {/* Clean Single-Row Header */}
      <header className="navbar">
        <div className="nav-brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 17L12 22L22 17" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 12L12 17L22 12" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="brand-title-row">
              <span className="brand-name">TriageSystem AI</span>
              <span className={`mode-pill ${isDemoMode ? 'demo' : isConnected ? 'live' : 'offline'}`}>
                <span className="mode-dot" />
                {isDemoMode
                  ? 'Interactive Demo'
                  : isConnected
                    ? 'Live WebSocket'
                    : 'Connecting...'}
              </span>
            </div>
            <p className="brand-sub">Redis Queue · pgvector Semantic Cache · DeepSeek Triage</p>
          </div>
        </div>

        <div className="nav-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setNewTicketOpen(true)}
          >
            + New Ticket
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSettingsOpen((prev) => !prev)}
          >
            Backend API
          </button>
          {isDemoMode && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title="Reset sample inbox"
              onClick={resetDemo}
            >
              Reset
            </button>
          )}
          <a
            className="btn btn-secondary btn-sm"
            href="https://github.com/JohnAnnish/Ticket_Triage_System"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </div>
      </header>

      {/* Collapsible Backend API Panel */}
      {settingsOpen && (
        <section className="backend-panel">
          <form className="backend-form" onSubmit={handleBackendConnect}>
            <div className="form-group backend-input-wrap">
              <label htmlFor="api-url-input">
                Optional Express + Socket.io Backend URL{' '}
                <span className="subtle-meta">(leave empty to use Interactive Demo mode)</span>
              </label>
              <input
                id="api-url-input"
                type="url"
                className="form-control"
                placeholder="https://your-ticket-triage-api.onrender.com"
                value={apiInput}
                onChange={(e) => setApiInput(e.target.value)}
              />
            </div>
            <div className="backend-btns">
              <button type="submit" className="btn btn-primary btn-sm">
                Connect Live API
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setApiInput('');
                  switchToDemo();
                  setSettingsMsg('Switched to Interactive Demo mode.');
                }}
              >
                Use Demo Mode
              </button>
            </div>
          </form>
          {settingsMsg && <p className="settings-msg">{settingsMsg}</p>}
        </section>
      )}

      {/* Main 2-Pane Workspace */}
      <main className={`dashboard-container ${mobileShowDetail ? 'mobile-detail-open' : ''}`}>
        {/* Left: Searchable Inbox */}
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="sidebar-heading">
              <h2>Inbox ({tickets.length})</h2>
              {loading && <span className="spinner" />}
            </div>

            <input
              type="search"
              className="search-input"
              placeholder="Search email or issue..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            <div className="filter-tabs" role="tablist" aria-label="Filter tickets by status">
              <button
                type="button"
                className={`filter-tab ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All ({tickets.length})
              </button>
              <button
                type="button"
                className={`filter-tab ${statusFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setStatusFilter('completed')}
              >
                Ready ({tickets.length - queueCount})
              </button>
              <button
                type="button"
                className={`filter-tab ${statusFilter === 'queue' ? 'active' : ''}`}
                onClick={() => setStatusFilter('queue')}
              >
                In Queue ({queueCount})
              </button>
            </div>
          </div>

          <div className="ticket-list">
            {filteredTickets.length === 0 ? (
              <div className="empty-state">No matching tickets</div>
            ) : (
              filteredTickets.map((ticket) => (
                <button
                  type="button"
                  key={ticket.id}
                  className={`ticket-card ${activeTicket?.id === ticket.id ? 'active' : ''}`}
                  onClick={() => handleSelectTicket(ticket.id)}
                >
                  <div className="ticket-card-header">
                    <span className="ticket-email">{ticket.customer_mail}</span>
                    <span className="ticket-time">{formatTime(ticket.created_at)}</span>
                  </div>
                  <p className="ticket-preview">{ticket.raw_text}</p>
                  <div className="ticket-tags">
                    <span className={`badge ${ticket.status || 'pending'}`}>
                      {ticket.status === 'processing' && <span className="spinner" />}
                      {ticket.status || 'pending'}
                    </span>
                    {ticket.classification?.priority && (
                      <span className={`badge priority-${ticket.classification.priority}`}>
                        {ticket.classification.priority}
                      </span>
                    )}
                    {ticket.trace?.cacheHit && <span className="badge cache-hit">Cache Hit</span>}
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right: Focused Ticket Workspace */}
        <section className="detail-area">
          {activeTicket ? (
            <TicketEditor
              key={editorKey}
              ticket={activeTicket}
              onSave={saveOverride}
              onDelete={deleteTicket}
              onBackMobile={() => setMobileShowDetail(false)}
            />
          ) : (
            <div className="empty-state">
              <p>Select a ticket from the inbox or click <strong>+ New Ticket</strong> to test the pipeline.</p>
            </div>
          )}
        </section>
      </main>

      {/* Clean Modal for Simulating / Submitting a New Ticket */}
      {newTicketOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-ticket-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewTicketOpen(false);
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 id="new-ticket-title">Simulate Incoming Support Ticket</h2>
                <p className="subtle-meta">
                  Enqueues into Redis/BullMQ → checks pgvector semantic cache → classifies &amp; drafts reply
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close modal"
                onClick={() => setNewTicketOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="preset-block">
              <span className="preset-label">Quick presets</span>
              <div className="preset-chips">
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="preset-chip"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form className="modal-form" onSubmit={handleNewTicketSubmit}>
              <div className="form-group">
                <label htmlFor="modal-email">Customer Email</label>
                <input
                  id="modal-email"
                  type="email"
                  className="form-control"
                  placeholder="customer@domain.com"
                  value={customerMail}
                  onChange={(e) => setCustomerMail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="modal-text">Issue Description</label>
                <textarea
                  id="modal-text"
                  className="form-control"
                  rows={4}
                  placeholder="Describe the billing issue, technical error, or account request..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  required
                />
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setNewTicketOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Enqueue & Triage Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
