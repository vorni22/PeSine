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
      gari: 'c0544ad7931a4dde8237453b4420c5d7',
      linii: 'eaf5411038b74ac394ac9d87463cbb01',
      judete: '71fedb99676f4e718fa3cb4f4e853421',
    },
  },
};
