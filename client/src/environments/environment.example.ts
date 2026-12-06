// Copy to environment.ts (gitignored) and fill in the values.
export const environment = {
  arcgis: {
    portalUrl: 'https://www.arcgis.com',
    // API key credentials (read access: basemaps + the 3 layers). Visible in the browser.
    apiKey: '',
    // OAuth credentials Client ID, for signing in with an ArcGIS Online account.
    oauthClientId: '',
    // Item ids of the hosted feature layers.
    layers: {
      gari: '',
      linii: '',
      judete: '',
    },
  },
};
