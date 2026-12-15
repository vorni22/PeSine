import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
import HeatmapRenderer from '@arcgis/core/renderers/HeatmapRenderer.js';
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer.js';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer.js';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol.js';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js';
import { environment } from '../../environments/environment';

// Line colors per operator (agency_name in the GTFS feed).
export const OPERATOR_COLORS: Record<string, string> = {
  'CFR Călători': '#1f4e9c',
  'Regio Călători': '#e07b00',
  'Transferoviar Calatori': '#2a9d8f',
  'InterRegional Călători': '#9b2226',
  'Astra Trans Carpatic': '#6a4c93',
  Softrans: '#d62828',
  'Ferotrafic-TFI': '#588157',
};

export function createLiniiLayer(): FeatureLayer {
  return new FeatureLayer({
    portalItem: { id: environment.arcgis.layers.linii },
    title: 'Linii',
    outFields: ['operator', 'category', 'trains'],
    renderer: new UniqueValueRenderer({
      field: 'operator',
      legendOptions: { title: 'Operator' },
      defaultSymbol: new SimpleLineSymbol({ color: '#888', width: 1.5 }),
      defaultLabel: 'Alt operator',
      uniqueValueInfos: Object.entries(OPERATOR_COLORS).map(([value, color]) => ({
        value,
        label: value,
        symbol: new SimpleLineSymbol({ color, width: 1.5 }),
      })),
    }),
    popupTemplate: new PopupTemplate({
      title: '{operator}',
      content: 'Categorie: {category}<br>Trenuri pe acest traseu: {trains}',
    }),
  });
}

export function createGariLayer(): FeatureLayer {
  return new FeatureLayer({
    portalItem: { id: environment.arcgis.layers.gari },
    title: 'Gări',
    outFields: ['stop_id', 'stop_name'],
    minScale: 1_200_000,
    legendEnabled: false,
    renderer: new SimpleRenderer({
      symbol: new SimpleMarkerSymbol({
        size: 5,
        color: '#ffffff',
        outline: { color: '#1d3557', width: 1.2 },
      }),
    }),
    popupTemplate: new PopupTemplate({
      title: '{stop_name}',
      outFields: ['stop_id', 'stop_name'],
      content: (e: { graphic: { attributes: { stop_id: number } } }) => departuresContent(e.graphic.attributes.stop_id),
      actions: [{ id: 'report-station', title: 'Raportează', icon: 'exclamation-mark-triangle', type: 'button' } as never],
    }),
  });
}

interface Departure {
  train: string;
  category: string;
  operator: string;
  departure: string;
  destination: string;
}

// Popup body with the next departures, loaded from the API.
async function departuresContent(stopId: number): Promise<HTMLElement> {
  const el = document.createElement('div');
  try {
    const res = await fetch(`/api/stations/${stopId}/departures?limit=8`);
    if (!res.ok) throw new Error(String(res.status));
    const data: { departures: Departure[] } = await res.json();
    if (!data.departures.length) {
      el.textContent = 'Nicio plecare în următoarele 24 de ore.';
      return el;
    }
    const table = document.createElement('table');
    table.className = 'departures';
    table.innerHTML = '<tr><th>Ora</th><th>Tren</th><th>Spre</th></tr>';
    for (const d of data.departures) {
      const tr = table.insertRow();
      tr.insertCell().textContent = d.departure;
      tr.insertCell().textContent = `${d.category} ${d.train}`;
      tr.insertCell().textContent = d.destination;
      tr.title = d.operator;
    }
    el.append('Următoarele plecări:', table);
  } catch {
    el.textContent = 'Plecările nu au putut fi încărcate.';
  }
  return el;
}

// Approved user reports (delays, crowding, facilities) as a heatmap.
export function createReportsHeatmapLayer(): GeoJSONLayer {
  return new GeoJSONLayer({
    url: `${location.origin}/api/reports/heatmap?days=30`,
    title: 'Raportări (ultimele 30 de zile)',
    outFields: ['*'],
    renderer: new HeatmapRenderer({
      field: 'weight',
      radius: 35,
      maxDensity: 0.006,
      colorStops: [
        { ratio: 0, color: 'rgba(255, 255, 178, 0)' },
        { ratio: 0.2, color: 'rgba(254, 204, 92, 0.6)' },
        { ratio: 0.5, color: 'rgba(253, 141, 60, 0.8)' },
        { ratio: 0.8, color: 'rgba(240, 59, 32, 0.9)' },
        { ratio: 1, color: 'rgba(189, 0, 38, 1)' },
      ],
    } as never),
    popupEnabled: false,
  });
}
