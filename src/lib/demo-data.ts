import type { GrievanceRecord } from '@/types/grievance';

/**
 * Sample reports shown ONLY when the live ledger is empty or the database is not configured,
 * always under a visible "sample data" banner. They let a first-time visitor see every state of
 * the product. They are invented and never written to the database.
 */
const H = 3600 * 1000;

function sample(
  n: number,
  hoursAgo: number,
  o: Partial<GrievanceRecord> & Pick<GrievanceRecord, 'title' | 'category' | 'responsible_department' | 'latitude' | 'longitude' | 'address_display'>
): GrievanceRecord {
  return {
    id: `demo-${n}`,
    created_at: new Date(Date.now() - hoursAgo * H).toISOString(),
    priority_level: 'MEDIUM',
    urgency_score: 50,
    statutory_sla_hours: 48,
    ai_summary: '',
    citizen_language: 'English',
    regional_citizen_explainer: '',
    formal_legal_notice: 'DRAFT CITIZEN COMPLAINT (sample)\n\nThis is a sample report. Submit a real report to generate a complaint draft.',
    image_url: '',
    upvotes: 1,
    status: 'OPEN',
    live_weather_context: {
      nearby_critical_infrastructure: [],
      weather: { temperature_c: 31, precipitation_mm: 0, weather_condition: 'Partly cloudy', wind_speed_kmh: 9 },
      air_quality: { pm25: 'N/A', aqi_status: 'Monitored' },
    },
    agent_execution_trace: [],
    ...o,
  };
}

export function buildDemoReports(): GrievanceRecord[] {
  return [
    sample(1, 20, {
      title: 'Open manhole beside school gate',
      category: 'Public safety hazard',
      responsible_department: 'Emergency Municipal Engineering & Electrical Cell',
      priority_level: 'CRITICAL',
      urgency_score: 91,
      statutory_sla_hours: 12,
      upvotes: 37,
      latitude: 23.0301,
      longitude: 72.58,
      address_display: 'Ashram Road, Ahmedabad (sample)',
      ai_summary: 'An uncovered manhole sits at the edge of the footpath next to a school entrance. Children and pedestrians are at risk of falling in.',
      regional_citizen_explainer: 'फोटो में स्कूल के गेट के पास खुला मैनहोल दिखता है। यह आपातकालीन इंजीनियरिंग विभाग का काम है। समय-सीमा रिपोर्ट पेज पर दिखाई गई है।',
      citizen_language: 'Hindi',
      live_weather_context: {
        nearby_critical_infrastructure: ['Sample Primary School (school, 40 m)', 'Sample Clinic (clinic, 210 m)'],
        weather: { temperature_c: 29, precipitation_mm: 1.2, weather_condition: 'Rain', wind_speed_kmh: 14 },
        air_quality: { pm25: 'N/A', aqi_status: 'Monitored' },
        score_breakdown: { severity_points: 63, proximity_points: 12, weather_points: 10, total: 85 },
        severity_reasoning: 'The open shaft is unguarded and sits where children walk.',
      },
    }),
    sample(2, 70, {
      title: 'Deep pothole on main carriageway',
      category: 'Road damage',
      responsible_department: 'Public Works Department & Water Supply Board',
      priority_level: 'HIGH',
      urgency_score: 68,
      statutory_sla_hours: 36,
      upvotes: 18,
      status: 'IN_PROGRESS',
      latitude: 23.0395,
      longitude: 72.566,
      address_display: 'CG Road, Ahmedabad (sample)',
      ai_summary: 'A pothole roughly a foot deep covers part of the left lane and forces two-wheelers to swerve into traffic.',
      regional_citizen_explainer: 'ફોટોમાં રસ્તા પર ઊંડો ખાડો દેખાય છે. આ કામ જાહેર બાંધકામ વિભાગનું છે. સમયમર્યાદા રિપોર્ટ પેજ પર બતાવેલી છે.',
      citizen_language: 'Gujarati',
    }),
    sample(3, 8, {
      title: 'Overflowing garbage collection point',
      category: 'Garbage & sanitation',
      responsible_department: 'Solid Waste Management & Sanitation',
      priority_level: 'MEDIUM',
      urgency_score: 47,
      statutory_sla_hours: 36,
      upvotes: 9,
      latitude: 23.012,
      longitude: 72.553,
      address_display: 'Paldi, Ahmedabad (sample)',
      ai_summary: 'Garbage has spilled well beyond the bin onto the road and is attracting stray animals.',
    }),
    sample(4, 30, {
      title: 'Streetlight out along footpath',
      category: 'Streetlight & electrical',
      responsible_department: 'Ward Maintenance & Roads Division',
      priority_level: 'LOW',
      urgency_score: 28,
      statutory_sla_hours: 72,
      upvotes: 4,
      latitude: 23.056,
      longitude: 72.599,
      address_display: 'Chandkheda, Ahmedabad (sample)',
      ai_summary: 'Two consecutive streetlights are dark, leaving a pedestrian stretch unlit after sunset.',
    }),
    sample(5, 150, {
      title: 'Burst water main flooding the lane',
      category: 'Water & sewage',
      responsible_department: 'Public Works Department & Water Supply Board',
      priority_level: 'HIGH',
      urgency_score: 74,
      statutory_sla_hours: 24,
      upvotes: 26,
      latitude: 22.999,
      longitude: 72.601,
      address_display: 'Maninagar, Ahmedabad (sample)',
      ai_summary: 'Water is flowing continuously from a broken pipe joint and has covered the lane in several centimetres of water.',
      regional_citizen_explainer: 'ఫోటోలో పగిలిన నీటి పైపు నుండి నీరు వీధిలోకి ప్రవహిస్తోంది. ఇది నీటి సరఫరా విభాగం పరిధిలోకి వస్తుంది. గడువు నివేదిక పేజీలో చూపబడింది.',
      citizen_language: 'Telugu',
    }),
    sample(6, 100, {
      title: 'Open waste burning near housing',
      category: 'Pollution',
      responsible_department: 'State Pollution Control Board & Environment Cell',
      priority_level: 'HIGH',
      urgency_score: 64,
      statutory_sla_hours: 24,
      upvotes: 12,
      status: 'RESOLVED',
      resolved_at: new Date(Date.now() - 80 * H).toISOString(),
      resolution_note: 'Fire extinguished and the site cleared. Dumping notice issued to the contractor.',
      latitude: 23.045,
      longitude: 72.542,
      address_display: 'Sabarmati, Ahmedabad (sample)',
      ai_summary: 'Mixed waste is being burned in an open plot, sending smoke across a residential street.',
      live_weather_context: {
        nearby_critical_infrastructure: [],
        weather: { temperature_c: 27, precipitation_mm: 0, weather_condition: 'Clear sky', wind_speed_kmh: 6 },
        air_quality: { pm25: 118, aqi_status: 'Poor', station_name: 'Sample monitoring station' },
      },
    }),
    sample(7, 60, {
      title: 'Fallen branch blocking the service road',
      category: 'Public safety hazard',
      responsible_department: 'Emergency Municipal Engineering & Electrical Cell',
      priority_level: 'MEDIUM',
      urgency_score: 52,
      statutory_sla_hours: 24,
      upvotes: 6,
      status: 'RESOLVED',
      resolved_at: new Date(Date.now() - 45 * H).toISOString(),
      latitude: 23.0225,
      longitude: 72.5714,
      address_display: 'Law Garden, Ahmedabad (sample)',
      ai_summary: 'A large branch has fallen across the service road and is partly blocking traffic.',
    }),
  ];
}

export const isDemoId = (id: string) => id.startsWith('demo-');
