# Clinical Trial Tracker

A simple healthtech-style dashboard for exploring public clinical trial records from the [ClinicalTrials.gov API v2](https://clinicaltrials.gov/data-api/about-api).

## Features

- Search by condition, intervention, sponsor, NCT ID, or free text.
- Client-side filters for recruitment status, phase, study type, sponsor type, posted results, and recently updated trials.
- Compact trial cards with key dates, sponsor, status, phase, conditions, locations, and external ClinicalTrials.gov links.
- Detail panel with summary, eligibility, design, outcomes, sponsors/collaborators, locations, and important dates.
- Local watchlist stored in `localStorage`.
- Side-by-side comparison for up to three selected trials.

## Run locally

```bash
npm install
npm run dev
```

Then open the local Vite URL shown in the terminal, usually `http://127.0.0.1:5173`.

## Public API

This app calls the ClinicalTrials.gov v2 studies endpoint directly from the browser:

```text
https://clinicaltrials.gov/api/v2/studies
```

The API helper is in `src/api/clinicalTrials.js`. It keeps request construction and response normalization separate from the React components.

## Disclaimer

Clinical Trial Tracker is for research and navigation only. It does not provide medical advice, diagnosis, treatment recommendations, or claims about safety or efficacy.
