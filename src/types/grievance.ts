export interface WeatherTelemetry {
  temperature_c: number | string;
  precipitation_mm: number | string;
  rain_mm?: number | string;
  wind_speed_kmh?: number | string;
  weather_condition: string;
  is_raining?: boolean;
  weather_code?: number | string;
  fetched_at?: string;
  source?: string;
}


export interface AirQualityTelemetry {
  pm25: number | string;
  pm10?: number | string;
  aqi_status: string;
  station_name?: string;
  total_records_fetched?: number | string;
  records?: unknown[];
  source?: string;
  fetched_at?: string;
}

export interface ScoreBreakdown {
  severity_points: number;
  proximity_points: number;
  weather_points: number;
  total: number;
}

export interface LiveEnrichmentContext {
  address_display?: string;
  nearby_critical_infrastructure: string[];
  weather: WeatherTelemetry;
  air_quality: AirQualityTelemetry;
  /** Added by the triage pipeline; older records may not have these. */
  nearby_places?: NearbyPlace[];
  score_breakdown?: ScoreBreakdown;
  severity_score?: number;
  severity_reasoning?: string;
  charter_id?: string;
}

export interface AgentTraceStep {
  step: number;
  name: string;
  source: string;
  detail: string;
  timestamp: string;
}

export type AgentLogStep = AgentTraceStep;
export type LiveWeatherData = WeatherTelemetry;
export type GovApiData = AirQualityTelemetry;

export interface NearbyPlace {
  id?: number;
  name: string;
  type: string;
  lat: number;
  lon: number;
  distance_meters: number;
}

export interface AIAnalysisResult {
  title: string;
  category: string;
  responsible_department: string;
  department?: string;
  priority_level: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  urgency_score: number | string;
  ai_severity_score?: number | string;
  statutory_sla_hours: number | string;
  sla_hours?: number | string;
  ai_summary: string;
  english_summary?: string;
  regional_summary?: string;
  regional_citizen_explainer: string;
  formal_legal_notice: string;
  legal_notice_draft?: string;
  is_valid_civic_issue?: boolean;
  rejection_reason?: string;
}

export interface GrievanceRecord {
  id: string;
  created_at: string;
  title: string;
  category: string;
  responsible_department: string;
  priority_level: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  urgency_score: number;
  statutory_sla_hours: number;
  ai_summary: string;
  citizen_note?: string;
  citizen_language: string;
  regional_citizen_explainer: string;
  formal_legal_notice: string;
  image_url: string;
  latitude: number;
  longitude: number;
  address_display: string;
  upvotes: number;
  status?: string;
  resolution_note?: string | null;
  resolved_at?: string | null;
  live_weather_context: LiveEnrichmentContext;
  agent_execution_trace: AgentTraceStep[];
}