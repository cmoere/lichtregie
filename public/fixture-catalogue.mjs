/* Fixture definitions from Open Fixture Library
https://github.com/OpenLightingProject/open-fixture-library

MIT License

Copyright (c) 2017 Florian & Felix Edelmann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import {importProfiles} from "./profile-model.mjs";

const fixtures = [
  {
    "$schema": "https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/schemas/fixture.json",
    "name": "Intimidator Spot 260",
    "categories": [
      "Moving Head",
      "Color Changer"
    ],
    "meta": {
      "authors": [
        "Peter Chave",
        "Felix Edelmann"
      ],
      "createDate": "2019-08-22",
      "lastModifyDate": "2019-08-22",
      "importPlugin": {
        "plugin": "qlcplus_4.12.1",
        "date": "2019-08-22",
        "comment": "created by Q Light Controller Plus (version 4.12.2 GIT)"
      }
    },
    "links": {
      "manual": [
        "https://www.chauvetdj.com/wp-content/uploads/2018/08/Intimidator_Spot_260_UM_Rev3.pdf"
      ],
      "productPage": [
        "https://www.chauvetdj.com/products/intimidator-spot-260/"
      ],
      "video": [
        "https://www.youtube.com/watch?v=PW1Yz53xUyk"
      ]
    },
    "physical": {
      "dimensions": [
        232,
        351,
        163
      ],
      "weight": 5.6,
      "power": 107,
      "powerConnectors": {
        "powerCON": "input and output"
      },
      "DMXconnector": "3-pin",
      "bulb": {
        "type": "White 75W LED"
      },
      "lens": {
        "degreesMinMax": [
          12,
          17
        ]
      }
    },
    "wheels": {
      "Color Wheel": {
        "slots": [
          {
            "type": "Open"
          },
          {
            "type": "Color",
            "name": "Orange",
            "colors": [
              "#fd8008"
            ]
          },
          {
            "type": "Color",
            "name": "Lime Green",
            "colors": [
              "#ccff66"
            ]
          },
          {
            "type": "Color",
            "name": "Cyan",
            "colors": [
              "#20ffff"
            ]
          },
          {
            "type": "Color",
            "name": "Red",
            "colors": [
              "#ff0000"
            ]
          },
          {
            "type": "Color",
            "name": "Green",
            "colors": [
              "#21ff06"
            ]
          },
          {
            "type": "Color",
            "name": "Magenta",
            "colors": [
              "#fc02ff"
            ]
          },
          {
            "type": "Color",
            "name": "Yellow",
            "colors": [
              "#ffff0a"
            ]
          },
          {
            "type": "Color",
            "name": "Dark Blue",
            "colors": [
              "#0000ff"
            ]
          }
        ]
      },
      "Gobo Wheel": {
        "slots": [
          {
            "type": "Open"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          },
          {
            "type": "Gobo"
          }
        ]
      }
    },
    "availableChannels": {
      "Pan": {
        "fineChannelAliases": [
          "Pan fine"
        ],
        "capability": {
          "type": "Pan",
          "angleStart": "0deg",
          "angleEnd": "540deg"
        }
      },
      "Tilt": {
        "fineChannelAliases": [
          "Tilt fine"
        ],
        "capability": {
          "type": "Tilt",
          "angleStart": "0deg",
          "angleEnd": "270deg"
        }
      },
      "Pan/Tilt Speed": {
        "defaultValue": 0,
        "capability": {
          "type": "PanTiltSpeed",
          "speedStart": "fast",
          "speedEnd": "slow"
        }
      },
      "Color Wheel": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              6
            ],
            "type": "WheelSlot",
            "slotNumber": 1
          },
          {
            "dmxRange": [
              7,
              13
            ],
            "type": "WheelSlot",
            "slotNumber": 2
          },
          {
            "dmxRange": [
              14,
              20
            ],
            "type": "WheelSlot",
            "slotNumber": 3
          },
          {
            "dmxRange": [
              21,
              27
            ],
            "type": "WheelSlot",
            "slotNumber": 4
          },
          {
            "dmxRange": [
              28,
              34
            ],
            "type": "WheelSlot",
            "slotNumber": 5
          },
          {
            "dmxRange": [
              35,
              41
            ],
            "type": "WheelSlot",
            "slotNumber": 6
          },
          {
            "dmxRange": [
              42,
              48
            ],
            "type": "WheelSlot",
            "slotNumber": 7
          },
          {
            "dmxRange": [
              49,
              55
            ],
            "type": "WheelSlot",
            "slotNumber": 8
          },
          {
            "dmxRange": [
              56,
              62
            ],
            "type": "WheelSlot",
            "slotNumber": 9
          },
          {
            "dmxRange": [
              63,
              64
            ],
            "type": "WheelSlot",
            "slotNumber": 1
          },
          {
            "dmxRange": [
              65,
              189
            ],
            "type": "WheelRotation",
            "angleStart": "0deg",
            "angleEnd": "360deg",
            "helpWanted": "Are these the correct angles?"
          },
          {
            "dmxRange": [
              190,
              221
            ],
            "type": "WheelRotation",
            "speedStart": "fast CW",
            "speedEnd": "slow CW"
          },
          {
            "dmxRange": [
              222,
              223
            ],
            "type": "WheelRotation",
            "speed": "stop"
          },
          {
            "dmxRange": [
              224,
              255
            ],
            "type": "WheelRotation",
            "speedStart": "slow CCW",
            "speedEnd": "fast CCW"
          }
        ]
      },
      "Gobo Wheel": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              7
            ],
            "type": "WheelSlot",
            "slotNumber": 1
          },
          {
            "dmxRange": [
              8,
              15
            ],
            "type": "WheelSlot",
            "slotNumber": 2
          },
          {
            "dmxRange": [
              16,
              23
            ],
            "type": "WheelSlot",
            "slotNumber": 3
          },
          {
            "dmxRange": [
              24,
              31
            ],
            "type": "WheelSlot",
            "slotNumber": 4
          },
          {
            "dmxRange": [
              32,
              39
            ],
            "type": "WheelSlot",
            "slotNumber": 5
          },
          {
            "dmxRange": [
              40,
              47
            ],
            "type": "WheelSlot",
            "slotNumber": 6
          },
          {
            "dmxRange": [
              48,
              55
            ],
            "type": "WheelSlot",
            "slotNumber": 7
          },
          {
            "dmxRange": [
              56,
              63
            ],
            "type": "WheelSlot",
            "slotNumber": 8
          },
          {
            "dmxRange": [
              64,
              71
            ],
            "type": "WheelShake",
            "slotNumber": 8,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              72,
              79
            ],
            "type": "WheelShake",
            "slotNumber": 7,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              80,
              87
            ],
            "type": "WheelShake",
            "slotNumber": 6,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              88,
              95
            ],
            "type": "WheelShake",
            "slotNumber": 5,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              96,
              103
            ],
            "type": "WheelShake",
            "slotNumber": 4,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              104,
              111
            ],
            "type": "WheelShake",
            "slotNumber": 3,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              112,
              119
            ],
            "type": "WheelShake",
            "slotNumber": 2,
            "shakeSpeedStart": "slow",
            "shakeSpeedEnd": "fast"
          },
          {
            "dmxRange": [
              120,
              127
            ],
            "type": "WheelSlot",
            "slotNumber": 1
          },
          {
            "dmxRange": [
              128,
              189
            ],
            "type": "WheelRotation",
            "speedStart": "slow CW",
            "speedEnd": "fast CW"
          },
          {
            "dmxRange": [
              190,
              193
            ],
            "type": "WheelRotation",
            "speed": "stop"
          },
          {
            "dmxRange": [
              194,
              255
            ],
            "type": "WheelRotation",
            "speedStart": "slow CCW",
            "speedEnd": "fast CCW"
          }
        ]
      },
      "Gobo Rotation": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              7
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              8,
              119
            ],
            "type": "WheelSlotRotation",
            "wheel": "Gobo Wheel",
            "speedStart": "slow CW",
            "speedEnd": "fast CW"
          },
          {
            "dmxRange": [
              120,
              231
            ],
            "type": "WheelSlotRotation",
            "wheel": "Gobo Wheel",
            "speedStart": "slow CCW",
            "speedEnd": "fast CCW"
          },
          {
            "dmxRange": [
              232,
              255
            ],
            "type": "Effect",
            "effectName": "Gobo bounce",
            "durationStart": "short",
            "durationEnd": "long"
          }
        ]
      },
      "Strobe": {
        "defaultValue": 4,
        "capabilities": [
          {
            "dmxRange": [
              0,
              3
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Closed"
          },
          {
            "dmxRange": [
              4,
              7
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          },
          {
            "dmxRange": [
              8,
              76
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "0Hz",
            "speedEnd": "20.6Hz"
          },
          {
            "dmxRange": [
              77,
              145
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Pulse",
            "speedStart": "slow",
            "speedEnd": "fast"
          },
          {
            "dmxRange": [
              146,
              215
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "slow",
            "speedEnd": "fast",
            "randomTiming": true
          },
          {
            "dmxRange": [
              216,
              255
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          }
        ]
      },
      "Dimmer": {
        "defaultValue": 0,
        "capability": {
          "type": "Intensity"
        }
      },
      "Function": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              7
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              8,
              15
            ],
            "type": "Maintenance",
            "comment": "Blackout on pan/tilt movement"
          },
          {
            "dmxRange": [
              16,
              23
            ],
            "type": "Maintenance",
            "comment": "Blackout on color wheel movement"
          },
          {
            "dmxRange": [
              24,
              31
            ],
            "type": "Maintenance",
            "comment": "Blackout on gobo wheel movement"
          },
          {
            "dmxRange": [
              32,
              39
            ],
            "type": "Maintenance",
            "comment": "Blackout on pan/tilt/color wheel movement"
          },
          {
            "dmxRange": [
              40,
              47
            ],
            "type": "Maintenance",
            "comment": "Blackout on pan/tilt/gobo wheel movement"
          },
          {
            "dmxRange": [
              48,
              55
            ],
            "type": "Maintenance",
            "comment": "Blackout on pan/tilt/color/gobo wheel movement"
          },
          {
            "dmxRange": [
              56,
              95
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              96,
              103
            ],
            "type": "Maintenance",
            "comment": "Pan reset"
          },
          {
            "dmxRange": [
              104,
              111
            ],
            "type": "Maintenance",
            "comment": "Tilt reset"
          },
          {
            "dmxRange": [
              112,
              119
            ],
            "type": "Maintenance",
            "comment": "Color wheel reset"
          },
          {
            "dmxRange": [
              120,
              127
            ],
            "type": "Maintenance",
            "comment": "Gobo wheel reset"
          },
          {
            "dmxRange": [
              128,
              135
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              136,
              143
            ],
            "type": "Maintenance",
            "comment": "Prism reset"
          },
          {
            "dmxRange": [
              144,
              151
            ],
            "type": "Maintenance",
            "comment": "Focus reset"
          },
          {
            "dmxRange": [
              152,
              159
            ],
            "type": "Maintenance",
            "comment": "Reset all"
          },
          {
            "dmxRange": [
              160,
              255
            ],
            "type": "NoFunction"
          }
        ]
      },
      "Movement Macro": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              7
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              8,
              23
            ],
            "type": "Effect",
            "effectName": "Movement macro 1"
          },
          {
            "dmxRange": [
              24,
              39
            ],
            "type": "Effect",
            "effectName": "Movement macro 2"
          },
          {
            "dmxRange": [
              40,
              55
            ],
            "type": "Effect",
            "effectName": "Movement macro 3"
          },
          {
            "dmxRange": [
              56,
              71
            ],
            "type": "Effect",
            "effectName": "Movement macro 4"
          },
          {
            "dmxRange": [
              72,
              87
            ],
            "type": "Effect",
            "effectName": "Movement macro 5"
          },
          {
            "dmxRange": [
              88,
              103
            ],
            "type": "Effect",
            "effectName": "Movement macro 6"
          },
          {
            "dmxRange": [
              104,
              119
            ],
            "type": "Effect",
            "effectName": "Movement macro 7"
          },
          {
            "dmxRange": [
              120,
              135
            ],
            "type": "Effect",
            "effectName": "Movement macro 8"
          },
          {
            "dmxRange": [
              136,
              151
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 1",
            "soundControlled": true
          },
          {
            "dmxRange": [
              152,
              167
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 2",
            "soundControlled": true
          },
          {
            "dmxRange": [
              168,
              183
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 3",
            "soundControlled": true
          },
          {
            "dmxRange": [
              184,
              199
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 4",
            "soundControlled": true
          },
          {
            "dmxRange": [
              200,
              215
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 5",
            "soundControlled": true
          },
          {
            "dmxRange": [
              216,
              231
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 6",
            "soundControlled": true
          },
          {
            "dmxRange": [
              232,
              247
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 7",
            "soundControlled": true
          },
          {
            "dmxRange": [
              248,
              255
            ],
            "type": "Effect",
            "effectName": "Sound-active movement macro 8",
            "soundControlled": true
          }
        ]
      },
      "Prism": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              16,
              255
            ],
            "type": "Prism",
            "comment": "3-facet"
          }
        ]
      },
      "Zoom": {
        "defaultValue": 0,
        "capability": {
          "type": "Zoom",
          "angleStart": "17deg",
          "angleEnd": "12deg"
        }
      }
    },
    "modes": [
      {
        "name": "14-channel",
        "shortName": "14ch",
        "channels": [
          "Pan",
          "Pan fine",
          "Tilt",
          "Tilt fine",
          "Pan/Tilt Speed",
          "Color Wheel",
          "Gobo Wheel",
          "Gobo Rotation",
          "Prism",
          "Zoom",
          "Dimmer",
          "Strobe",
          "Function",
          "Movement Macro"
        ]
      },
      {
        "name": "8-channel",
        "shortName": "8ch",
        "channels": [
          "Pan",
          "Tilt",
          "Color Wheel",
          "Gobo Wheel",
          "Gobo Rotation",
          "Prism",
          "Zoom",
          "Strobe"
        ]
      }
    ],
    "manufacturer": "Chauvet DJ",
    "manufacturerKey": "chauvet-dj",
    "fixtureKey": "intimidator-spot-260"
  },
  {
    "$schema": "https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/schemas/fixture.json",
    "name": "COLORband PiX IP",
    "shortName": "ChvtDJCOLORbandPiXIP",
    "categories": [
      "Pixel Bar",
      "Color Changer"
    ],
    "meta": {
      "authors": [
        "Felix Edelmann"
      ],
      "createDate": "2019-04-15",
      "lastModifyDate": "2019-04-15"
    },
    "links": {
      "manual": [
        "https://www.chauvetdj.com/wp-content/uploads/2015/12/COLORband_PiX_IP_UM_Rev2_WO-1.pdf"
      ],
      "productPage": [
        "https://www.chauvetdj.com/products/colorband-pix-ip/"
      ],
      "video": [
        "https://www.youtube.com/watch?v=3LjlTRm3gcs",
        "https://www.youtube.com/watch?v=pgYgSIY2LlI&t=148"
      ]
    },
    "physical": {
      "dimensions": [
        993,
        173,
        100
      ],
      "weight": 6.1,
      "power": 103,
      "DMXconnector": "3-pin XLR IP65",
      "bulb": {
        "type": "3W RGB LEDs"
      },
      "lens": {
        "degreesMinMax": [
          20,
          20
        ]
      }
    },
    "matrix": {
      "pixelCount": [
        12,
        1,
        1
      ],
      "pixelGroups": {
        "Master": "all",
        "1/2": {
          "x": [
            "<=6"
          ]
        },
        "2/2": {
          "x": [
            ">=7"
          ]
        },
        "1/3": [
          "1",
          "2",
          "3",
          "4"
        ],
        "2/3": [
          "5",
          "6",
          "7",
          "8"
        ],
        "3/3": [
          "9",
          "10",
          "11",
          "12"
        ],
        "1/4": [
          "1",
          "2",
          "3"
        ],
        "2/4": [
          "4",
          "5",
          "6"
        ],
        "3/4": [
          "7",
          "8",
          "9"
        ],
        "4/4": [
          "10",
          "11",
          "12"
        ],
        "1/6": [
          "1",
          "2"
        ],
        "2/6": [
          "3",
          "4"
        ],
        "3/6": [
          "5",
          "6"
        ],
        "4/6": [
          "7",
          "8"
        ],
        "5/6": [
          "9",
          "10"
        ],
        "6/6": [
          "11",
          "12"
        ]
      }
    },
    "availableChannels": {
      "Color Macros": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              16,
              255
            ],
            "type": "ColorPreset",
            "comment": "Color Macros",
            "helpWanted": "Which colors can be selected at which DMX values?"
          }
        ]
      },
      "Program Speed": {
        "capability": {
          "type": "EffectSpeed",
          "speedStart": "slow",
          "speedEnd": "fast"
        }
      },
      "Strobe": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "NoFunction"
          },
          {
            "dmxRange": [
              16,
              255
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "0Hz",
            "speedEnd": "30Hz"
          }
        ]
      },
      "Auto Programs": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              31
            ],
            "type": "NoFunction",
            "switchChannels": {
              "Program Speed / Strobe": "Strobe"
            }
          },
          {
            "dmxRange": [
              32,
              63
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "RampUp",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              64,
              95
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "RampDown",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              96,
              127
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Pulse",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              128,
              159
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              160,
              191
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "3 colors",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              192,
              223
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "7 colors",
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          },
          {
            "dmxRange": [
              224,
              255
            ],
            "type": "Effect",
            "effectName": "Sound control",
            "soundControlled": true,
            "switchChannels": {
              "Program Speed / Strobe": "Program Speed"
            }
          }
        ]
      },
      "Dimmer": {
        "capability": {
          "type": "Intensity"
        }
      }
    },
    "templateChannels": {
      "Red $pixelKey": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Red"
        }
      },
      "Green $pixelKey": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Green"
        }
      },
      "Blue $pixelKey": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Blue"
        }
      }
    },
    "modes": [
      {
        "name": "7-channel",
        "shortName": "7ch",
        "channels": [
          "Red Master",
          "Green Master",
          "Blue Master",
          "Color Macros",
          "Program Speed / Strobe",
          "Auto Programs",
          "Dimmer"
        ]
      },
      {
        "name": "3-channel",
        "shortName": "3ch",
        "channels": [
          "Red Master",
          "Green Master",
          "Blue Master"
        ]
      },
      {
        "name": "4-channel",
        "shortName": "4ch",
        "channels": [
          "Red Master",
          "Green Master",
          "Blue Master",
          "Dimmer"
        ]
      },
      {
        "name": "6-channel",
        "shortName": "6ch",
        "channels": [
          {
            "insert": "matrixChannels",
            "repeatFor": [
              "1/2",
              "2/2"
            ],
            "channelOrder": "perPixel",
            "templateChannels": [
              "Red $pixelKey",
              "Green $pixelKey",
              "Blue $pixelKey"
            ]
          }
        ]
      },
      {
        "name": "9-channel",
        "shortName": "9ch",
        "channels": [
          {
            "insert": "matrixChannels",
            "repeatFor": [
              "1/3",
              "2/3",
              "3/3"
            ],
            "channelOrder": "perPixel",
            "templateChannels": [
              "Red $pixelKey",
              "Green $pixelKey",
              "Blue $pixelKey"
            ]
          }
        ]
      },
      {
        "name": "12-channel",
        "shortName": "12ch",
        "channels": [
          {
            "insert": "matrixChannels",
            "repeatFor": [
              "1/4",
              "2/4",
              "3/4",
              "4/4"
            ],
            "channelOrder": "perPixel",
            "templateChannels": [
              "Red $pixelKey",
              "Green $pixelKey",
              "Blue $pixelKey"
            ]
          }
        ]
      },
      {
        "name": "18-channel",
        "shortName": "18ch",
        "channels": [
          {
            "insert": "matrixChannels",
            "repeatFor": [
              "1/6",
              "2/6",
              "3/6",
              "4/6",
              "5/6",
              "6/6"
            ],
            "channelOrder": "perPixel",
            "templateChannels": [
              "Red $pixelKey",
              "Green $pixelKey",
              "Blue $pixelKey"
            ]
          }
        ]
      },
      {
        "name": "36-channel",
        "shortName": "36ch",
        "channels": [
          {
            "insert": "matrixChannels",
            "repeatFor": "eachPixelABC",
            "channelOrder": "perPixel",
            "templateChannels": [
              "Red $pixelKey",
              "Green $pixelKey",
              "Blue $pixelKey"
            ]
          }
        ]
      }
    ],
    "manufacturer": "Chauvet DJ",
    "manufacturerKey": "chauvet-dj",
    "fixtureKey": "colorband-pix-ip"
  },
  {
    "$schema": "https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/schemas/fixture.json",
    "name": "Mega TRIPAR Profile Plus",
    "categories": [
      "Color Changer"
    ],
    "meta": {
      "authors": [
        "Glenn Meder"
      ],
      "createDate": "2019-07-11",
      "lastModifyDate": "2019-07-11"
    },
    "links": {
      "manual": [
        "https://cdb.s3-us-west-1.amazonaws.com/ItemRelatedFiles/8800/Mega%20TRIPAR%20Profile%20Plus.pdf"
      ],
      "productPage": [
        "https://www.adj.com/products/mega-tripar-profile-plus"
      ],
      "video": [
        "https://www.youtube.com/watch?v=9z1gcBc233Q"
      ]
    },
    "physical": {
      "dimensions": [
        225,
        220,
        85
      ],
      "weight": 1.23,
      "power": 21,
      "powerConnectors": {
        "IEC C13": "input and output"
      },
      "DMXconnector": "3-pin",
      "bulb": {
        "type": "LED",
        "lumens": 1173
      },
      "lens": {
        "degreesMinMax": [
          40,
          40
        ]
      }
    },
    "availableChannels": {
      "Red": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Red"
        }
      },
      "Green": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Green"
        }
      },
      "Blue": {
        "capability": {
          "type": "ColorIntensity",
          "color": "Blue"
        }
      },
      "UV": {
        "capability": {
          "type": "ColorIntensity",
          "color": "UV"
        }
      },
      "Master Dimmer": {
        "capability": {
          "type": "Intensity"
        }
      },
      "Shutter/Strobe": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              31
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Closed"
          },
          {
            "dmxRange": [
              32,
              63
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          },
          {
            "dmxRange": [
              64,
              95
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "slow",
            "speedEnd": "fast"
          },
          {
            "dmxRange": [
              96,
              127
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          },
          {
            "dmxRange": [
              128,
              159
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Pulse",
            "speedStart": "slow",
            "speedEnd": "fast"
          },
          {
            "dmxRange": [
              160,
              191
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          },
          {
            "dmxRange": [
              192,
              223
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "slow",
            "speedEnd": "fast",
            "randomTiming": true
          },
          {
            "dmxRange": [
              224,
              255
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          }
        ]
      },
      "Program Selection Mode": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              51
            ],
            "type": "Maintenance",
            "comment": "Dimming Mode",
            "switchChannels": {
              "Program Selection": "Color Macros",
              "Program Speed / Sound Sensitivity": "Program Speed"
            }
          },
          {
            "dmxRange": [
              52,
              102
            ],
            "type": "Maintenance",
            "comment": "Color Macro Mode",
            "switchChannels": {
              "Program Selection": "Color Macros",
              "Program Speed / Sound Sensitivity": "Program Speed"
            }
          },
          {
            "dmxRange": [
              103,
              153
            ],
            "type": "Maintenance",
            "comment": "Color Change Mode",
            "switchChannels": {
              "Program Selection": "Color Change Programs",
              "Program Speed / Sound Sensitivity": "Program Speed"
            }
          },
          {
            "dmxRange": [
              154,
              204
            ],
            "type": "Maintenance",
            "comment": "Color Fade Mode",
            "switchChannels": {
              "Program Selection": "Color Fade Programs",
              "Program Speed / Sound Sensitivity": "Program Speed"
            }
          },
          {
            "dmxRange": [
              205,
              255
            ],
            "type": "Maintenance",
            "comment": "Sound Active Mode",
            "switchChannels": {
              "Program Selection": "Sound Active Programs",
              "Program Speed / Sound Sensitivity": "Sound Sensitivity"
            }
          }
        ]
      },
      "Color Macros": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              0
            ],
            "type": "ColorPreset",
            "colors": [
              "#000000"
            ],
            "comment": "Black"
          },
          {
            "dmxRange": [
              1,
              4
            ],
            "type": "ColorPreset",
            "colors": [
              "#50ffea",
              "#2b0050"
            ],
            "comment": "Color 1, 31% UV"
          },
          {
            "dmxRange": [
              5,
              8
            ],
            "type": "ColorPreset",
            "colors": [
              "#50ffa4",
              "#2b0050"
            ],
            "comment": "Color 2, 31% UV"
          },
          {
            "dmxRange": [
              9,
              12
            ],
            "type": "ColorPreset",
            "colors": [
              "#4dff70",
              "#29004d"
            ],
            "comment": "Color 3, 30% UV"
          },
          {
            "dmxRange": [
              13,
              16
            ],
            "type": "ColorPreset",
            "colors": [
              "#75ff53",
              "#2c0053"
            ],
            "comment": "Color 4, 32% UV"
          },
          {
            "dmxRange": [
              17,
              20
            ],
            "type": "ColorPreset",
            "colors": [
              "#a0ff4d",
              "#29004d"
            ],
            "comment": "Color 5, 30% UV"
          },
          {
            "dmxRange": [
              21,
              24
            ],
            "type": "ColorPreset",
            "colors": [
              "#dfff53",
              "#2c0053"
            ],
            "comment": "Color 6, 33% UV"
          },
          {
            "dmxRange": [
              25,
              28
            ],
            "type": "ColorPreset",
            "colors": [
              "#fff34d",
              "#29004d"
            ],
            "comment": "Color 7, 30% UV"
          },
          {
            "dmxRange": [
              29,
              32
            ],
            "type": "ColorPreset",
            "colors": [
              "#ffc84a",
              "#27004a"
            ],
            "comment": "Color 8, 29% UV"
          },
          {
            "dmxRange": [
              33,
              36
            ],
            "type": "ColorPreset",
            "colors": [
              "#ffa64d",
              "#29004d"
            ],
            "comment": "Color 9, 30% UV"
          },
          {
            "dmxRange": [
              37,
              40
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff7d4a",
              "#27004a"
            ],
            "comment": "Color 10, 29% UV"
          },
          {
            "dmxRange": [
              41,
              44
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff614d",
              "#27004a"
            ],
            "comment": "Color 11, 29% UV"
          },
          {
            "dmxRange": [
              45,
              48
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff474d",
              "#260047"
            ],
            "comment": "Color 12, 28% UV"
          },
          {
            "dmxRange": [
              49,
              52
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff5386",
              "#2c0053"
            ],
            "comment": "Color 13, 33% UV"
          },
          {
            "dmxRange": [
              53,
              56
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff5db6",
              "#32005d"
            ],
            "comment": "Color 14, 36% UV"
          },
          {
            "dmxRange": [
              57,
              60
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff60ec",
              "#330060"
            ],
            "comment": "Color 15, 38% UV"
          },
          {
            "dmxRange": [
              61,
              64
            ],
            "type": "ColorPreset",
            "colors": [
              "#ee5dff",
              "#32005d"
            ],
            "comment": "Color 16, 36% UV"
          },
          {
            "dmxRange": [
              65,
              68
            ],
            "type": "ColorPreset",
            "colors": [
              "#c457ff",
              "#2e0057"
            ],
            "comment": "Color 17, 34% UV"
          },
          {
            "dmxRange": [
              69,
              72
            ],
            "type": "ColorPreset",
            "colors": [
              "#965aff",
              "#30005a"
            ],
            "comment": "Color 18, 35% UV"
          },
          {
            "dmxRange": [
              73,
              76
            ],
            "type": "ColorPreset",
            "colors": [
              "#644dff",
              "#29004d"
            ],
            "comment": "Color 19, 30% UV"
          },
          {
            "dmxRange": [
              77,
              80
            ],
            "type": "ColorPreset",
            "colors": [
              "#4d64ff",
              "#29004d"
            ],
            "comment": "Color 20, 30% UV"
          },
          {
            "dmxRange": [
              81,
              84
            ],
            "type": "ColorPreset",
            "colors": [
              "#4394ff",
              "#240043"
            ],
            "comment": "Color 21, 26% UV"
          },
          {
            "dmxRange": [
              85,
              88
            ],
            "type": "ColorPreset",
            "colors": [
              "#4dc3ff",
              "#29004d"
            ],
            "comment": "Color 22, 30% UV"
          },
          {
            "dmxRange": [
              89,
              92
            ],
            "type": "ColorPreset",
            "colors": [
              "#4deaff",
              "#29004d"
            ],
            "comment": "Color 23, 30% UV"
          },
          {
            "dmxRange": [
              93,
              96
            ],
            "type": "ColorPreset",
            "colors": [
              "#9eff90",
              "#4d0090"
            ],
            "comment": "Color 24, 56% UV"
          },
          {
            "dmxRange": [
              97,
              100
            ],
            "type": "ColorPreset",
            "colors": [
              "#fffb99",
              "#520099"
            ],
            "comment": "Color 25, 60% UV"
          },
          {
            "dmxRange": [
              101,
              104
            ],
            "type": "ColorPreset",
            "colors": [
              "#ffaf93",
              "#4e0093"
            ],
            "comment": "Color 26, 58% UV"
          },
          {
            "dmxRange": [
              105,
              108
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff8aba",
              "#4a008a"
            ],
            "comment": "Color 27, 54% UV"
          },
          {
            "dmxRange": [
              109,
              112
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff93fb",
              "#4e0093"
            ],
            "comment": "Color 28, 58% UV"
          },
          {
            "dmxRange": [
              113,
              116
            ],
            "type": "ColorPreset",
            "colors": [
              "#978aff",
              "#4a008a"
            ],
            "comment": "Color 29, 54% UV"
          },
          {
            "dmxRange": [
              117,
              120
            ],
            "type": "ColorPreset",
            "colors": [
              "#978aff",
              "#4a008a"
            ],
            "comment": "Color 30, 54% UV"
          },
          {
            "dmxRange": [
              121,
              124
            ],
            "type": "ColorPreset",
            "colors": [
              "#8aa9ff",
              "#4a008a"
            ],
            "comment": "Color 31, 54% UV"
          },
          {
            "dmxRange": [
              125,
              128
            ],
            "type": "ColorPreset",
            "colors": [
              "#ffffff",
              "#8800ff"
            ],
            "comment": "White + 100% UV"
          },
          {
            "dmxRange": [
              129,
              132
            ],
            "type": "ColorPreset",
            "colors": [
              "#ffce8f"
            ],
            "comment": "Color 33"
          },
          {
            "dmxRange": [
              133,
              136
            ],
            "type": "ColorPreset",
            "colors": [
              "#feb199"
            ],
            "comment": "Color 34"
          },
          {
            "dmxRange": [
              137,
              140
            ],
            "type": "ColorPreset",
            "colors": [
              "#fec08a"
            ],
            "comment": "Color 35"
          },
          {
            "dmxRange": [
              141,
              144
            ],
            "type": "ColorPreset",
            "colors": [
              "#fea562"
            ],
            "comment": "Color 36"
          },
          {
            "dmxRange": [
              145,
              148
            ],
            "type": "ColorPreset",
            "colors": [
              "#fe7900"
            ],
            "comment": "Color 37"
          },
          {
            "dmxRange": [
              149,
              152
            ],
            "type": "ColorPreset",
            "colors": [
              "#b01100"
            ],
            "comment": "Color 38"
          },
          {
            "dmxRange": [
              153,
              156
            ],
            "type": "ColorPreset",
            "colors": [
              "#60000b"
            ],
            "comment": "Color 39"
          },
          {
            "dmxRange": [
              157,
              160
            ],
            "type": "ColorPreset",
            "colors": [
              "#ea8bab"
            ],
            "comment": "Color 40"
          },
          {
            "dmxRange": [
              161,
              164
            ],
            "type": "ColorPreset",
            "colors": [
              "#e00561"
            ],
            "comment": "Color 41"
          },
          {
            "dmxRange": [
              165,
              168
            ],
            "type": "ColorPreset",
            "colors": [
              "#af4dad"
            ],
            "comment": "Color 42"
          },
          {
            "dmxRange": [
              169,
              172
            ],
            "type": "ColorPreset",
            "colors": [
              "#7782c7"
            ],
            "comment": "Color 43"
          },
          {
            "dmxRange": [
              173,
              176
            ],
            "type": "ColorPreset",
            "colors": [
              "#93a4d4"
            ],
            "comment": "Color 44"
          },
          {
            "dmxRange": [
              177,
              180
            ],
            "type": "ColorPreset",
            "colors": [
              "#5802a3"
            ],
            "comment": "Color 45"
          },
          {
            "dmxRange": [
              181,
              184
            ],
            "type": "ColorPreset",
            "colors": [
              "#002656"
            ],
            "comment": "Color 46"
          },
          {
            "dmxRange": [
              185,
              188
            ],
            "type": "ColorPreset",
            "colors": [
              "#008ed0"
            ],
            "comment": "Color 47"
          },
          {
            "dmxRange": [
              189,
              192
            ],
            "type": "ColorPreset",
            "colors": [
              "#3494d1"
            ],
            "comment": "Color 48"
          },
          {
            "dmxRange": [
              193,
              196
            ],
            "type": "ColorPreset",
            "colors": [
              "#0186c9"
            ],
            "comment": "Color 49"
          },
          {
            "dmxRange": [
              197,
              200
            ],
            "type": "ColorPreset",
            "colors": [
              "#0091d4"
            ],
            "comment": "Color 50"
          },
          {
            "dmxRange": [
              201,
              204
            ],
            "type": "ColorPreset",
            "colors": [
              "#ff0000"
            ],
            "comment": "Red"
          },
          {
            "dmxRange": [
              205,
              208
            ],
            "type": "ColorPreset",
            "colors": [
              "#00ff00"
            ],
            "comment": "Green"
          },
          {
            "dmxRange": [
              209,
              212
            ],
            "type": "ColorPreset",
            "colors": [
              "#005373"
            ],
            "comment": "Color 53"
          },
          {
            "dmxRange": [
              213,
              216
            ],
            "type": "ColorPreset",
            "colors": [
              "#0061a6"
            ],
            "comment": "Color 54"
          },
          {
            "dmxRange": [
              217,
              220
            ],
            "type": "ColorPreset",
            "colors": [
              "#0164a7"
            ],
            "comment": "Color 55"
          },
          {
            "dmxRange": [
              221,
              224
            ],
            "type": "ColorPreset",
            "colors": [
              "#002856"
            ],
            "comment": "Color 56"
          },
          {
            "dmxRange": [
              225,
              228
            ],
            "type": "ColorPreset",
            "colors": [
              "#d1dbb6"
            ],
            "comment": "Color 57"
          },
          {
            "dmxRange": [
              229,
              232
            ],
            "type": "ColorPreset",
            "colors": [
              "#2aa555"
            ],
            "comment": "Color 58"
          },
          {
            "dmxRange": [
              233,
              236
            ],
            "type": "ColorPreset",
            "colors": [
              "#002e23"
            ],
            "comment": "Color 59"
          },
          {
            "dmxRange": [
              237,
              240
            ],
            "type": "ColorPreset",
            "colors": [
              "#086bde"
            ],
            "comment": "Color 60"
          },
          {
            "dmxRange": [
              241,
              244
            ],
            "type": "ColorPreset",
            "colors": [
              "#6b9ce7"
            ],
            "comment": "Color 61"
          },
          {
            "dmxRange": [
              245,
              248
            ],
            "type": "ColorPreset",
            "colors": [
              "#a5c6f7"
            ],
            "comment": "Color 62"
          },
          {
            "dmxRange": [
              249,
              252
            ],
            "type": "ColorPreset",
            "colors": [
              "#0000ff"
            ],
            "comment": "Blue"
          },
          {
            "dmxRange": [
              253,
              255
            ],
            "type": "ColorPreset",
            "colors": [
              "#8800ff"
            ],
            "comment": "UV"
          }
        ]
      },
      "Color Change Programs": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 1"
          },
          {
            "dmxRange": [
              16,
              31
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 2"
          },
          {
            "dmxRange": [
              32,
              47
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 3"
          },
          {
            "dmxRange": [
              48,
              63
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 4"
          },
          {
            "dmxRange": [
              64,
              79
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 5"
          },
          {
            "dmxRange": [
              80,
              95
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 6"
          },
          {
            "dmxRange": [
              96,
              111
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 7"
          },
          {
            "dmxRange": [
              112,
              127
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 8"
          },
          {
            "dmxRange": [
              128,
              143
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 9"
          },
          {
            "dmxRange": [
              144,
              159
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 10"
          },
          {
            "dmxRange": [
              160,
              175
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 11"
          },
          {
            "dmxRange": [
              176,
              191
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 12"
          },
          {
            "dmxRange": [
              192,
              207
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 13"
          },
          {
            "dmxRange": [
              208,
              223
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 14"
          },
          {
            "dmxRange": [
              224,
              239
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 15"
          },
          {
            "dmxRange": [
              240,
              255
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 16"
          }
        ]
      },
      "Color Fade Programs": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 1"
          },
          {
            "dmxRange": [
              16,
              31
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 2"
          },
          {
            "dmxRange": [
              32,
              47
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 3"
          },
          {
            "dmxRange": [
              48,
              63
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 4"
          },
          {
            "dmxRange": [
              64,
              79
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 5"
          },
          {
            "dmxRange": [
              80,
              95
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 6"
          },
          {
            "dmxRange": [
              96,
              111
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 7"
          },
          {
            "dmxRange": [
              112,
              127
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 8"
          },
          {
            "dmxRange": [
              128,
              143
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 9"
          },
          {
            "dmxRange": [
              144,
              159
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 10"
          },
          {
            "dmxRange": [
              160,
              175
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 11"
          },
          {
            "dmxRange": [
              176,
              191
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 12"
          },
          {
            "dmxRange": [
              192,
              207
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 13"
          },
          {
            "dmxRange": [
              208,
              223
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 14"
          },
          {
            "dmxRange": [
              224,
              239
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 15"
          },
          {
            "dmxRange": [
              240,
              255
            ],
            "type": "Effect",
            "effectPreset": "ColorFade",
            "comment": "Program 16"
          }
        ]
      },
      "Sound Active Programs": {
        "capabilities": [
          {
            "dmxRange": [
              0,
              15
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 1",
            "soundControlled": true
          },
          {
            "dmxRange": [
              16,
              31
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 2",
            "soundControlled": true
          },
          {
            "dmxRange": [
              32,
              47
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 3",
            "soundControlled": true
          },
          {
            "dmxRange": [
              48,
              63
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 4",
            "soundControlled": true
          },
          {
            "dmxRange": [
              64,
              79
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 5",
            "soundControlled": true
          },
          {
            "dmxRange": [
              80,
              95
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 6",
            "soundControlled": true
          },
          {
            "dmxRange": [
              96,
              111
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 7",
            "soundControlled": true
          },
          {
            "dmxRange": [
              112,
              127
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 8",
            "soundControlled": true
          },
          {
            "dmxRange": [
              128,
              143
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 9",
            "soundControlled": true
          },
          {
            "dmxRange": [
              144,
              159
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 10",
            "soundControlled": true
          },
          {
            "dmxRange": [
              160,
              175
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 11",
            "soundControlled": true
          },
          {
            "dmxRange": [
              176,
              191
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 12",
            "soundControlled": true
          },
          {
            "dmxRange": [
              192,
              207
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 13",
            "soundControlled": true
          },
          {
            "dmxRange": [
              208,
              223
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 14",
            "soundControlled": true
          },
          {
            "dmxRange": [
              224,
              239
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 15",
            "soundControlled": true
          },
          {
            "dmxRange": [
              240,
              255
            ],
            "type": "Effect",
            "effectPreset": "ColorJump",
            "comment": "Program 16",
            "soundControlled": true
          }
        ]
      },
      "Program Speed": {
        "capability": {
          "type": "EffectSpeed",
          "speedStart": "slow",
          "speedEnd": "fast"
        }
      },
      "Sound Sensitivity": {
        "capability": {
          "type": "SoundSensitivity",
          "soundSensitivityStart": "low",
          "soundSensitivityEnd": "high"
        }
      },
      "Dimmer Curves": {
        "defaultValue": 0,
        "capabilities": [
          {
            "dmxRange": [
              0,
              20
            ],
            "type": "Maintenance",
            "comment": "Standard"
          },
          {
            "dmxRange": [
              21,
              40
            ],
            "type": "Maintenance",
            "comment": "Stage"
          },
          {
            "dmxRange": [
              41,
              60
            ],
            "type": "Maintenance",
            "comment": "TV"
          },
          {
            "dmxRange": [
              61,
              80
            ],
            "type": "Maintenance",
            "comment": "Architectural"
          },
          {
            "dmxRange": [
              81,
              100
            ],
            "type": "Maintenance",
            "comment": "Theater"
          },
          {
            "dmxRange": [
              101,
              255
            ],
            "type": "Maintenance",
            "comment": "Default to Unit Setting"
          }
        ]
      }
    },
    "modes": [
      {
        "name": "4 channel",
        "shortName": "Ch04",
        "channels": [
          "Red",
          "Green",
          "Blue",
          "UV"
        ]
      },
      {
        "name": "5 channel",
        "shortName": "Ch05",
        "channels": [
          "Red",
          "Green",
          "Blue",
          "UV",
          "Master Dimmer"
        ]
      },
      {
        "name": "6 channel",
        "shortName": "Ch06",
        "channels": [
          "Red",
          "Green",
          "Blue",
          "UV",
          "Shutter/Strobe",
          "Master Dimmer"
        ]
      },
      {
        "name": "9 channel",
        "shortName": "Ch09",
        "channels": [
          "Red",
          "Blue",
          "Green",
          "UV",
          "Shutter/Strobe",
          "Master Dimmer",
          "Program Selection Mode",
          "Program Selection",
          "Program Speed / Sound Sensitivity"
        ]
      },
      {
        "name": "10 channel",
        "shortName": "Ch10",
        "channels": [
          "Red",
          "Green",
          "Blue",
          "UV",
          "Shutter/Strobe",
          "Master Dimmer",
          "Program Selection Mode",
          "Program Selection",
          "Program Speed / Sound Sensitivity",
          "Dimmer Curves"
        ]
      }
    ],
    "manufacturer": "ADJ",
    "manufacturerKey": "american-dj",
    "fixtureKey": "mega-tripar-profile-plus"
  },
  {
    "$schema": "https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/schemas/fixture.json",
    "name": "LED PAR-56 TCL",
    "shortName": "PAR56",
    "categories": [
      "Color Changer"
    ],
    "meta": {
      "authors": [
        "Flo Edelmann",
        "Felix Edelmann"
      ],
      "createDate": "2017-05-24",
      "lastModifyDate": "2024-11-23"
    },
    "links": {
      "manual": [
        "https://www.steinigke.de/download/51913610-Manual-66247-1.00-eurolite-led-par-56-tcl-9x3w-short-sil-de_en.pdf"
      ],
      "productPage": [
        "https://www.steinigke.de/en/mpn51913611-eurolite-led-par-56-tcl-9x3w-short-black.html"
      ],
      "video": [
        "https://www.youtube.com/watch?v=wS_oUSBZGgM"
      ]
    },
    "physical": {
      "dimensions": [
        165,
        205,
        215
      ],
      "weight": 1.5,
      "power": 45,
      "DMXconnector": "3-pin",
      "bulb": {
        "type": "LED"
      },
      "lens": {
        "degreesMinMax": [
          14,
          14
        ]
      }
    },
    "availableChannels": {
      "Red": {
        "highlightValue": 255,
        "capability": {
          "type": "ColorIntensity",
          "color": "Red"
        }
      },
      "Green": {
        "highlightValue": 255,
        "capability": {
          "type": "ColorIntensity",
          "color": "Green"
        }
      },
      "Blue": {
        "highlightValue": 255,
        "capability": {
          "type": "ColorIntensity",
          "color": "Blue"
        }
      },
      "Dimmer": {
        "highlightValue": 255,
        "capability": {
          "type": "Intensity"
        }
      },
      "Shutter": {
        "highlightValue": 220,
        "capabilities": [
          {
            "dmxRange": [
              0,
              0
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open"
          },
          {
            "dmxRange": [
              1,
              5
            ],
            "type": "Effect",
            "effectName": "Music control",
            "soundControlled": true
          },
          {
            "dmxRange": [
              6,
              10
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Open",
            "menuClick": "hidden"
          },
          {
            "dmxRange": [
              11,
              255
            ],
            "type": "ShutterStrobe",
            "shutterEffect": "Strobe",
            "speedStart": "slow",
            "speedEnd": "fast",
            "menuClick": "center"
          }
        ]
      }
    },
    "modes": [
      {
        "name": "5-channel",
        "shortName": "5ch",
        "channels": [
          "Red",
          "Green",
          "Blue",
          "Dimmer",
          "Shutter"
        ]
      },
      {
        "name": "3-channel",
        "shortName": "3ch",
        "channels": [
          "Red",
          "Green",
          "Blue"
        ]
      }
    ],
    "manufacturer": "Eurolite",
    "manufacturerKey": "eurolite",
    "fixtureKey": "led-par-56-tcl"
  }
];

export const catalogueProfiles = importProfiles(fixtures);
