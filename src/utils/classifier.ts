import { Department, PriorityLevel } from '../types/grievance';

export interface OfflineClassificationResult {
  department: Department;
  subCategory: string;
  priority: PriorityLevel;
  slaHours: number;
  confidence: 'High' | 'Medium' | 'Low';
  matchedSignals: string[];
}

interface DepartmentRule {
  department: Department;
  defaultSubCategory: string;
  keywords: Array<{ term: string; weight: number; subCategory?: string }>;
}

const DEPARTMENT_RULES: DepartmentRule[] = [
  {
    department: 'Water & Sanitation',
    defaultSubCategory: 'Water Supply & Drainage',
    keywords: [
      { term: 'water', weight: 3, subCategory: 'Water Quality & Supply' },
      { term: 'tap', weight: 3, subCategory: 'Water Quality & Supply' },
      { term: 'pipe', weight: 3, subCategory: 'Pipeline Leakage' },
      { term: 'pipeline', weight: 3, subCategory: 'Pipeline Leakage' },
      { term: 'leak', weight: 2, subCategory: 'Pipeline Leakage' },
      { term: 'sewage', weight: 4, subCategory: 'Sewage & Drainage' },
      { term: 'sewer', weight: 4, subCategory: 'Sewage & Drainage' },
      { term: 'drain', weight: 3, subCategory: 'Sewage & Drainage' },
      { term: 'drainage', weight: 3, subCategory: 'Sewage & Drainage' },
      { term: 'garbage', weight: 4, subCategory: 'Solid Waste Collection' },
      { term: 'waste', weight: 3, subCategory: 'Solid Waste Collection' },
      { term: 'trash', weight: 3, subCategory: 'Solid Waste Collection' },
      { term: 'sanitation', weight: 4, subCategory: 'Sanitation' },
      { term: 'discolored', weight: 3, subCategory: 'Water Quality & Supply' },
      { term: 'brown water', weight: 5, subCategory: 'Water Quality & Supply' },
      { term: 'low pressure', weight: 3, subCategory: 'Water Pressure' },
      { term: 'waterlogging', weight: 4, subCategory: 'Stormwater Drainage' },
      { term: 'overflow', weight: 2, subCategory: 'Sewage & Drainage' },
    ],
  },
  {
    department: 'Power & Streetlights',
    defaultSubCategory: 'Power Distribution & Lighting',
    keywords: [
      { term: 'power', weight: 3, subCategory: 'Power Outage' },
      { term: 'electricity', weight: 4, subCategory: 'Power Outage' },
      { term: 'outage', weight: 4, subCategory: 'Power Outage' },
      { term: 'blackout', weight: 5, subCategory: 'Power Outage' },
      { term: 'voltage', weight: 4, subCategory: 'Voltage Fluctuation' },
      { term: 'transformer', weight: 5, subCategory: 'Transformer Fault' },
      { term: 'streetlight', weight: 5, subCategory: 'Streetlight Maintenance' },
      { term: 'street light', weight: 5, subCategory: 'Streetlight Maintenance' },
      { term: 'lamp', weight: 3, subCategory: 'Streetlight Maintenance' },
      { term: 'dark', weight: 2, subCategory: 'Streetlight Maintenance' },
      { term: 'wire', weight: 3, subCategory: 'Electrical Hazard' },
      { term: 'feeder', weight: 4, subCategory: 'Grid Feeder Fault' },
      { term: 'electric', weight: 3, subCategory: 'Electrical Fault' },
    ],
  },
  {
    department: 'Roads & Infrastructure',
    defaultSubCategory: 'Roadway Maintenance',
    keywords: [
      { term: 'pothole', weight: 5, subCategory: 'Road Surface & Potholes' },
      { term: 'potholes', weight: 5, subCategory: 'Road Surface & Potholes' },
      { term: 'asphalt', weight: 4, subCategory: 'Road Surface & Potholes' },
      { term: 'pavement', weight: 3, subCategory: 'Road Surface & Potholes' },
      { term: 'bridge', weight: 4, subCategory: 'Bridge & Culvert Safety' },
      { term: 'footpath', weight: 4, subCategory: 'Pedestrian Infrastructure' },
      { term: 'sidewalk', weight: 4, subCategory: 'Pedestrian Infrastructure' },
      { term: 'bypass', weight: 3, subCategory: 'Highway & Arterial Roads' },
      { term: 'highway', weight: 3, subCategory: 'Highway & Arterial Roads' },
      { term: 'road', weight: 2, subCategory: 'Roadway Maintenance' },
      { term: 'crater', weight: 4, subCategory: 'Road Surface & Potholes' },
      { term: 'signal', weight: 3, subCategory: 'Traffic Signal Control' },
      { term: 'traffic', weight: 3, subCategory: 'Traffic Infrastructure' },
      { term: 'culvert', weight: 4, subCategory: 'Stormwater Culvert' },
      { term: 'manhole', weight: 4, subCategory: 'Open Manhole Hazard' },
    ],
  },
  {
    department: 'Public Transit & Mobility',
    defaultSubCategory: 'Bus & Transit Operations',
    keywords: [
      { term: 'bus', weight: 5, subCategory: 'Bus Schedule & Reliability' },
      { term: 'buses', weight: 5, subCategory: 'Bus Schedule & Reliability' },
      { term: 'metro', weight: 5, subCategory: 'Rail & Metro Service' },
      { term: 'transit', weight: 5, subCategory: 'Transit Operations' },
      { term: 'commuter', weight: 4, subCategory: 'Commuter Service' },
      { term: 'route', weight: 3, subCategory: 'Bus Schedule & Reliability' },
      { term: 'shuttle', weight: 4, subCategory: 'Shuttle Operations' },
      { term: 'train', weight: 4, subCategory: 'Rail & Metro Service' },
      { term: 'station', weight: 3, subCategory: 'Station Facilities' },
      { term: 'stop', weight: 2, subCategory: 'Bus Stop Infrastructure' },
      { term: 'delay', weight: 2, subCategory: 'Schedule Reliability' },
      { term: 'overcrowded', weight: 3, subCategory: 'Fleet Capacity' },
    ],
  },
  {
    department: 'Healthcare & Clinics',
    defaultSubCategory: 'Clinic Operations',
    keywords: [
      { term: 'clinic', weight: 5, subCategory: 'Primary Clinic Access' },
      { term: 'hospital', weight: 5, subCategory: 'Hospital Services' },
      { term: 'doctor', weight: 4, subCategory: 'Clinical Staffing' },
      { term: 'medicine', weight: 5, subCategory: 'Pharmacy & Medicine Stock' },
      { term: 'medication', weight: 5, subCategory: 'Pharmacy & Medicine Stock' },
      { term: 'insulin', weight: 5, subCategory: 'Essential Medicine Shortage' },
      { term: 'pharmacy', weight: 5, subCategory: 'Pharmacy & Medicine Stock' },
      { term: 'ambulance', weight: 5, subCategory: 'Emergency Response' },
      { term: 'vaccine', weight: 4, subCategory: 'Immunization Services' },
      { term: 'patient', weight: 4, subCategory: 'Patient Care' },
      { term: 'health', weight: 3, subCategory: 'Public Health' },
    ],
  },
  {
    department: 'Billing & Municipal Tax',
    defaultSubCategory: 'Utility Billing & Tax',
    keywords: [
      { term: 'bill', weight: 4, subCategory: 'Utility Billing Error' },
      { term: 'billing', weight: 5, subCategory: 'Utility Billing Error' },
      { term: 'invoice', weight: 4, subCategory: 'Invoice Dispute' },
      { term: 'overcharge', weight: 5, subCategory: 'Overcharging & Double Billing' },
      { term: 'overcharged', weight: 5, subCategory: 'Overcharging & Double Billing' },
      { term: 'double charged', weight: 5, subCategory: 'Overcharging & Double Billing' },
      { term: 'duplicate charge', weight: 5, subCategory: 'Overcharging & Double Billing' },
      { term: 'autopay', weight: 5, subCategory: 'Autopay & Payment Gateway' },
      { term: 'tax', weight: 4, subCategory: 'Property & Municipal Tax' },
      { term: 'refund', weight: 4, subCategory: 'Refund Processing' },
      { term: 'receipt', weight: 3, subCategory: 'Payment Receipt' },
      { term: 'meter reading', weight: 4, subCategory: 'Meter Billing Discrepancy' },
    ],
  },
];

const CRITICAL_SIGNALS = [
  'contaminated',
  'brown water',
  'live wire',
  'exposed wire',
  'sparking',
  'ambulance',
  'insulin',
  'life-threatening',
  'emergency',
  'accident',
  'injury',
  'injured',
  'collapse',
  'open manhole',
  'flooded',
  'blackout',
  'fire',
  'toxic',
];

const HIGH_SIGNALS = [
  'outage',
  'sewage',
  'overflow',
  'no water',
  'discolored',
  'dangerous',
  'hazard',
  'safety',
  'dark',
  'pothole',
  'waterlogging',
  'shortage',
  'double charged',
  'overcharged',
  'repeated',
  'every week',
  'daily',
  'school',
  'elderly',
];

const LOW_SIGNALS = ['inquiry', 'suggestion', 'cosmetic', 'signage', 'minor', 'faded paint'];

function containsWholeOrPhrase(haystack: string, needle: string): boolean {
  if (needle.includes(' ')) {
    return haystack.includes(needle);
  }
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
}

/**
 * Deterministic keyword-based complaint classifier used as an instant triage hint
 * and an accurate fallback whenever live AI analysis is skipped or unavailable.
 */
export function classifyComplaintOffline(input: {
  title: string;
  description: string;
  location?: string;
  userDepartment?: Department | '';
}): OfflineClassificationResult {
  const combined = `${input.title} ${input.title} ${input.description} ${input.location ?? ''}`
    .toLowerCase()
    .trim();

  let bestDept: Department = input.userDepartment || 'Roads & Infrastructure';
  let bestScore = 0;
  let bestSubCategory = 'General Service Issue';
  let bestMatches: string[] = [];

  for (const rule of DEPARTMENT_RULES) {
    let score = 0;
    let topSubCatWeight = 0;
    let chosenSubCat = rule.defaultSubCategory;
    const matches: string[] = [];

    for (const kw of rule.keywords) {
      if (containsWholeOrPhrase(combined, kw.term)) {
        score += kw.weight;
        matches.push(kw.term);
        if (kw.subCategory && kw.weight > topSubCatWeight) {
          topSubCatWeight = kw.weight;
          chosenSubCat = kw.subCategory;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestDept = rule.department;
      bestSubCategory = chosenSubCat;
      bestMatches = matches;
    }
  }

  // Always respect an explicitly selected user department
  const finalDepartment: Department = input.userDepartment || bestDept;
  if (input.userDepartment && input.userDepartment !== bestDept) {
    const userRule = DEPARTMENT_RULES.find((r) => r.department === input.userDepartment);
    bestSubCategory = userRule?.defaultSubCategory ?? 'General Service Issue';
  }

  let priority: PriorityLevel = 'Medium';
  let slaHours = 48;

  if (CRITICAL_SIGNALS.some((sig) => containsWholeOrPhrase(combined, sig))) {
    priority = 'Critical';
    slaHours = 12;
  } else if (HIGH_SIGNALS.some((sig) => containsWholeOrPhrase(combined, sig))) {
    priority = 'High';
    slaHours = 24;
  } else if (LOW_SIGNALS.some((sig) => containsWholeOrPhrase(combined, sig))) {
    priority = 'Low';
    slaHours = 96;
  }

  const confidence: 'High' | 'Medium' | 'Low' =
    bestScore >= 8 ? 'High' : bestScore >= 4 ? 'Medium' : 'Low';

  return {
    department: finalDepartment,
    subCategory: bestSubCategory,
    priority,
    slaHours,
    confidence,
    matchedSignals: bestMatches.slice(0, 5),
  };
}
