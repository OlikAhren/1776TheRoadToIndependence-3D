export interface ColonyShape {
  points: [number, number][]
  group: 'newEngland' | 'middle' | 'southern'
  capital: [number, number]
}

export interface GroupInfo {
  name: string
  color: string
  labelColor: string
}

export const GROUPS: Record<'newEngland' | 'middle' | 'southern', GroupInfo> = {
  "newEngland": {
    "name": "New England",
    "color": "#8f7bb5",
    "labelColor": "#e8e0f2"
  },
  "middle": {
    "name": "Middle Colonies",
    "color": "#6f9a63",
    "labelColor": "#e6f0e0"
  },
  "southern": {
    "name": "Southern Colonies",
    "color": "#c98548",
    "labelColor": "#f7e6d4"
  }
}

export const COLONIES: Record<string, ColonyShape> = {
  "New Hampshire": {
    "points": [
      [
        0.56,
        0.075
      ],
      [
        0.6,
        0.05
      ],
      [
        0.635,
        0.055
      ],
      [
        0.65,
        0.09
      ],
      [
        0.645,
        0.13
      ],
      [
        0.628,
        0.15
      ],
      [
        0.612,
        0.175
      ],
      [
        0.588,
        0.18
      ],
      [
        0.566,
        0.16
      ],
      [
        0.56,
        0.125
      ],
      [
        0.548,
        0.1
      ]
    ],
    "group": "newEngland",
    "capital": [
      0.6,
      0.12
    ]
  },
  "Massachusetts": {
    "points": [
      [
        0.6,
        0.055
      ],
      [
        0.648,
        0.052
      ],
      [
        0.688,
        0.06
      ],
      [
        0.712,
        0.078
      ],
      [
        0.706,
        0.1
      ],
      [
        0.672,
        0.108
      ],
      [
        0.648,
        0.1
      ],
      [
        0.628,
        0.105
      ],
      [
        0.61,
        0.088
      ],
      [
        0.6,
        0.075
      ]
    ],
    "group": "newEngland",
    "capital": [
      0.682,
      0.08
    ]
  },
  "Rhode Island": {
    "points": [
      [
        0.69,
        0.112
      ],
      [
        0.706,
        0.118
      ],
      [
        0.708,
        0.14
      ],
      [
        0.696,
        0.148
      ],
      [
        0.688,
        0.134
      ]
    ],
    "group": "newEngland",
    "capital": [
      0.698,
      0.13
    ]
  },
  "Connecticut": {
    "points": [
      [
        0.612,
        0.15
      ],
      [
        0.66,
        0.145
      ],
      [
        0.694,
        0.14
      ],
      [
        0.692,
        0.176
      ],
      [
        0.65,
        0.192
      ],
      [
        0.618,
        0.182
      ]
    ],
    "group": "newEngland",
    "capital": [
      0.652,
      0.168
    ]
  },
  "New York": {
    "points": [
      [
        0.548,
        0.1
      ],
      [
        0.612,
        0.172
      ],
      [
        0.618,
        0.182
      ],
      [
        0.65,
        0.192
      ],
      [
        0.66,
        0.215
      ],
      [
        0.64,
        0.24
      ],
      [
        0.596,
        0.252
      ],
      [
        0.56,
        0.24
      ],
      [
        0.535,
        0.205
      ],
      [
        0.528,
        0.155
      ]
    ],
    "group": "middle",
    "capital": [
      0.572,
      0.212
    ]
  },
  "Pennsylvania": {
    "points": [
      [
        0.53,
        0.252
      ],
      [
        0.596,
        0.252
      ],
      [
        0.64,
        0.242
      ],
      [
        0.664,
        0.272
      ],
      [
        0.66,
        0.31
      ],
      [
        0.61,
        0.32
      ],
      [
        0.545,
        0.318
      ],
      [
        0.508,
        0.296
      ]
    ],
    "group": "middle",
    "capital": [
      0.572,
      0.286
    ]
  },
  "New Jersey": {
    "points": [
      [
        0.664,
        0.272
      ],
      [
        0.7,
        0.268
      ],
      [
        0.706,
        0.31
      ],
      [
        0.688,
        0.352
      ],
      [
        0.668,
        0.336
      ],
      [
        0.66,
        0.31
      ]
    ],
    "group": "middle",
    "capital": [
      0.684,
      0.302
    ]
  },
  "Delaware": {
    "points": [
      [
        0.686,
        0.352
      ],
      [
        0.708,
        0.352
      ],
      [
        0.706,
        0.392
      ],
      [
        0.688,
        0.388
      ]
    ],
    "group": "middle",
    "capital": [
      0.696,
      0.372
    ]
  },
  "Maryland": {
    "points": [
      [
        0.56,
        0.318
      ],
      [
        0.61,
        0.32
      ],
      [
        0.66,
        0.312
      ],
      [
        0.686,
        0.354
      ],
      [
        0.682,
        0.4
      ],
      [
        0.64,
        0.412
      ],
      [
        0.58,
        0.408
      ],
      [
        0.548,
        0.372
      ]
    ],
    "group": "middle",
    "capital": [
      0.614,
      0.386
    ]
  },
  "Virginia": {
    "points": [
      [
        0.54,
        0.372
      ],
      [
        0.548,
        0.41
      ],
      [
        0.582,
        0.442
      ],
      [
        0.626,
        0.47
      ],
      [
        0.664,
        0.512
      ],
      [
        0.672,
        0.56
      ],
      [
        0.648,
        0.586
      ],
      [
        0.596,
        0.566
      ],
      [
        0.556,
        0.512
      ],
      [
        0.532,
        0.438
      ]
    ],
    "group": "southern",
    "capital": [
      0.596,
      0.5
    ]
  },
  "North Carolina": {
    "points": [
      [
        0.66,
        0.556
      ],
      [
        0.672,
        0.6
      ],
      [
        0.66,
        0.64
      ],
      [
        0.612,
        0.652
      ],
      [
        0.566,
        0.636
      ],
      [
        0.586,
        0.592
      ],
      [
        0.624,
        0.584
      ],
      [
        0.65,
        0.566
      ]
    ],
    "group": "southern",
    "capital": [
      0.622,
      0.618
    ]
  },
  "South Carolina": {
    "points": [
      [
        0.586,
        0.648
      ],
      [
        0.646,
        0.652
      ],
      [
        0.64,
        0.7
      ],
      [
        0.596,
        0.716
      ],
      [
        0.56,
        0.694
      ],
      [
        0.566,
        0.656
      ]
    ],
    "group": "southern",
    "capital": [
      0.606,
      0.686
    ]
  },
  "Georgia": {
    "points": [
      [
        0.56,
        0.706
      ],
      [
        0.596,
        0.72
      ],
      [
        0.586,
        0.768
      ],
      [
        0.56,
        0.8
      ],
      [
        0.528,
        0.782
      ],
      [
        0.52,
        0.736
      ]
    ],
    "group": "southern",
    "capital": [
      0.552,
      0.76
    ]
  }
}
