// geoBoundaries county name -> code, Romanian name, county seat.
// station: the seat's main station, when its name differs from the seat name.
export const COUNTIES: Record<string, { code: string; name: string; seat: string; station?: string }> = {
  Alba: { code: 'AB', name: 'Alba', seat: 'Alba Iulia' },
  Arad: { code: 'AR', name: 'Arad', seat: 'Arad' },
  Arges: { code: 'AG', name: 'Argeș', seat: 'Pitești' },
  Bacau: { code: 'BC', name: 'Bacău', seat: 'Bacău' },
  Bihor: { code: 'BH', name: 'Bihor', seat: 'Oradea' },
  'Bistrita-Nasaud': { code: 'BN', name: 'Bistrița-Năsăud', seat: 'Bistrița' },
  Botosani: { code: 'BT', name: 'Botoșani', seat: 'Botoșani' },
  Braila: { code: 'BR', name: 'Brăila', seat: 'Brăila' },
  Brasov: { code: 'BV', name: 'Brașov', seat: 'Brașov' },
  Bucuresti: { code: 'B', name: 'București', seat: 'București' },
  Buzau: { code: 'BZ', name: 'Buzău', seat: 'Buzău' },
  Calarasi: { code: 'CL', name: 'Călărași', seat: 'Călărași' },
  'Caras-Severin': { code: 'CS', name: 'Caraș-Severin', seat: 'Reșița' },
  Cluj: { code: 'CJ', name: 'Cluj', seat: 'Cluj-Napoca' },
  Constanta: { code: 'CT', name: 'Constanța', seat: 'Constanța' },
  Covasna: { code: 'CV', name: 'Covasna', seat: 'Sfântu Gheorghe' },
  Dambovita: { code: 'DB', name: 'Dâmbovița', seat: 'Târgoviște' },
  Dolj: { code: 'DJ', name: 'Dolj', seat: 'Craiova' },
  Galati: { code: 'GL', name: 'Galați', seat: 'Galați' },
  Giurgiu: { code: 'GR', name: 'Giurgiu', seat: 'Giurgiu' },
  Gorj: { code: 'GJ', name: 'Gorj', seat: 'Târgu Jiu' },
  Harghita: { code: 'HR', name: 'Harghita', seat: 'Miercurea Ciuc' },
  Hunedoara: { code: 'HD', name: 'Hunedoara', seat: 'Deva' },
  Ialomita: { code: 'IL', name: 'Ialomița', seat: 'Slobozia' },
  Iasi: { code: 'IS', name: 'Iași', seat: 'Iași' },
  Ilfov: { code: 'IF', name: 'Ilfov', seat: 'Buftea' },
  Maramures: { code: 'MM', name: 'Maramureș', seat: 'Baia Mare' },
  Mehedinti: { code: 'MH', name: 'Mehedinți', seat: 'Drobeta-Turnu Severin', station: 'Drobeta Tr. Severin' },
  Mures: { code: 'MS', name: 'Mureș', seat: 'Târgu Mureș' },
  Neamt: { code: 'NT', name: 'Neamț', seat: 'Piatra Neamț' },
  Olt: { code: 'OT', name: 'Olt', seat: 'Slatina' },
  Prahova: { code: 'PH', name: 'Prahova', seat: 'Ploiești' },
  Salaj: { code: 'SJ', name: 'Sălaj', seat: 'Zalău' },
  'Satu Mare': { code: 'SM', name: 'Satu Mare', seat: 'Satu Mare' },
  Sibiu: { code: 'SB', name: 'Sibiu', seat: 'Sibiu' },
  Suceava: { code: 'SV', name: 'Suceava', seat: 'Suceava' },
  Teleorman: { code: 'TR', name: 'Teleorman', seat: 'Alexandria' },
  Timis: { code: 'TM', name: 'Timiș', seat: 'Timișoara' },
  Tulcea: { code: 'TL', name: 'Tulcea', seat: 'Tulcea' },
  Valcea: { code: 'VL', name: 'Vâlcea', seat: 'Râmnicu Vâlcea' },
  Vaslui: { code: 'VS', name: 'Vaslui', seat: 'Vaslui' },
  Vrancea: { code: 'VN', name: 'Vrancea', seat: 'Focșani' },
};

// Lowercase, no diacritics, punctuation as spaces: "Cluj-Napoca" -> "cluj napoca".
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
