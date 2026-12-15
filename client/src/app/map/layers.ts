import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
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
    minScale: 2_500_000,
    legendEnabled: false,
    renderer: new SimpleRenderer({
      symbol: new SimpleMarkerSymbol({
        size: 6,
        color: '#ffffff',
        outline: { color: '#1d3557', width: 1.2 },
      }),
    }),
    popupTemplate: new PopupTemplate({
      title: '{stop_name}',
      outFields: ['stop_id', 'stop_name'],
      content: (e: { graphic: { attributes: { stop_id: number } } }) => departuresContent(e.graphic.attributes.stop_id),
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
