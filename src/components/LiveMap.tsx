'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GrievanceRecord } from '@/types/grievance';
import { getSla, normalizeStatus, PRIORITY_META, priorityOf } from '@/lib/format';

export interface MapFocus {
  lat: number;
  lon: number;
  zoom?: number;
  nonce: number;
}

interface Props {
  reports: GrievanceRecord[];
  pin: { lat: number; lon: number };
  focus: MapFocus;
  selectedId: string | null;
  dark: boolean;
  now: number;
  onPick: (lat: number, lon: number) => void;
  onSelect: (id: string) => void;
}

const pinIcon = L.divIcon({ className: '', html: '<div class="report-pin"></div>', iconSize: [26, 26], iconAnchor: [13, 13] });

function ClickToPlace({ onPick }: { onPick: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

function FlyTo({ focus }: { focus: MapFocus }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([focus.lat, focus.lon], focus.zoom ?? Math.max(map.getZoom(), 14), { duration: 0.7 });
    // Only a new nonce should move the camera, not every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus.nonce]);
  return null;
}

const RADIUS = { CRITICAL: 11, HIGH: 9, MEDIUM: 8, LOW: 7 } as const;

export default function LiveMap({ reports, pin, focus, selectedId, dark, now, onPick, onSelect }: Props) {
  const tiles = dark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

  return (
    <MapContainer center={[focus.lat, focus.lon]} zoom={13} scrollWheelZoom className="h-full min-h-[420px] w-full">
      <TileLayer
        key={dark ? 'dark' : 'light'}
        url={tiles}
        subdomains="abcd"
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      <ClickToPlace onPick={onPick} />
      <FlyTo focus={focus} />

      {reports.map((g) => {
        const status = normalizeStatus(g.status);
        const p = priorityOf(g);
        const overdue = status !== 'RESOLVED' && getSla(g, now).state === 'overdue';
        const resolved = status === 'RESOLVED';
        const color = resolved ? '#1c7c54' : PRIORITY_META[p].color;
        const selected = g.id === selectedId;
        const center: [number, number] = [g.latitude, g.longitude];
        return (
          <span key={g.id}>
            {overdue && (
              <CircleMarker
                center={center}
                radius={RADIUS[p] + 6}
                interactive={false}
                pathOptions={{ color: '#c62f2f', weight: 2, dashArray: '3 4', fill: false }}
              />
            )}
            <CircleMarker
              center={center}
              radius={(resolved ? 6 : RADIUS[p]) + (selected ? 4 : 0)}
              bubblingMouseEvents={false}
              pathOptions={{
                color: selected ? '#1b222a' : '#ffffff',
                weight: selected ? 3 : 2,
                fillColor: color,
                fillOpacity: resolved ? 0.65 : 0.92,
              }}
              eventHandlers={{ click: () => onSelect(g.id) }}
            >
              <Tooltip direction="top" offset={[0, -6]}>{g.title}</Tooltip>
            </CircleMarker>
          </span>
        );
      })}

      <Marker
        position={[pin.lat, pin.lon]}
        icon={pinIcon}
        draggable
        zIndexOffset={1000}
        eventHandlers={{
          dragend: (e) => {
            const ll = (e.target as L.Marker).getLatLng();
            onPick(ll.lat, ll.lng);
          },
        }}
      >
        <Tooltip direction="top" offset={[0, -14]}>New report location</Tooltip>
      </Marker>
    </MapContainer>
  );
}
