const API_BASE = "https://clinicaltrials.gov/api/v2";
const DEFAULT_PAGE_SIZE = 40;

const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric"
});

export async function searchClinicalTrials(query, pageSize = DEFAULT_PAGE_SIZE) {
  const params = new URLSearchParams({
    format: "json",
    "query.term": query,
    pageSize: String(pageSize),
    countTotal: "true",
    sort: "@relevance"
  });

  const response = await fetch(`${API_BASE}/studies?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`ClinicalTrials.gov request failed (${response.status})`);
  }

  const data = await response.json();
  const studies = Array.isArray(data.studies) ? data.studies : [];

  return {
    totalCount: data.totalCount ?? studies.length,
    trials: studies.map(normalizeTrial)
  };
}

export function normalizeTrial(study) {
  const protocol = study.protocolSection ?? {};
  const derived = study.derivedSection ?? {};
  const identification = protocol.identificationModule ?? {};
  const status = protocol.statusModule ?? {};
  const design = protocol.designModule ?? {};
  const conditions = protocol.conditionsModule ?? {};
  const arms = protocol.armsInterventionsModule ?? {};
  const sponsors = protocol.sponsorCollaboratorsModule ?? {};
  const outcomes = protocol.outcomesModule ?? {};
  const eligibility = protocol.eligibilityModule ?? {};
  const contacts = protocol.contactsLocationsModule ?? {};
  const results = study.resultsSection;

  const nctId = identification.nctId ?? "Unknown NCT";
  const interventions = ensureArray(arms.interventions).map((item) => ({
    type: cleanEnum(item.type),
    name: item.name
  }));
  const locations = ensureArray(contacts.locations);
  const collaborators = ensureArray(sponsors.collaborators).map((item) => ({
    name: item.name,
    class: cleanEnum(item.class)
  }));

  return {
    id: nctId,
    nctId,
    briefTitle: identification.briefTitle ?? "Untitled study",
    officialTitle: identification.officialTitle ?? identification.briefTitle ?? "Untitled study",
    status: cleanEnum(status.overallStatus),
    phase: cleanEnumList(design.phases).join(", ") || "Not applicable",
    phases: cleanEnumList(design.phases),
    studyType: cleanEnum(design.studyType),
    sponsor: sponsors.leadSponsor?.name ?? "Unknown sponsor",
    sponsorType: cleanEnum(sponsors.leadSponsor?.class),
    collaborators,
    conditions: ensureArray(conditions.conditions),
    interventions,
    interventionNames: interventions.map((item) => item.name).filter(Boolean),
    briefSummary: protocol.descriptionModule?.briefSummary ?? "No brief summary available.",
    eligibilityCriteria: eligibility.eligibilityCriteria ?? "Eligibility criteria not available.",
    enrollment: design.enrollmentInfo?.count ?? null,
    allocation: cleanEnum(design.designInfo?.allocation),
    interventionModel: cleanEnum(design.designInfo?.interventionModel),
    masking: cleanEnum(design.designInfo?.maskingInfo?.masking),
    primaryPurpose: cleanEnum(design.designInfo?.primaryPurpose),
    observationalModel: cleanEnum(design.designInfo?.observationalModel),
    timePerspective: cleanEnum(design.designInfo?.timePerspective),
    primaryOutcomes: ensureArray(outcomes.primaryOutcomes).map((item) => ({
      measure: item.measure,
      description: item.description,
      timeFrame: item.timeFrame
    })),
    startDate: formatPartialDate(status.startDateStruct),
    completionDate: formatPartialDate(status.completionDateStruct),
    primaryCompletionDate: formatPartialDate(status.primaryCompletionDateStruct),
    lastUpdatedDate: formatPartialDate(status.lastUpdatePostDateStruct),
    lastUpdatedRaw: getDateValue(status.lastUpdatePostDateStruct),
    hasResults: Boolean(study.hasResults || protocol.hasResults || results || derived.miscInfoModule?.hasResults),
    locationCount: locations.length,
    locations: locations.map((location) => ({
      facility: location.facility,
      city: location.city,
      state: location.state,
      country: location.country,
      status: cleanEnum(location.status)
    })),
    url: `https://clinicaltrials.gov/study/${nctId}`
  };
}

export function isRecentlyUpdated(trial, days = 180) {
  if (!trial.lastUpdatedRaw) return false;
  const updated = new Date(trial.lastUpdatedRaw);
  if (Number.isNaN(updated.getTime())) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return updated >= cutoff;
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function cleanEnum(value) {
  if (!value) return "";
  if (value === "NA" || value === "PHASE_NA") return "Not applicable";
  return String(value)
    .replace(/^PHASE([1-4])$/, "Phase $1")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function cleanEnumList(values) {
  return ensureArray(values).map(cleanEnum).filter(Boolean);
}

function formatPartialDate(dateStruct) {
  const rawDate = getDateValue(dateStruct);
  if (!rawDate) return "Not available";

  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate;
  }

  return dateFormatter.format(parsed);
}

function getDateValue(dateStruct) {
  return dateStruct?.date ?? dateStruct?.startDate ?? "";
}
