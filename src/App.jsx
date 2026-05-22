import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  Check,
  ChevronRight,
  ExternalLink,
  Filter,
  GitCompareArrows,
  HeartPulse,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X
} from "lucide-react";
import { isRecentlyUpdated, searchClinicalTrials } from "./api/clinicalTrials.js";
import { useDebouncedValue } from "./hooks/useDebouncedValue.js";

const DEFAULT_QUERY = "Alzheimer's disease";
const WATCHLIST_KEY = "clinical-trial-tracker-watchlist";
const STATUS_ORDER = ["Recruiting", "Active, Not Recruiting", "Not Yet Recruiting", "Completed", "Terminated", "Withdrawn", "Suspended"];

const emptyFilters = {
  status: "All",
  phase: "All",
  studyType: "All",
  sponsorType: "All",
  hasResults: false,
  recentlyUpdated: false
};

function App() {
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [trials, setTrials] = useState([]);
  const [apiTotal, setApiTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [activeTab, setActiveTab] = useState("results");
  const [watchlist, setWatchlist] = useState(() => loadWatchlist());
  const [compareIds, setCompareIds] = useState([]);
  const debouncedQuery = useDebouncedValue(query);

  useEffect(() => {
    let cancelled = false;
    async function runSearch() {
      const trimmed = debouncedQuery.trim();
      if (!trimmed) {
        setTrials([]);
        setApiTotal(0);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        const result = await searchClinicalTrials(trimmed);
        if (cancelled) return;
        setTrials(result.trials);
        setApiTotal(result.totalCount);
        setSelectedId(result.trials[0]?.id ?? "");
        setCompareIds([]);
      } catch (requestError) {
        if (cancelled) return;
        setError(requestError.message || "Unable to fetch clinical trials.");
        setTrials([]);
        setApiTotal(0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    runSearch();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  useEffect(() => {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
  }, [watchlist]);

  const optionSets = useMemo(() => ({
    statuses: ["All", ...sortOptions(unique(trials.map((trial) => trial.status)), STATUS_ORDER)],
    phases: ["All", ...unique(trials.flatMap((trial) => trial.phases.length ? trial.phases : [trial.phase]))],
    studyTypes: ["All", ...unique(trials.map((trial) => trial.studyType))],
    sponsorTypes: ["All", ...unique(trials.map((trial) => trial.sponsorType))]
  }), [trials]);

  const filteredTrials = useMemo(() => {
    return trials.filter((trial) => {
      if (filters.status !== "All" && trial.status !== filters.status) return false;
      if (filters.phase !== "All" && !trial.phases.includes(filters.phase) && trial.phase !== filters.phase) return false;
      if (filters.studyType !== "All" && trial.studyType !== filters.studyType) return false;
      if (filters.sponsorType !== "All" && trial.sponsorType !== filters.sponsorType) return false;
      if (filters.hasResults && !trial.hasResults) return false;
      if (filters.recentlyUpdated && !isRecentlyUpdated(trial)) return false;
      return true;
    });
  }, [trials, filters]);

  const watchlistedTrials = useMemo(() => {
    const byId = new Map(trials.map((trial) => [trial.id, trial]));
    return Object.values(watchlist).map((item) => byId.get(item.id) ?? item);
  }, [trials, watchlist]);

  const visibleTrials = activeTab === "watchlist" ? watchlistedTrials : filteredTrials;
  const selectedTrial = [...trials, ...watchlistedTrials].find((trial) => trial.id === selectedId) ?? visibleTrials[0];
  const comparedTrials = compareIds.map((id) => [...trials, ...watchlistedTrials].find((trial) => trial.id === id)).filter(Boolean);
  const summary = useMemo(() => buildSummary(filteredTrials), [filteredTrials]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function toggleWatchlist(trial) {
    setWatchlist((current) => {
      const next = { ...current };
      if (next[trial.id]) {
        delete next[trial.id];
      } else {
        next[trial.id] = trial;
      }
      return next;
    });
  }

  function toggleCompare(trial) {
    setCompareIds((current) => {
      if (current.includes(trial.id)) return current.filter((id) => id !== trial.id);
      if (current.length >= 3) return current;
      return [...current, trial.id];
    });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <div className="brandline">
            <HeartPulse size={24} aria-hidden="true" />
            <span>Clinical Trial Tracker</span>
          </div>
          <p>Public trial discovery dashboard powered by ClinicalTrials.gov data.</p>
        </div>
        <div className="source-note">
          Research/navigation only. Not medical advice.
        </div>
      </header>

      <section className="control-band" aria-label="Search and filters">
        <div className="search-row">
          <label className="search-box">
            <Search size={20} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search condition, drug, sponsor, NCT ID, or free text"
              aria-label="Search clinical trials"
            />
          </label>
          <button className="ghost-button" type="button" onClick={() => setQuery("breast cancer")}>
            <Sparkles size={16} aria-hidden="true" />
            Breast cancer
          </button>
          <button className="ghost-button" type="button" onClick={() => setFilters(emptyFilters)}>
            <X size={16} aria-hidden="true" />
            Clear filters
          </button>
        </div>

        <div className="filters-grid">
          <SelectFilter icon={<Filter size={15} />} label="Status" value={filters.status} options={optionSets.statuses} onChange={(value) => updateFilter("status", value)} />
          <SelectFilter label="Phase" value={filters.phase} options={optionSets.phases} onChange={(value) => updateFilter("phase", value)} />
          <SelectFilter label="Study type" value={filters.studyType} options={optionSets.studyTypes} onChange={(value) => updateFilter("studyType", value)} />
          <SelectFilter label="Sponsor type" value={filters.sponsorType} options={optionSets.sponsorTypes} onChange={(value) => updateFilter("sponsorType", value)} />
          <ToggleFilter label="Has results" checked={filters.hasResults} onChange={(checked) => updateFilter("hasResults", checked)} />
          <ToggleFilter label="Updated recently" checked={filters.recentlyUpdated} onChange={(checked) => updateFilter("recentlyUpdated", checked)} />
        </div>
      </section>

      <section className="metrics-grid" aria-label="Summary metrics">
        <Metric icon={<BarChart3 size={18} />} label="Trials returned" value={loading ? "..." : apiTotal.toLocaleString()} detail={`${filteredTrials.length} shown`} />
        <Metric icon={<Activity size={18} />} label="Recruiting" value={summary.recruiting} detail="Open or soon-to-open status" />
        <Metric icon={<CalendarClock size={18} />} label="Recently updated" value={summary.recent} detail="Within 180 days" />
        <Metric icon={<Bookmark size={18} />} label="Watchlist" value={watchlistedTrials.length} detail="Saved locally" />
      </section>

      <section className="insight-strip">
        <div>
          <span>Phases</span>
          <strong>{summary.phaseText || "No phase data"}</strong>
        </div>
        <div>
          <span>Top sponsors</span>
          <strong>{summary.topSponsors || "No sponsor data"}</strong>
        </div>
      </section>

      <section className={`workspace-grid ${activeTab === "compare" ? "compare-mode" : ""}`}>
        <div className="results-pane">
          <div className="tabs" role="tablist" aria-label="Trial result views">
            <button className={activeTab === "results" ? "active" : ""} onClick={() => setActiveTab("results")} type="button">Results</button>
            <button className={activeTab === "watchlist" ? "active" : ""} onClick={() => setActiveTab("watchlist")} type="button">Watchlist</button>
            <button className={activeTab === "compare" ? "active" : ""} onClick={() => setActiveTab("compare")} type="button">Compare</button>
          </div>

          {loading && <StateMessage icon={<Loader2 className="spin" />} title="Searching ClinicalTrials.gov" body="Fetching current public study records..." />}
          {error && <StateMessage icon={<AlertCircle />} title="Unable to load trials" body={error} />}
          {!loading && !error && activeTab !== "compare" && visibleTrials.length === 0 && (
            <StateMessage icon={<Search />} title="No trials to show" body={activeTab === "watchlist" ? "Saved trials will appear here." : "Try a broader query or clear one of the filters."} />
          )}
          {!loading && !error && activeTab !== "compare" && (
            <div className="trial-list">
              {visibleTrials.map((trial) => (
                <TrialCard
                  key={trial.id}
                  trial={trial}
                  selected={selectedTrial?.id === trial.id}
                  watched={Boolean(watchlist[trial.id])}
                  compared={compareIds.includes(trial.id)}
                  compareDisabled={!compareIds.includes(trial.id) && compareIds.length >= 3}
                  onSelect={() => setSelectedId(trial.id)}
                  onWatch={() => toggleWatchlist(trial)}
                  onCompare={() => toggleCompare(trial)}
                />
              ))}
            </div>
          )}
          {!loading && !error && activeTab === "compare" && (
            <ComparePanel trials={comparedTrials} onRemove={(id) => setCompareIds((current) => current.filter((trialId) => trialId !== id))} />
          )}
        </div>

        {activeTab !== "compare" && (
          <DetailPanel trial={selectedTrial} watched={Boolean(selectedTrial && watchlist[selectedTrial.id])} onWatch={toggleWatchlist} />
        )}
      </section>
    </main>
  );
}

function TrialCard({ trial, selected, watched, compared, compareDisabled, onSelect, onWatch, onCompare }) {
  return (
    <article className={`trial-card ${selected ? "selected" : ""}`}>
      <button className="card-main" type="button" onClick={onSelect}>
        <div className="card-title-row">
          <span className="nct">{trial.nctId}</span>
          <StatusBadge value={trial.status} />
          <PhaseBadge value={trial.phase} />
        </div>
        <h2>{trial.briefTitle}</h2>
        <div className="trial-meta">
          <span>{trial.sponsor}</span>
          <span>{trial.studyType || "Study type not listed"}</span>
          <span>{trial.startDate} - {trial.completionDate}</span>
        </div>
        <div className="tag-row">
          {trial.conditions.slice(0, 3).map((condition) => <span key={condition}>{condition}</span>)}
          {trial.conditions.length > 3 && <span>+{trial.conditions.length - 3}</span>}
        </div>
        <div className="card-foot">
          <span><MapPin size={14} aria-hidden="true" /> {trial.locationCount} locations</span>
          <span>Updated {trial.lastUpdatedDate}</span>
        </div>
      </button>
      <div className="card-actions">
        <button type="button" className={watched ? "icon-button active" : "icon-button"} onClick={onWatch} aria-label={watched ? "Remove from watchlist" : "Save to watchlist"}>
          {watched ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
        </button>
        <button type="button" className={compared ? "icon-button active" : "icon-button"} onClick={onCompare} disabled={compareDisabled} aria-label="Toggle comparison">
          {compared ? <Check size={18} /> : <GitCompareArrows size={18} />}
        </button>
        <a className="icon-button" href={trial.url} target="_blank" rel="noreferrer" aria-label="Open on ClinicalTrials.gov">
          <ExternalLink size={18} />
        </a>
      </div>
    </article>
  );
}

function DetailPanel({ trial, watched, onWatch }) {
  if (!trial) {
    return <aside className="detail-panel"><StateMessage icon={<ChevronRight />} title="Select a trial" body="Trial details will appear here." /></aside>;
  }

  const designBits = [
    trial.studyType,
    trial.allocation,
    trial.interventionModel,
    trial.masking,
    trial.primaryPurpose,
    trial.observationalModel,
    trial.timePerspective
  ].filter(Boolean);

  return (
    <aside className="detail-panel">
      <div className="detail-header">
        <div>
          <span className="nct">{trial.nctId}</span>
          <h2>{trial.officialTitle}</h2>
        </div>
        <button type="button" className={watched ? "icon-button active" : "icon-button"} onClick={() => onWatch(trial)} aria-label={watched ? "Remove from watchlist" : "Save to watchlist"}>
          {watched ? <BookmarkCheck size={19} /> : <Bookmark size={19} />}
        </button>
      </div>

      <div className="detail-badges">
        <StatusBadge value={trial.status} />
        <PhaseBadge value={trial.phase} />
        {trial.hasResults && <span className="badge neutral">Has results</span>}
      </div>

      <DetailSection title="Brief Summary">
        <p>{trial.briefSummary}</p>
      </DetailSection>
      <DetailSection title="Study Design">
        <div className="stacked-tags">{designBits.map((item) => <span key={item}>{item}</span>)}</div>
      </DetailSection>
      <DetailSection title="Eligibility Criteria">
        <p className="preline">{trial.eligibilityCriteria}</p>
      </DetailSection>
      <DetailSection title="Primary Outcomes">
        {trial.primaryOutcomes.length ? trial.primaryOutcomes.map((outcome) => (
          <div className="outcome" key={`${outcome.measure}-${outcome.timeFrame}`}>
            <strong>{outcome.measure}</strong>
            <span>{outcome.timeFrame}</span>
            {outcome.description && <p>{outcome.description}</p>}
          </div>
        )) : <p>No primary outcomes listed.</p>}
      </DetailSection>
      <DetailSection title="Conditions">
        <div className="stacked-tags">{trial.conditions.map((item) => <span key={item}>{item}</span>)}</div>
      </DetailSection>
      <DetailSection title="Interventions">
        <div className="stacked-tags">{trial.interventions.map((item) => <span key={`${item.type}-${item.name}`}>{item.type ? `${item.type}: ` : ""}{item.name}</span>)}</div>
      </DetailSection>
      <DetailSection title="Sponsor and Collaborators">
        <p><strong>{trial.sponsor}</strong>{trial.sponsorType ? ` (${trial.sponsorType})` : ""}</p>
        {trial.collaborators.length > 0 && <p>{trial.collaborators.map((item) => item.name).join(", ")}</p>}
      </DetailSection>
      <DetailSection title="Locations">
        {trial.locations.length ? (
          <ul className="location-list">
            {trial.locations.slice(0, 8).map((location, index) => (
              <li key={`${location.facility}-${index}`}>
                <strong>{location.facility || "Facility not listed"}</strong>
                <span>{[location.city, location.state, location.country].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : <p>No location data listed.</p>}
      </DetailSection>
      <DetailSection title="Important Dates">
        <dl className="date-grid">
          <div><dt>Start</dt><dd>{trial.startDate}</dd></div>
          <div><dt>Primary completion</dt><dd>{trial.primaryCompletionDate}</dd></div>
          <div><dt>Completion</dt><dd>{trial.completionDate}</dd></div>
          <div><dt>Last updated</dt><dd>{trial.lastUpdatedDate}</dd></div>
        </dl>
      </DetailSection>
      <a className="external-link" href={trial.url} target="_blank" rel="noreferrer">
        Open on ClinicalTrials.gov <ExternalLink size={16} aria-hidden="true" />
      </a>
    </aside>
  );
}

function ComparePanel({ trials, onRemove }) {
  if (!trials.length) {
    return <StateMessage icon={<GitCompareArrows />} title="Select up to 3 trials" body="Use the compare button on result cards to build a side-by-side view." />;
  }

  const rows = [
    ["NCT ID", (trial) => <a href={trial.url} target="_blank" rel="noreferrer">{trial.nctId}</a>],
    ["Official title", (trial) => trial.officialTitle],
    ["Brief summary", (trial) => <p className="compare-long-text">{trial.briefSummary}</p>],
    ["Phase", (trial) => trial.phase],
    ["Status", (trial) => trial.status],
    ["Study type", (trial) => trial.studyType || "Not listed"],
    ["Sponsor", (trial) => <CompareList items={[`${trial.sponsor}${trial.sponsorType ? ` (${trial.sponsorType})` : ""}`]} />],
    ["Collaborators", (trial) => <CompareList items={trial.collaborators.map((item) => `${item.name}${item.class ? ` (${item.class})` : ""}`)} />],
    ["Enrollment", (trial) => trial.enrollment?.toLocaleString() ?? "Not listed"],
    ["Study design", (trial) => <CompareList items={[
      trial.allocation,
      trial.interventionModel,
      trial.masking,
      trial.primaryPurpose,
      trial.observationalModel,
      trial.timePerspective
    ].filter(Boolean)} />],
    ["Start date", (trial) => trial.startDate],
    ["Primary completion date", (trial) => trial.primaryCompletionDate],
    ["Completion date", (trial) => trial.completionDate],
    ["Last updated", (trial) => trial.lastUpdatedDate],
    ["Has results", (trial) => trial.hasResults ? "Yes" : "No"],
    ["Conditions", (trial) => <CompareList items={trial.conditions} />],
    ["Interventions", (trial) => <CompareList items={trial.interventions.map((item) => `${item.type ? `${item.type}: ` : ""}${item.name}`)} />],
    ["Primary outcomes", (trial) => <CompareOutcomes outcomes={trial.primaryOutcomes} />],
    ["Eligibility criteria", (trial) => <p className="compare-long-text preline">{trial.eligibilityCriteria}</p>],
    ["Locations", (trial) => <CompareLocations locations={trial.locations} locationCount={trial.locationCount} />]
  ];

  return (
    <div className="compare-workspace">
      <div className="compare-heading">
        <div>
          <span>{trials.length} of 3 selected</span>
          <h2>Full Trial Comparison</h2>
        </div>
        <p>Use the result cards to add or remove studies. Long-form fields are shown in full for side-by-side review.</p>
      </div>
      <div className="compare-table-wrap">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Field</th>
              {trials.map((trial) => (
                <th key={trial.id}>
                  <button type="button" className="mini-remove" onClick={() => onRemove(trial.id)} aria-label={`Remove ${trial.nctId} from comparison`}>
                    <X size={14} />
                  </button>
                  <span className="compare-nct">{trial.nctId}</span>
                  <strong>{trial.briefTitle}</strong>
                  <div className="compare-badges">
                    <StatusBadge value={trial.status} />
                    <PhaseBadge value={trial.phase} />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, getValue]) => (
              <tr key={label}>
                <td>{label}</td>
                {trials.map((trial) => <td key={`${trial.id}-${label}`}>{getValue(trial)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompareList({ items }) {
  const cleanItems = items.filter(Boolean);
  if (!cleanItems.length) return "Not listed";

  return (
    <ul className="compare-list">
      {cleanItems.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
    </ul>
  );
}

function CompareOutcomes({ outcomes }) {
  if (!outcomes.length) return "No primary outcomes listed.";

  return (
    <div className="compare-outcomes">
      {outcomes.map((outcome, index) => (
        <div key={`${outcome.measure}-${index}`}>
          <strong>{outcome.measure}</strong>
          {outcome.timeFrame && <span>{outcome.timeFrame}</span>}
          {outcome.description && <p>{outcome.description}</p>}
        </div>
      ))}
    </div>
  );
}

function CompareLocations({ locations, locationCount }) {
  if (!locations.length) return "No location data listed.";

  return (
    <div>
      <p className="compare-location-count">{locationCount} total locations</p>
      <ul className="compare-list">
        {locations.map((location, index) => (
          <li key={`${location.facility}-${index}`}>
            <strong>{location.facility || "Facility not listed"}</strong>
            <span>{[location.city, location.state, location.country].filter(Boolean).join(", ")}</span>
            {location.status && <em>{location.status}</em>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SelectFilter({ icon, label, value, options, onChange }) {
  return (
    <label className="filter-control">
      <span>{icon}{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.filter(Boolean).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function ToggleFilter({ label, checked, onChange }) {
  return (
    <label className="toggle-control">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Metric({ icon, label, value, detail }) {
  return (
    <div className="metric">
      <span className="metric-icon">{icon}</span>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function StateMessage({ icon, title, body }) {
  return (
    <div className="state-message">
      {icon}
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="detail-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function StatusBadge({ value }) {
  const status = value || "Unknown";
  const className = status.toLowerCase().replaceAll(" ", "-").replaceAll(",", "");
  return <span className={`badge status ${className}`}>{status}</span>;
}

function PhaseBadge({ value }) {
  return <span className="badge phase">{value || "Phase not listed"}</span>;
}

function buildSummary(trials) {
  const phaseCounts = countBy(trials.flatMap((trial) => trial.phases.length ? trial.phases : [trial.phase]).filter(Boolean));
  const sponsorCounts = countBy(trials.map((trial) => trial.sponsor).filter(Boolean));
  const recruiting = trials.filter((trial) => ["Recruiting", "Not Yet Recruiting"].includes(trial.status)).length;
  const recent = trials.filter((trial) => isRecentlyUpdated(trial)).length;

  return {
    recruiting,
    recent,
    phaseText: topEntries(phaseCounts, 4).map(([name, count]) => `${name} ${count}`).join(" | "),
    topSponsors: topEntries(sponsorCounts, 3).map(([name, count]) => `${name} (${count})`).join(" | ")
  };
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function countBy(values) {
  return values.reduce((counts, value) => {
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

function topEntries(counts, limit) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function sortOptions(values, preferred) {
  return values.sort((a, b) => {
    const aIndex = preferred.indexOf(a);
    const bIndex = preferred.indexOf(b);
    if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });
}

function loadWatchlist() {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default App;
