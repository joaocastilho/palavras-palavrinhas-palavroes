// Computed from all 2234 tagged word submissions in Google Chat (2017-2026)

export interface RepeatedWordStat {
  word: string;
  count: number;
  repeats: number;
  firstAuthor: string;
  firstDate: string;
  lastDate: string;
}

export interface RepeatAuthorStat {
  author: string;
  repeats: number;
  selfRepeats: number;
}

export const REPEAT_STATS = {
  totalSubmissions: 2234,
  totalRepeats: 609,
  distinctRepeatedWords: 366,
  repeatRatePct: 27.3,
  topRepeatedWords: [
  {
    "word": "genica",
    "count": 8,
    "repeats": 7,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2017-11-23",
    "lastDate": "2023-09-04"
  },
  {
    "word": "panhonhas",
    "count": 7,
    "repeats": 6,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2018-02-13",
    "lastDate": "2024-05-14"
  },
  {
    "word": "asdrúbal",
    "count": 7,
    "repeats": 6,
    "firstAuthor": "João Castilho",
    "firstDate": "2020-02-10",
    "lastDate": "2023-11-03"
  },
  {
    "word": "piléria",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2017-08-23",
    "lastDate": "2023-04-12"
  },
  {
    "word": "estaminé",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "João Castilho",
    "firstDate": "2018-09-21",
    "lastDate": "2026-06-28"
  },
  {
    "word": "badagaio",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Sérgio Martins",
    "firstDate": "2018-11-23",
    "lastDate": "2025-11-21"
  },
  {
    "word": "abécula",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Sérgio Martins",
    "firstDate": "2018-12-07",
    "lastDate": "2025-11-08"
  },
  {
    "word": "cachimónia",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2019-08-06",
    "lastDate": "2023-10-19"
  },
  {
    "word": "punhada",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2019-11-25",
    "lastDate": "2022-01-27"
  },
  {
    "word": "léu",
    "count": 6,
    "repeats": 5,
    "firstAuthor": "Sérgio Martins",
    "firstDate": "2020-07-02",
    "lastDate": "2026-05-09"
  },
  {
    "word": "chibo",
    "count": 5,
    "repeats": 4,
    "firstAuthor": "Laura Ferreira",
    "firstDate": "2017-09-15",
    "lastDate": "2020-08-29"
  },
  {
    "word": "ultraje",
    "count": 5,
    "repeats": 4,
    "firstAuthor": "Sérgio Martins",
    "firstDate": "2018-08-24",
    "lastDate": "2021-12-12"
  }
] as readonly RepeatedWordStat[],
  byAuthor: [
  {
    "author": "João Castilho",
    "repeats": 283,
    "selfRepeats": 179
  },
  {
    "author": "Laura Ferreira",
    "repeats": 179,
    "selfRepeats": 84
  },
  {
    "author": "Sérgio Martins",
    "repeats": 122,
    "selfRepeats": 56
  },
  {
    "author": "Marisa Fernandes",
    "repeats": 21,
    "selfRepeats": 3
  },
  {
    "author": "Debora Abranches",
    "repeats": 4,
    "selfRepeats": 0
  }
] as readonly RepeatAuthorStat[],
} as const;
