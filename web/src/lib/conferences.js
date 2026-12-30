// Other names people search conferences by: "B1G" finds the Big Ten, "AAC" the American Athletic.
// Keys are the conference names used in the data (from CollegeFootballData).
export const CONFERENCE_ALIASES = {
  'Big Ten': ['B1G', 'B10', 'Big 10', 'Big10'],
  SEC: ['Southeastern', 'Southeastern Conference'],
  'Big 12': ['B12', 'Big XII', 'Big12'],
  ACC: ['Atlantic Coast', 'Atlantic Coast Conference'],
  'Pac-12': ['Pac 12', 'Pac12', 'P12', 'Pacific 12', 'Pac-10', 'Pac 10'],
  'American Athletic': ['AAC', 'The American'],
  'Mountain West': ['MWC', 'MW'],
  'Sun Belt': ['SBC'],
  'Conference USA': ['CUSA', 'C-USA'],
  'Mid-American': ['MAC'],
  'FBS Independents': ['Independent', 'Independents', 'FBS Ind'],
  'Coastal Athletic': ['CAA', 'Colonial'],
  MVFC: ['Missouri Valley', 'Missouri Valley Football'],
  OVC: ['Ohio Valley'],
  MEAC: ['Mid-Eastern Athletic'],
  SWAC: ['Southwestern Athletic'],
  Southern: ['SoCon', 'Southern Conference'],
  Ivy: ['Ivy League'],
  NEC: ['Northeast Conference'],
  'FCS Independents': ['FCS Ind'],
};
export const conferenceTerms = (name) => CONFERENCE_ALIASES[name] ?? [];
