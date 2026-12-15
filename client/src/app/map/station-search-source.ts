import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';
import SearchSource from '@arcgis/core/widgets/Search/SearchSource.js';
import { searchStations, type StationRef } from '../core/api';

function toResult(s: StationRef) {
  const feature = new Graphic({
    geometry: new Point({ longitude: s.lon, latitude: s.lat }),
    attributes: { stop_id: s.id, stop_name: s.name },
  });
  return { feature, target: feature, name: s.name, extent: null };
}

// Search source backed by the API, so that "bras" also finds "Brașov".
export function createStationSearchSource(): SearchSource {
  return new SearchSource({
    name: 'Gări',
    placeholder: 'Caută gară',
    minSuggestCharacters: 2,
    zoomScale: 50000,
    popupEnabled: false,
    getSuggestions: async (params: { suggestTerm: string; sourceIndex: number }) =>
      (await searchStations(params.suggestTerm)).map((s) => ({
        key: String(s.id),
        text: s.name,
        sourceIndex: params.sourceIndex,
      })),
    getResults: async (params: { suggestResult: { key?: string | number | null; text?: string | null } }) => {
      const { key, text } = params.suggestResult;
      const list = await searchStations(text ?? '');
      const match = key ? list.filter((s) => String(s.id) === String(key)) : list.slice(0, 1);
      return match.map(toResult);
    },
  } as never);
}
