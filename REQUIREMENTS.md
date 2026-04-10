# GreenCanvasTools Requirements

## Product goals

- Provide tools to help local Green Party teams manage canvassing and leafletting.
- Work well on both mobile and desktop browsers.
- Support adding additional tools over time without redesigning the whole UI.
- Protect admin/sensitive tools behind a fixed password.

## Core platform requirements

### 1. Cross-platform UX

- Fully functional on mobile and desktop browsers.
- Responsive layout for forms, maps, lists, and action buttons.
- Touch-friendly controls for field users.

### 2. Extensible UI architecture

- Main UI should support adding new tools/modules in future.
- Navigation should allow switching between tools cleanly.
- Shared patterns/components should be reused across tools where possible.

### 3. Access control

- Some tools must require password access.
- Admin interface must require an admin password.
- Session behavior should keep users logged in for a practical period and allow explicit sign-out.

## Tool requirements

## 1. Zone planner (Admin)

### Purpose

Manage ward zones and all data required for canvassing and leaflet planning.

### Data model

- There are currently 2 wards.
- Wards are split into zones.
- Each zone has:
  - Zone name
  - List of postcodes

### Admin functionality

- Upload and manage zones in an admin interface (admin password required).
- Upload GeoJSON records per postcode.
- Union postcode geometries per selected zone.
- Display resulting zone boundary on an OpenStreetMap map.
- Upload address list containing:
  - Address
  - Postcode
  - Number of eligible voters at that address

## 2. Canvassing

### User workflow

- User selects a zone from a dropdown.
- User sees the selected zone map.
- User current GPS location is shown on the map.
- User sees local address list for the zone.
- User can add canvassing records per address with:
  - Green interest
  - Follow-up
  - Notes
- User can export canvassing data to CSV (matching current export behavior).

## 3. Leaflet planner

- Keep current leaflet planner functionality.
- Add zone picker to leaflet workflow.

## Non-functional considerations

- Keep the app lightweight and suitable for GitHub-hosted static deployment.
- Design data structures so future tools can reuse zone/address/postcode datasets.

