import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import '@arcgis/map-components/components/arcgis-map';
import '@arcgis/map-components/components/arcgis-zoom';
import '@arcgis/map-components/components/arcgis-home';
import '@arcgis/map-components/components/arcgis-expand';
import '@arcgis/map-components/components/arcgis-legend';
import '@arcgis/map-components/components/arcgis-search';
import esriConfig from '@arcgis/core/config.js';
import IdentityManager from '@arcgis/core/identity/IdentityManager.js';
import OAuthInfo from '@arcgis/core/identity/OAuthInfo.js';
import { environment } from '../../environments/environment';
import { MapService } from './map.service';
import { createStationSearchSource } from './station-search-source';

const { apiKey, oauthClientId, portalUrl } = environment.arcgis;
esriConfig.portalUrl = portalUrl;
if (apiKey) {
  esriConfig.apiKey = apiKey;
} else if (oauthClientId) {
  IdentityManager.registerOAuthInfos([new OAuthInfo({ appId: oauthClientId, portalUrl, popup: false })]);
}

@Component({
  selector: 'app-map-view',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <arcgis-map [basemap]="basemap" center="25, 45.9" zoom="7" (arcgisViewReadyChange)="onReady($event)">
      <arcgis-zoom slot="top-left"></arcgis-zoom>
      <arcgis-home slot="top-left"></arcgis-home>
      <arcgis-search
        slot="top-right"
        include-default-sources-disabled
        popup-disabled
        (arcgisSelectResult)="onSearchResult($event)"
      ></arcgis-search>
      <arcgis-expand slot="bottom-right" expand-tooltip="Legendă">
        <arcgis-legend></arcgis-legend>
      </arcgis-expand>
    </arcgis-map>
  `,
  styles: `
    :host { display: block; }
    arcgis-map { height: 100%; }
  `,
})
export class MapViewComponent {
  private readonly mapService = inject(MapService);
  // Basemap styles need a key or a signed-in user; OpenStreetMap works without either.
  protected readonly basemap = apiKey ? 'arcgis/light-gray' : 'osm';

  protected onReady(event: Event): void {
    const el = event.target as HTMLArcgisMapElement;
    if (this.mapService.view()) return;
    this.mapService.init(el.view);
    // Custom SearchSource is supported at runtime but missing from the 5.x typings.
    el.querySelector('arcgis-search')?.sources.add(createStationSearchSource() as never);
  }

  protected onSearchResult(event: Event): void {
    const detail = (event as CustomEvent<{ result?: { feature?: { attributes?: { stop_id?: number } } } }>).detail;
    const stopId = detail.result?.feature?.attributes?.stop_id;
    if (stopId) void this.mapService.openStation(stopId);
  }
}
