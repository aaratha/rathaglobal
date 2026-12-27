// Countries and territories for the country fields (components/
// country-input.vue): ISO 3166-1 alpha-2 code and the plain common name
// the site saves and shows. Other names people type are kept as search
// aliases, among them the World Bank names the report uses ("Korea,
// Rep.", "Egypt, Arab Rep.", "Hong Kong SAR, China"), so typing either
// finds the country; "USA", "UK", "Vietnam" or "Ivory Coast" work too.
// Kosovo (XK) is included as the report covers it; the World Bank's
// "Channel Islands" finds Jersey and Guernsey. Local data: no outside
// service.

export interface Country {
  code: string
  name: string
  aliases?: string[]
}

export const COUNTRIES: Country[] = [
  { code: 'AF', name: 'Afghanistan' },
  { code: 'AX', name: 'Åland Islands', aliases: ['Aland Islands'] },
  { code: 'AL', name: 'Albania' },
  { code: 'DZ', name: 'Algeria' },
  { code: 'AS', name: 'American Samoa' },
  { code: 'AD', name: 'Andorra' },
  { code: 'AO', name: 'Angola' },
  { code: 'AI', name: 'Anguilla' },
  { code: 'AQ', name: 'Antarctica' },
  { code: 'AG', name: 'Antigua and Barbuda' },
  { code: 'AR', name: 'Argentina' },
  { code: 'AM', name: 'Armenia' },
  { code: 'AW', name: 'Aruba' },
  { code: 'AU', name: 'Australia' },
  { code: 'AT', name: 'Austria' },
  { code: 'AZ', name: 'Azerbaijan' },
  { code: 'BS', name: 'Bahamas', aliases: ['The Bahamas', 'Bahamas, The'] },
  { code: 'BH', name: 'Bahrain' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'BB', name: 'Barbados' },
  { code: 'BY', name: 'Belarus' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BZ', name: 'Belize' },
  { code: 'BJ', name: 'Benin' },
  { code: 'BM', name: 'Bermuda' },
  { code: 'BT', name: 'Bhutan' },
  { code: 'BO', name: 'Bolivia' },
  { code: 'BQ', name: 'Bonaire, Sint Eustatius and Saba', aliases: ['Caribbean Netherlands'] },
  { code: 'BA', name: 'Bosnia and Herzegovina', aliases: ['Bosnia'] },
  { code: 'BW', name: 'Botswana' },
  { code: 'BV', name: 'Bouvet Island' },
  { code: 'BR', name: 'Brazil', aliases: ['Brasil'] },
  { code: 'IO', name: 'British Indian Ocean Territory' },
  { code: 'VG', name: 'British Virgin Islands' },
  { code: 'BN', name: 'Brunei', aliases: ['Brunei Darussalam'] },
  { code: 'BG', name: 'Bulgaria' },
  { code: 'BF', name: 'Burkina Faso' },
  { code: 'BI', name: 'Burundi' },
  { code: 'CV', name: 'Cabo Verde', aliases: ['Cape Verde'] },
  { code: 'KH', name: 'Cambodia' },
  { code: 'CM', name: 'Cameroon' },
  { code: 'CA', name: 'Canada' },
  { code: 'KY', name: 'Cayman Islands' },
  { code: 'CF', name: 'Central African Republic' },
  { code: 'TD', name: 'Chad' },
  { code: 'CL', name: 'Chile' },
  { code: 'CN', name: 'China', aliases: ["People's Republic of China", 'PRC'] },
  { code: 'CX', name: 'Christmas Island' },
  { code: 'CC', name: 'Cocos (Keeling) Islands' },
  { code: 'CO', name: 'Colombia' },
  { code: 'KM', name: 'Comoros' },
  {
    code: 'CG',
    name: 'Congo',
    aliases: ['Republic of the Congo', 'Congo-Brazzaville', 'Congo, Rep.'],
  },
  {
    code: 'CD',
    name: 'Democratic Republic of the Congo',
    aliases: ['DR Congo', 'DRC', 'Congo-Kinshasa', 'Zaire', 'Congo, Dem. Rep.'],
  },
  { code: 'CK', name: 'Cook Islands' },
  { code: 'CR', name: 'Costa Rica' },
  { code: 'CI', name: "Côte d'Ivoire", aliases: ["Cote d'Ivoire", 'Ivory Coast'] },
  { code: 'HR', name: 'Croatia' },
  { code: 'CU', name: 'Cuba' },
  { code: 'CW', name: 'Curaçao', aliases: ['Curacao'] },
  { code: 'CY', name: 'Cyprus' },
  { code: 'CZ', name: 'Czechia', aliases: ['Czech Republic'] },
  { code: 'DK', name: 'Denmark' },
  { code: 'DJ', name: 'Djibouti' },
  { code: 'DM', name: 'Dominica' },
  { code: 'DO', name: 'Dominican Republic' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'EG', name: 'Egypt', aliases: ['Egypt, Arab Rep.'] },
  { code: 'SV', name: 'El Salvador' },
  { code: 'GQ', name: 'Equatorial Guinea' },
  { code: 'ER', name: 'Eritrea' },
  { code: 'EE', name: 'Estonia' },
  { code: 'SZ', name: 'Eswatini', aliases: ['Swaziland'] },
  { code: 'ET', name: 'Ethiopia' },
  { code: 'FK', name: 'Falkland Islands' },
  { code: 'FO', name: 'Faroe Islands' },
  { code: 'FJ', name: 'Fiji' },
  { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' },
  { code: 'GF', name: 'French Guiana' },
  { code: 'PF', name: 'French Polynesia' },
  { code: 'TF', name: 'French Southern Territories' },
  { code: 'GA', name: 'Gabon' },
  { code: 'GM', name: 'Gambia', aliases: ['The Gambia', 'Gambia, The'] },
  { code: 'GE', name: 'Georgia' },
  { code: 'DE', name: 'Germany', aliases: ['Deutschland'] },
  { code: 'GH', name: 'Ghana' },
  { code: 'GI', name: 'Gibraltar' },
  { code: 'GR', name: 'Greece' },
  { code: 'GL', name: 'Greenland' },
  { code: 'GD', name: 'Grenada' },
  { code: 'GP', name: 'Guadeloupe' },
  { code: 'GU', name: 'Guam' },
  { code: 'GT', name: 'Guatemala' },
  { code: 'GG', name: 'Guernsey', aliases: ['Channel Islands'] },
  { code: 'GN', name: 'Guinea' },
  { code: 'GW', name: 'Guinea-Bissau' },
  { code: 'GY', name: 'Guyana' },
  { code: 'HT', name: 'Haiti' },
  { code: 'HM', name: 'Heard Island and McDonald Islands' },
  { code: 'VA', name: 'Holy See', aliases: ['Vatican City', 'Vatican'] },
  { code: 'HN', name: 'Honduras' },
  { code: 'HK', name: 'Hong Kong', aliases: ['Hong Kong SAR, China'] },
  { code: 'HU', name: 'Hungary' },
  { code: 'IS', name: 'Iceland' },
  { code: 'IN', name: 'India' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'IR', name: 'Iran', aliases: ['Iran, Islamic Rep.'] },
  { code: 'IQ', name: 'Iraq' },
  { code: 'IE', name: 'Ireland' },
  { code: 'IM', name: 'Isle of Man' },
  { code: 'IL', name: 'Israel' },
  { code: 'IT', name: 'Italy', aliases: ['Italia'] },
  { code: 'JM', name: 'Jamaica' },
  { code: 'JP', name: 'Japan' },
  { code: 'JE', name: 'Jersey', aliases: ['Channel Islands'] },
  { code: 'JO', name: 'Jordan' },
  { code: 'KZ', name: 'Kazakhstan' },
  { code: 'KE', name: 'Kenya' },
  { code: 'KI', name: 'Kiribati' },
  { code: 'XK', name: 'Kosovo' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'KG', name: 'Kyrgyzstan', aliases: ['Kyrgyz Republic'] },
  { code: 'LA', name: 'Laos', aliases: ['Lao PDR'] },
  { code: 'LV', name: 'Latvia' },
  { code: 'LB', name: 'Lebanon' },
  { code: 'LS', name: 'Lesotho' },
  { code: 'LR', name: 'Liberia' },
  { code: 'LY', name: 'Libya' },
  { code: 'LI', name: 'Liechtenstein' },
  { code: 'LT', name: 'Lithuania' },
  { code: 'LU', name: 'Luxembourg' },
  { code: 'MO', name: 'Macao', aliases: ['Macau', 'Macao SAR, China'] },
  { code: 'MG', name: 'Madagascar' },
  { code: 'MW', name: 'Malawi' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'MV', name: 'Maldives' },
  { code: 'ML', name: 'Mali' },
  { code: 'MT', name: 'Malta' },
  { code: 'MH', name: 'Marshall Islands' },
  { code: 'MQ', name: 'Martinique' },
  { code: 'MR', name: 'Mauritania' },
  { code: 'MU', name: 'Mauritius' },
  { code: 'YT', name: 'Mayotte' },
  { code: 'MX', name: 'Mexico', aliases: ['México'] },
  { code: 'FM', name: 'Micronesia', aliases: ['Micronesia, Fed. Sts.'] },
  { code: 'MD', name: 'Moldova' },
  { code: 'MC', name: 'Monaco' },
  { code: 'MN', name: 'Mongolia' },
  { code: 'ME', name: 'Montenegro' },
  { code: 'MS', name: 'Montserrat' },
  { code: 'MA', name: 'Morocco' },
  { code: 'MZ', name: 'Mozambique' },
  { code: 'MM', name: 'Myanmar', aliases: ['Burma'] },
  { code: 'NA', name: 'Namibia' },
  { code: 'NR', name: 'Nauru' },
  { code: 'NP', name: 'Nepal' },
  { code: 'NL', name: 'Netherlands', aliases: ['Holland', 'The Netherlands'] },
  { code: 'NC', name: 'New Caledonia' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'NI', name: 'Nicaragua' },
  { code: 'NE', name: 'Niger' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'NU', name: 'Niue' },
  { code: 'NF', name: 'Norfolk Island' },
  { code: 'KP', name: 'North Korea', aliases: ['DPRK', "Korea, Dem. People's Rep."] },
  { code: 'MK', name: 'North Macedonia', aliases: ['Macedonia'] },
  { code: 'MP', name: 'Northern Mariana Islands' },
  { code: 'NO', name: 'Norway' },
  { code: 'OM', name: 'Oman' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'PW', name: 'Palau' },
  { code: 'PS', name: 'Palestine', aliases: ['West Bank and Gaza'] },
  { code: 'PA', name: 'Panama' },
  { code: 'PG', name: 'Papua New Guinea' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'PE', name: 'Peru' },
  { code: 'PH', name: 'Philippines' },
  { code: 'PN', name: 'Pitcairn Islands' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'PR', name: 'Puerto Rico' },
  { code: 'QA', name: 'Qatar' },
  { code: 'RE', name: 'Réunion', aliases: ['Reunion'] },
  { code: 'RO', name: 'Romania' },
  { code: 'RU', name: 'Russia', aliases: ['Russian Federation'] },
  { code: 'RW', name: 'Rwanda' },
  { code: 'BL', name: 'Saint Barthélemy', aliases: ['Saint Barthelemy', 'St Barts'] },
  { code: 'SH', name: 'Saint Helena, Ascension and Tristan da Cunha', aliases: ['Saint Helena'] },
  { code: 'KN', name: 'Saint Kitts and Nevis', aliases: ['St Kitts and Nevis'] },
  { code: 'LC', name: 'Saint Lucia', aliases: ['St Lucia'] },
  {
    code: 'MF',
    name: 'Saint Martin (French part)',
    aliases: ['Saint Martin', 'St. Martin (French part)'],
  },
  { code: 'PM', name: 'Saint Pierre and Miquelon' },
  {
    code: 'VC',
    name: 'Saint Vincent and the Grenadines',
    aliases: ['St Vincent and the Grenadines'],
  },
  { code: 'WS', name: 'Samoa' },
  { code: 'SM', name: 'San Marino' },
  { code: 'ST', name: 'São Tomé and Príncipe', aliases: ['Sao Tome and Principe'] },
  { code: 'SA', name: 'Saudi Arabia', aliases: ['KSA'] },
  { code: 'SN', name: 'Senegal' },
  { code: 'RS', name: 'Serbia' },
  { code: 'SC', name: 'Seychelles' },
  { code: 'SL', name: 'Sierra Leone' },
  { code: 'SG', name: 'Singapore' },
  { code: 'SX', name: 'Sint Maarten (Dutch part)', aliases: ['Sint Maarten'] },
  { code: 'SK', name: 'Slovakia', aliases: ['Slovak Republic'] },
  { code: 'SI', name: 'Slovenia' },
  { code: 'SB', name: 'Solomon Islands' },
  { code: 'SO', name: 'Somalia' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'GS', name: 'South Georgia and the South Sandwich Islands' },
  { code: 'KR', name: 'South Korea', aliases: ['Korea', 'Republic of Korea', 'Korea, Rep.'] },
  { code: 'SS', name: 'South Sudan' },
  { code: 'ES', name: 'Spain', aliases: ['España'] },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'SD', name: 'Sudan' },
  { code: 'SR', name: 'Suriname' },
  { code: 'SJ', name: 'Svalbard and Jan Mayen' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'SY', name: 'Syria', aliases: ['Syrian Arab Republic'] },
  { code: 'TW', name: 'Taiwan', aliases: ['Taiwan, China'] },
  { code: 'TJ', name: 'Tajikistan' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'TH', name: 'Thailand' },
  { code: 'TL', name: 'Timor-Leste', aliases: ['East Timor'] },
  { code: 'TG', name: 'Togo' },
  { code: 'TK', name: 'Tokelau' },
  { code: 'TO', name: 'Tonga' },
  { code: 'TT', name: 'Trinidad and Tobago' },
  { code: 'TN', name: 'Tunisia' },
  { code: 'TR', name: 'Türkiye', aliases: ['Turkey', 'Turkiye'] },
  { code: 'TM', name: 'Turkmenistan' },
  { code: 'TC', name: 'Turks and Caicos Islands' },
  { code: 'TV', name: 'Tuvalu' },
  { code: 'UG', name: 'Uganda' },
  { code: 'UA', name: 'Ukraine' },
  { code: 'AE', name: 'United Arab Emirates', aliases: ['UAE', 'Emirates'] },
  {
    code: 'GB',
    name: 'United Kingdom',
    aliases: ['UK', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland'],
  },
  {
    code: 'US',
    name: 'United States',
    aliases: ['USA', 'US', 'United States of America', 'America'],
  },
  { code: 'UM', name: 'United States Minor Outlying Islands' },
  {
    code: 'VI',
    name: 'United States Virgin Islands',
    aliases: ['US Virgin Islands', 'Virgin Islands (U.S.)'],
  },
  { code: 'UY', name: 'Uruguay' },
  { code: 'UZ', name: 'Uzbekistan' },
  { code: 'VU', name: 'Vanuatu' },
  { code: 'VE', name: 'Venezuela', aliases: ['Venezuela, RB'] },
  { code: 'VN', name: 'Viet Nam', aliases: ['Vietnam'] },
  { code: 'WF', name: 'Wallis and Futuna' },
  { code: 'EH', name: 'Western Sahara' },
  { code: 'YE', name: 'Yemen', aliases: ['Yemen, Rep.'] },
  { code: 'ZM', name: 'Zambia' },
  { code: 'ZW', name: 'Zimbabwe' },
]

/** Lower-cased, accents and punctuation dropped: what typing is matched on. */
export function foldCountryText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// A name shared by two places ("Channel Islands": Jersey and Guernsey)
// fills in neither; the list offers both.
const BY_FOLDED = new Map<string, Country | null>()
for (const country of COUNTRIES) {
  for (const label of [country.name, country.code, ...(country.aliases ?? [])]) {
    const key = foldCountryText(label)
    const seen = BY_FOLDED.get(key)
    BY_FOLDED.set(key, seen === undefined || seen === country ? country : null)
  }
}

/** The country a typed or stored value names exactly (by name, code or
 *  other name), or null. "usa", "Vietnam" and "VN" all find Viet Nam. */
export function findCountry(text: string): Country | null {
  return BY_FOLDED.get(foldCountryText(text)) ?? null
}

/** Countries matching what's typed: an exact match first, then names
 *  starting with it, then names or other names containing it. */
export function searchCountries(text: string, limit = 8): Country[] {
  const query = foldCountryText(text)
  if (!query) return COUNTRIES.slice(0, limit)
  const starts: Country[] = []
  const contains: Country[] = []
  for (const country of COUNTRIES) {
    const labels = [country.name, ...(country.aliases ?? [])].map(foldCountryText)
    if (labels.some((label) => label.startsWith(query))) starts.push(country)
    else if (labels.some((label) => label.includes(` ${query}`) || label.includes(query)))
      contains.push(country)
    else if (foldCountryText(country.code) === query) starts.unshift(country)
  }
  // An exact name or other name comes first ("korea" puts South Korea,
  // whose other name it is, above North Korea).
  const exact = findCountry(text)
  const ordered = [...starts, ...contains]
  if (exact && ordered.includes(exact)) ordered.splice(ordered.indexOf(exact), 1)
  return (exact ? [exact, ...ordered] : ordered).slice(0, limit)
}

/** When a country was found by one of its other names, that name (so
 *  the list can show "Korea, Rep." with "South Korea" beside it). */
export function matchedAlias(country: Country, text: string): string | null {
  const query = foldCountryText(text)
  if (!query || foldCountryText(country.name).includes(query)) return null
  return country.aliases?.find((alias) => foldCountryText(alias).includes(query)) ?? null
}
