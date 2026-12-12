/**
 * Reference service-level charter.
 *
 * These are demonstration targets, not statutory deadlines. Real municipal charters differ by city,
 * so every number here is meant to be edited. The triage agent only chooses WHICH entry applies;
 * the department and deadline are then resolved from this table in code, never written by the model.
 */
export interface CharterEntry {
  id: string;
  label: string;
  examples: string;
  department: string;
  slaMinHours: number;
  slaMaxHours: number;
}

export const SLA_CHARTER: CharterEntry[] = [
  {
    id: 'emergency_hazard',
    label: 'Immediate public-safety hazard',
    examples: 'Open manhole, exposed live wire, fallen tree blocking a road',
    department: 'Emergency Municipal Engineering & Electrical Cell',
    slaMinHours: 12,
    slaMaxHours: 24,
  },
  {
    id: 'roads_water',
    label: 'Major road or water-supply failure',
    examples: 'Deep pothole, burst pipeline, sewage overflow',
    department: 'Public Works Department & Water Supply Board',
    slaMinHours: 24,
    slaMaxHours: 48,
  },
  {
    id: 'sanitation',
    label: 'Waste and sanitation',
    examples: 'Uncollected garbage, illegal dumping, construction debris',
    department: 'Solid Waste Management & Sanitation',
    slaMinHours: 24,
    slaMaxHours: 48,
  },
  {
    id: 'ward_maintenance',
    label: 'Ward-level maintenance',
    examples: 'Broken streetlight, damaged footpath, encroachment',
    department: 'Ward Maintenance & Roads Division',
    slaMinHours: 48,
    slaMaxHours: 72,
  },
  {
    id: 'pollution',
    label: 'Pollution and environment',
    examples: 'Industrial smoke, open waste burning, severe air or water pollution',
    department: 'State Pollution Control Board & Environment Cell',
    slaMinHours: 24,
    slaMaxHours: 24,
  },
];

export const CHARTER_IDS = SLA_CHARTER.map((c) => c.id);

export const CATEGORIES = [
  'Road damage',
  'Water & sewage',
  'Garbage & sanitation',
  'Streetlight & electrical',
  'Pollution',
  'Public safety hazard',
  'Other',
] as const;

export function resolveCharter(id: string | undefined): CharterEntry {
  return SLA_CHARTER.find((c) => c.id === id) ?? SLA_CHARTER[3];
}

/** Higher severity gets the tighter end of the range. */
export function slaHoursFor(entry: CharterEntry, severity: number): number {
  if (severity >= 8) return entry.slaMinHours;
  if (severity >= 5) return Math.round((entry.slaMinHours + entry.slaMaxHours) / 2);
  return entry.slaMaxHours;
}

export function charterPromptTable(): string {
  return SLA_CHARTER.map((c) => `- ${c.id}: ${c.label} (${c.examples})`).join('\n');
}
