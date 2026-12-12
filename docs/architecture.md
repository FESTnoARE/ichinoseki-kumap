# Architecture

## Goals
- Deliver a responsive installable PWA for Ichinoseki City.
- Ingest only data that is publicly accessible or explicitly authorized.
- Preserve provenance, observation time, retrieval time, and geolocation confidence.
- Never imply that missing or stale data means there are no bears.

## Components
1. Source adapters normalize each permitted source into a sighting candidate.
2. Ingestion job validates, deduplicates, geocodes only when confidence is adequate, and stores source snapshots.
3. PostgreSQL/PostGIS stores sightings, source records, and ingestion health.
4. Next.js API exposes filtered sightings and source freshness.
5. PWA UI renders map/list, regional filters, detail panels, and freshness warnings.

## Domain model
- source: official publisher/system identifier and canonical URL.
- external_id: source-side stable identifier when available.
- observed_at: time the sighting occurred (nullable).
- published_at: publisher announcement time (nullable).
- fetched_at: time our system retrieved the record.
- region: one of Ichinoseki, Hanaizumi, Daito, Senmaya, Higashiyama, Murone, Kawasaki, Fujisawa.
- location_precision: exact, block, area, region, unknown.
- latitude/longitude: nullable; only set when supported by source data or approved geocoding.
- verification: official, unverified, corrected, withdrawn.
- raw_text: original public notice for audit and parser improvement.

## Safety and correctness
- No fabricated sightings or inferred exact coordinates.
- If a notice says only a broad locality, display an area/region marker, not a street-level pin.
- Every record links to its source and shows when it was published and fetched.
- Source failures are visible as stale/unavailable status; never translate failures into zero sightings.
- Duplicate detection uses source ID first, then normalized text + event date + locality.
- Corrections and withdrawals are retained in the audit trail.

## Regional filtering
The eight former municipalities/regions are first-class filters. More granular neighborhood filtering is enabled only when the source provides enough locality detail. A future boundary layer may use official administrative GeoJSON.

## Initial stack
- Next.js App Router + TypeScript
- Leaflet / React Leaflet
- PostgreSQL + PostGIS (Supabase-compatible)
- Scheduled GitHub Actions ingestion
- PWA manifest and service worker

## Delivery stages
1. PWA shell and map/filter UI.
2. Database schema and read API.
3. First authorized source adapter (prefer municipal email feed after subscription/forwarding method is agreed).
4. e-Map data adapter after terms and export/API availability are confirmed.
5. Prefecture Bears adapter only if an official API/export or written permission exists.
6. Monitoring, notification opt-in, accessibility, and production deployment.
