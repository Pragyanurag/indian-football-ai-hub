import { useState } from 'react';
import { X, MessageSquareWarning, ExternalLink, Copy, Check } from 'lucide-react';

const REPO_ISSUES_URL = 'https://github.com/Pragyanurag/indian-football-ai-hub/issues/new';

export default function FeedbackModal({ open, onClose }) {
  const [category, setCategory] = useState('Wrong / Missing Player');
  const [club, setClub] = useState('');
  const [details, setDetails] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const summaryText = `[${category}]${club ? ` (${club})` : ''}: ${details.trim()}`;
  const issueUrl = `${REPO_ISSUES_URL}?title=${encodeURIComponent(
    `[${category}] ${club || 'ISL 2026-27'}`
  )}&body=${encodeURIComponent(
    `Category: ${category}\nClub: ${club || 'N/A'}\n\nDetails:\n${details.trim()}`
  )}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Feedback and report wrong player">
      <div className="feedback-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fm-header">
          <div className="fm-title-wrap">
            <MessageSquareWarning size={18} className="fm-icon" />
            <h3>Feedback / Report a Wrong Player</h3>
          </div>
          <button type="button" className="pd-close" onClick={onClose} aria-label="Close feedback modal">
            <X size={16} />
          </button>
        </div>

        <p className="fm-sub">
          Spotted a missing transfer, wrong jersey number, or stat issue? Let us know and we&apos;ll fix it.
        </p>

        <div className="fm-field">
          <label htmlFor="fb-category">Type</label>
          <select id="fb-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>Wrong / Missing Player</option>
            <option>Wrong Jersey Number</option>
            <option>Incorrect Stat / Standings</option>
            <option>Feature Suggestion</option>
          </select>
        </div>

        <div className="fm-field">
          <label htmlFor="fb-club">Club (optional)</label>
          <input
            id="fb-club"
            type="text"
            placeholder="e.g., NorthEast United FC, Bengaluru FC"
            value={club}
            onChange={(e) => setClub(e.target.value)}
          />
        </div>

        <div className="fm-field">
          <label htmlFor="fb-details">Details</label>
          <textarea
            id="fb-details"
            rows={3}
            placeholder="Player name, what needs updating, or your idea…"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>

        <div className="fm-actions">
          <a
            href={issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="share-xi-btn"
            style={{ textDecoration: 'none', justifyContent: 'center', flex: 1 }}
          >
            Submit Report <ExternalLink size={14} />
          </a>
          <button
            type="button"
            className="ghost-btn"
            onClick={handleCopy}
            disabled={!details.trim()}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
        </div>
      </div>
    </div>
  );
}
