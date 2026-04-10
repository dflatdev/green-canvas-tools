# Zone Planner (Browser-Optimized)

## Layout

- Mobile-first responsive layout.
- On large screens, map is pinned on the right side and remains visible while editing data.
- Map panel is collapsible (default open).
- On smaller screens, map stacks below forms/lists.

## Ward name / selector

- User can select an existing ward or create a new ward.
- All register, zone, address, and map context is scoped to the selected ward.
- If draft edits exist, ward switching requires explicit Apply or Discard first.

## Upload Register

Upload CSV with headings:

- `Elector Number Prefix`
- `Elector Number`
- `Elector Number Suffix`
- `Elector Markers`
- `Elector DOB`
- `Elector Surname`
- `Elector Forename`
- `PostCode`
- `Address1`
- `Address2`
- `Address3`
- `Address4`
- `Address5`
- `Address6`

### Register processing

- Parse and normalize to a usable household model.
- Derive house/address records and occupant counts per address.
- Default mode is count-only (no occupant names).
- Deduplicate electors by `Elector Number Prefix + Elector Number + Elector Number Suffix`.
- Non-essential source fields (DOB/markers/elector ids) are discarded from working dataset.
- Normalize postcodes (uppercase, spacing normalized).
- Upload behavior replaces existing register-derived households for selected ward.

## Zones

Zone editor fields and actions:

- `Zone name`
- `Postcodes` (manual entry: one per line or comma separated)
- Optional zone `geometry` GeoJSON field for map boundary rendering
- `Select from register` tool:
  - Lists uploaded postcodes alphabetically.
  - Multi-select enabled and preselects currently assigned postcodes.
  - Actions: **Cancel**, **Replace**, **Append** (applies selection to postcode box).
- `Save Zone`
- If postcode overlaps another zone in same ward, save is blocked.
- If postcode is not present in ward register, save warns but is allowed.

## Addresses

- Show list of uploaded addresses filtered to selected zone.
- Display occupant count per address.
- Addresses are derived from ward register + zone postcode assignment.

## Map

- Zone map displayed for selected ward/zone.
- On large screens, map remains visible on right side while forms/lists are used.
- Map updates as zone postcodes change.
- If geometry is unavailable, show warning but keep editing enabled.
- If geometry exists, boundary is rendered on Leaflet/OSM map.
- Optional "Locate me" shows current GPS marker without blocking editing.

## Draft workflow

- All admin edits are made in draft.
- `Apply` publishes draft into active app dataset.
- `Discard` resets draft to last applied dataset.
