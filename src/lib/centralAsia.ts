import type { Lang } from '../i18n/translations';

export type CentralAsiaCountryCode = 'UZ' | 'KZ' | 'KG' | 'TJ' | 'TM' | 'AF';

export interface CentralAsiaCountry {
  code: CentralAsiaCountryCode;
  flag: string;
  names: Record<Lang, string>;
  cities: string[];
}

export const CENTRAL_ASIA_COUNTRIES: CentralAsiaCountry[] = [
  {
    code: 'UZ',
    flag: '🇺🇿',
    names: {
      uz: 'O‘zbekiston',
      ru: 'Узбекистан',
      en: 'Uzbekistan'
    },
    cities: [
      'Toshkent',
      'Samarqand',
      'Buxoro',
      'Andijon',
      'Namangan',
      'Farg‘ona',
      'Qo‘qon',
      'Marg‘ilon',
      'Nukus',
      'Urganch',
      'Xiva',
      'Qarshi',
      'Shahrisabz',
      'Termiz',
      'Jizzax',
      'Navoiy',
      'Zarafshon',
      'Guliston',
      'Chirchiq',
      'Olmaliq',
      'Angren',
      'Bekobod',
      'Denov',
      'Kattaqo‘rg‘on',
      'Asaka'
    ]
  },
  {
    code: 'KZ',
    flag: '🇰🇿',
    names: {
      uz: 'Qozog‘iston',
      ru: 'Казахстан',
      en: 'Kazakhstan'
    },
    cities: [
      'Ostona',
      'Almati',
      'Shimkent',
      'Qarag‘anda',
      'Aqto‘be',
      'Taraz',
      'Pavlodar',
      'O‘skemen',
      'Semey',
      'Atirau',
      'Qostanay',
      'Qizilo‘rda',
      'O‘ral',
      'Petropavlovsk',
      'Aqtau',
      'Temirtau',
      'Turkiston',
      'Kokshetau',
      'Toldiqo‘rg‘on',
      'Ekibastuz',
      'Rudniy',
      'Jezqazg‘an'
    ]
  },
  {
    code: 'KG',
    flag: '🇰🇬',
    names: {
      uz: 'Qirg‘iziston',
      ru: 'Кыргызстан',
      en: 'Kyrgyzstan'
    },
    cities: [
      'Bishkek',
      'O‘sh',
      'Jalolobod',
      'Qorako‘l',
      'To‘qmoq',
      'O‘zgan',
      'Baliqchi',
      'Qora-Bolta',
      'Norin',
      'Talas',
      'Botken',
      'Qizil-Qiya',
      'Isfana',
      'Qorasuv',
      'Tosh-Ko‘mir',
      'Mailuu-Suu',
      'Cholpon-Ota',
      'Qant'
    ]
  },
  {
    code: 'TJ',
    flag: '🇹🇯',
    names: {
      uz: 'Tojikiston',
      ru: 'Таджикистан',
      en: 'Tajikistan'
    },
    cities: [
      'Dushanbe',
      'Xo‘jand',
      'Boxtar',
      'Ko‘lob',
      'Istaravshan',
      'Tursunzoda',
      'Konibodom',
      'Isfara',
      'Panjakent',
      'Vahdat',
      'Hisor',
      'Xo‘rog‘',
      'Dang‘ara',
      'Norak',
      'Qayroqqum',
      'Spitamen',
      'Bo‘ston'
    ]
  },
  {
    code: 'TM',
    flag: '🇹🇲',
    names: {
      uz: 'Turkmaniston',
      ru: 'Туркменистан',
      en: 'Turkmenistan'
    },
    cities: [
      'Ashxobod',
      'Turkmanobod',
      'Doshhovuz',
      'Mari',
      'Bolqonobod',
      'Turkmanboshi',
      'Bayramali',
      'Tejen',
      'Abadan',
      'Yo‘lo‘tan',
      'Atamurat',
      'Serdar',
      'Koneurgench',
      'Magdanli',
      'Buzmeyin'
    ]
  },
  {
    code: 'AF',
    flag: '🇦🇫',
    names: {
      uz: 'Afg‘oniston',
      ru: 'Афганистан',
      en: 'Afghanistan'
    },
    cities: [
      'Kobul',
      'Mozori-Sharif',
      'Hirot',
      'Qandahor',
      'Jalolobod',
      'Qunduz',
      'Puli-Xumri',
      'G‘azni',
      'Shibirg‘on',
      'Maymana',
      'Taloqan',
      'Bomiyon',
      'Fayzobod',
      'Saripul',
      'Bagram'
    ]
  }
];

export function getCountryByCode(code?: string | null): CentralAsiaCountry | undefined {
  if (!code) return undefined;
  const upper = code.trim().toUpperCase();
  return CENTRAL_ASIA_COUNTRIES.find((c) => c.code === upper);
}

export function getCitiesForCountry(code?: string | null): string[] {
  return getCountryByCode(code)?.cities ?? [];
}

export function getCountryDisplayName(code: string | null | undefined, lang: Lang): string {
  const c = getCountryByCode(code);
  if (!c) return code?.trim() || '';
  return c.names[lang] ?? c.names.uz;
}

export function formatPlayerLocation(
  country: string | null | undefined,
  city: string | null | undefined,
  lang: Lang
): string {
  const c = getCountryByCode(country);
  const cleanCity = city?.trim() || '';
  if (!c && !cleanCity) return '';
  if (c && cleanCity) return `${c.flag} ${cleanCity}, ${c.names[lang]}`;
  if (c) return `${c.flag} ${c.names[lang]}`;
  return cleanCity;
}
