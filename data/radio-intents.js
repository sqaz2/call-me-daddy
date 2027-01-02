window.CMD_RADIO_CONFIG = {
  version: 1,
  defaultIntent: 'surprise',
  intents: [
    {
      id: 'surprise',
      label: 'Play the site',
      kicker: 'Controlled chaos',
      description: 'The whole catalog, weighted toward fresh turns, clean variety and things you have not just heard.',
      shareText: 'Press play and let Call Me Daddy decide what happens next.'
    },
    {
      id: 'laugh',
      label: 'Make me laugh',
      kicker: 'Bad decisions · good bass',
      description: 'Comedy, satire, shock-value punchlines and songs that should not work nearly this well.',
      shareText: 'I told Call Me Daddy to make me laugh. This is the station it built.'
    },
    {
      id: 'think',
      label: 'Make me think',
      kicker: 'Meaning under the noise',
      description: 'Ideas, contradictions, creative process and songs that change depending on what plays beside them.',
      shareText: 'I told Call Me Daddy to make me think. This is the route it built.'
    },
    {
      id: 'level-up',
      label: 'Level me up',
      kicker: 'Forward pressure',
      description: 'Adaptation, survival, better people and enough momentum to move instead of shrinking.',
      shareText: 'I told Call Me Daddy to level me up. This is the route it built.'
    },
    {
      id: 'heavy',
      label: 'Give me heavy',
      kicker: 'No fake sunshine',
      description: 'Confinement, pressure, grief, numbness and the records that pushed back instead of pretending.',
      shareText: 'I asked Call Me Daddy for something heavy. This is the route it built.'
    },
    {
      id: 'old-files',
      label: 'Show old files',
      kicker: 'Receipts from before',
      description: 'Older writing, resurfaced recordings and the new versions that grew out of them.',
      shareText: 'I asked Call Me Daddy to open the old files. This is the route it built.'
    }
  ],
  settings: {
    recentWindow: 8,
    sameProjectPenalty: 0.34,
    immediateRepeatPenalty: 0.025,
    historyFloor: 0.16,
    recencyWindowDays: 730,
    recencyBoost: {
      surprise: 0.72,
      laugh: 0.34,
      think: 0.18,
      'level-up': 0.24,
      heavy: 0.12,
      'old-files': -0.18
    }
  },
  profiles: {
    'id-pick-you-first':             {surprise: 84, laugh: 96,  think: 52, 'level-up': 58, heavy: 28, 'old-files': 30},
    'did-armando-die-after-you-held-his-beer':
                                     {surprise: 96, laugh: 100, think: 34, 'level-up': 30, heavy: 20, 'old-files': 20},
    'level-up':                      {surprise: 82, laugh: 42,  think: 88, 'level-up': 100,heavy: 38, 'old-files': 24},
    'back-to-sticks':                {surprise: 78, laugh: 88,  think: 94, 'level-up': 78, heavy: 38, 'old-files': 34},
    'the-musician-police':           {surprise: 76, laugh: 98,  think: 86, 'level-up': 74, heavy: 26, 'old-files': 32},
    'funhouse-meltdown':             {surprise: 86, laugh: 92,  think: 62, 'level-up': 42, heavy: 44, 'old-files': 28},
    'youtube-W47ebCMfrBI':           {surprise: 58, laugh: 54,  think: 48, 'level-up': 48, heavy: 42, 'old-files': 34},
    'namaste-hamster':               {surprise: 84, laugh: 96,  think: 56, 'level-up': 64, heavy: 30, 'old-files': 22},
    'i-wont-let-the-wifi-go':        {surprise: 66, laugh: 76,  think: 58, 'level-up': 54, heavy: 40, 'old-files': 88},
    'find-your-people':              {surprise: 78, laugh: 24,  think: 94, 'level-up': 98, heavy: 46, 'old-files': 28},
    'hell-has-people-too':           {surprise: 76, laugh: 38,  think: 98, 'level-up': 62, heavy: 92, 'old-files': 28},
    'cut-from-the-same-fabric-instrumental':
                                     {surprise: 70, laugh: 24,  think: 94, 'level-up': 68, heavy: 72, 'old-files': 30},
    'locked-in-these-walls':         {surprise: 58, laugh: 8,   think: 72, 'level-up': 50, heavy: 100,'old-files': 72},
    'under-watch':                   {surprise: 58, laugh: 8,   think: 72, 'level-up': 46, heavy: 100,'old-files': 68},
    'seven-days-locked':             {surprise: 56, laugh: 8,   think: 74, 'level-up': 46, heavy: 100,'old-files': 72},
    'stomp-clamp':                   {surprise: 68, laugh: 42,  think: 76, 'level-up': 88, heavy: 72, 'old-files': 46},
    'broke-my-mug-not-my-song':      {surprise: 72, laugh: 78,  think: 58, 'level-up': 70, heavy: 64, 'old-files': 46},
    'friction-the-what':             {surprise: 64, laugh: 68,  think: 82, 'level-up': 56, heavy: 82, 'old-files': 48},
    'couple-friends-couple-calls':   {surprise: 58, laugh: 24,  think: 78, 'level-up': 46, heavy: 78, 'old-files': 56},
    'never-come-back-down':          {surprise: 54, laugh: 6,   think: 78, 'level-up': 42, heavy: 98, 'old-files': 46},
    'will-to-live':                  {surprise: 72, laugh: 12,  think: 84, 'level-up': 100,heavy: 92, 'old-files': 52},
    '2010-wows':                     {surprise: 76, laugh: 44,  think: 90, 'level-up': 84, heavy: 70, 'old-files': 100}
  },
  sequences: [
    {
      id: 'new-tools-rise',
      intents: ['level-up'],
      tracks: ['back-to-sticks', 'the-musician-police', 'level-up'],
      placement: 'start',
      chance: 1
    },
    {
      id: 'same-fabric-rise',
      intents: ['think'],
      tracks: ['hell-has-people-too', 'cut-from-the-same-fabric-instrumental', 'find-your-people'],
      placement: 'start',
      chance: 1
    },
    {
      id: 'pressure-to-pushback',
      intents: ['heavy'],
      tracks: ['never-come-back-down', 'numbness-as-a-trap', 'will-to-live'],
      placement: 'start',
      chance: 1
    },
    {
      id: 'memory-files',
      intents: ['old-files'],
      tracks: ['2010-wows', 'i-need-love', 'i-wont-let-the-wifi-go'],
      placement: 'start',
      chance: 1
    }
  ]
};
/* RELEASE-MANIFEST:RADIO:START */
Object.assign(window.CMD_RADIO_CONFIG.profiles, {
  "music-music": {
    "surprise": 93,
    "laugh": 14,
    "think": 19,
    "level-up": 78,
    "heavy": 12,
    "old-files": 0
  },
  "giant-footsteps": {
    "surprise": 82,
    "laugh": 0,
    "think": 99,
    "level-up": 55,
    "heavy": 34,
    "old-files": 0
  },
  "numbness-as-a-trap": {
    "surprise": 56,
    "laugh": 6,
    "think": 86,
    "level-up": 48,
    "heavy": 100,
    "old-files": 48
  },
  "back-to-your-name": {
    "surprise": 89,
    "laugh": 0,
    "think": 65,
    "level-up": 20,
    "heavy": 96,
    "old-files": 0
  },
  "is-it-real-x-check-your-bag": {
    "surprise": 90,
    "laugh": 88,
    "think": 85,
    "level-up": 20,
    "heavy": 15,
    "old-files": 0
  },
  "time-after-time": {
    "surprise": 80,
    "laugh": 0,
    "think": 65,
    "level-up": 20,
    "heavy": 0,
    "old-files": 95
  },
  "the-tune-of-magical-song": {
    "surprise": 82,
    "laugh": 24,
    "think": 88,
    "level-up": 70,
    "heavy": 74,
    "old-files": 100
  },
  "i-need-love": {
    "surprise": 76,
    "laugh": 42,
    "think": 82,
    "level-up": 64,
    "heavy": 80,
    "old-files": 100
  },
  "care-and-walk-away": {
    "surprise": 84,
    "laugh": 0,
    "think": 98,
    "level-up": 28,
    "heavy": 47,
    "old-files": 0
  },
  "archive-nuride-away": {
    "surprise": 85,
    "laugh": 0,
    "think": 42,
    "level-up": 10,
    "heavy": 48,
    "old-files": 94
  },
  "im-santa-baby": {
    "surprise": 85,
    "laugh": 100,
    "think": 0,
    "level-up": 0,
    "heavy": 0,
    "old-files": 0
  },
  "gimme-a-minute": {
    "surprise": 89,
    "laugh": 100,
    "think": 53,
    "level-up": 24,
    "heavy": 9,
    "old-files": 0
  },
  "silence-is-violence": {
    "surprise": 88,
    "laugh": 0,
    "think": 97,
    "level-up": 14,
    "heavy": 94,
    "old-files": 0
  },
  "krampus": {
    "surprise": 88,
    "laugh": 100,
    "think": 0,
    "level-up": 5,
    "heavy": 95,
    "old-files": 0
  },
  "motherfuckin-grinch": {
    "surprise": 90,
    "laugh": 100,
    "think": 0,
    "level-up": 10,
    "heavy": 76,
    "old-files": 0
  },
  "a-thousand-lives": {
    "surprise": 87,
    "laugh": 0,
    "think": 71,
    "level-up": 20,
    "heavy": 87,
    "old-files": 0
  },
  "crazy-2026": {
    "surprise": 85,
    "laugh": 100,
    "think": 5,
    "level-up": 5,
    "heavy": 15,
    "old-files": 0
  },
  "both-feet-down": {
    "surprise": 80,
    "laugh": 0,
    "think": 90,
    "level-up": 95,
    "heavy": 15,
    "old-files": 0
  },
  "roast-me-gentle": {
    "surprise": 85,
    "laugh": 70,
    "think": 45,
    "level-up": 15,
    "heavy": 5,
    "old-files": 0
  },
  "the-roads-were-bad": {
    "surprise": 85,
    "laugh": 10,
    "think": 85,
    "level-up": 20,
    "heavy": 15,
    "old-files": 65
  },
  "eternal-room": {
    "surprise": 65,
    "laugh": 0,
    "think": 90,
    "level-up": 20,
    "heavy": 10,
    "old-files": 0
  },
  "calculated-grind": {
    "surprise": 70,
    "laugh": 0,
    "think": 45,
    "level-up": 100,
    "heavy": 75,
    "old-files": 0
  },
  "nomadic-hustla": {
    "surprise": 70,
    "laugh": 5,
    "think": 20,
    "level-up": 85,
    "heavy": 95,
    "old-files": 0
  },
  "everybody-thinks-theyre-hot": {
    "surprise": 80,
    "laugh": 85,
    "think": 40,
    "level-up": 20,
    "heavy": 65,
    "old-files": 0
  },
  "big-dick-willy": {
    "surprise": 85,
    "laugh": 95,
    "think": 0,
    "level-up": 15,
    "heavy": 0,
    "old-files": 0
  },
  "her-story": {
    "surprise": 70,
    "laugh": 0,
    "think": 75,
    "level-up": 0,
    "heavy": 100,
    "old-files": 0
  },
  "live-it-right": {
    "surprise": 80,
    "laugh": 0,
    "think": 100,
    "level-up": 65,
    "heavy": 20,
    "old-files": 0
  },
  "sqaz-kill-you": {
    "surprise": 40,
    "laugh": 0,
    "think": 65,
    "level-up": 10,
    "heavy": 95,
    "old-files": 100
  },
  "this-is-my-story": {
    "surprise": 80,
    "laugh": 0,
    "think": 95,
    "level-up": 50,
    "heavy": 60,
    "old-files": 100
  },
  "come-sit-here-with-me": {
    "surprise": 80,
    "laugh": 5,
    "think": 100,
    "level-up": 55,
    "heavy": 15,
    "old-files": 0
  },
  "keep-building-your-future": {
    "surprise": 80,
    "laugh": 30,
    "think": 65,
    "level-up": 100,
    "heavy": 30,
    "old-files": 0
  },
  "turning-invisible": {
    "surprise": 80,
    "laugh": 0,
    "think": 95,
    "level-up": 35,
    "heavy": 65,
    "old-files": 100
  },
  "running-a-monopoly": {
    "surprise": 85,
    "laugh": 100,
    "think": 20,
    "level-up": 15,
    "heavy": 35,
    "old-files": 0
  },
  "times-are-coming": {
    "surprise": 85,
    "laugh": 10,
    "think": 60,
    "level-up": 95,
    "heavy": 60,
    "old-files": 10
  },
  "since-before-youtube": {
    "surprise": 85,
    "laugh": 25,
    "think": 70,
    "level-up": 90,
    "heavy": 45,
    "old-files": 15
  },
  "8-walmart-parking-lot": {
    "surprise": 90,
    "laugh": 45,
    "think": 60,
    "level-up": 75,
    "heavy": 65,
    "old-files": 0
  },
  "nobody-wants-to-listen": {
    "surprise": 85,
    "laugh": 20,
    "think": 90,
    "level-up": 65,
    "heavy": 35,
    "old-files": 20
  },
  "2010-wows": {
    "surprise": 76,
    "laugh": 44,
    "think": 90,
    "level-up": 84,
    "heavy": 70,
    "old-files": 100
  },
  "the-games-she-hates": {
    "surprise": 75,
    "laugh": 0,
    "think": 95,
    "level-up": 30,
    "heavy": 15,
    "old-files": 85
  },
  "make-me-an-animal": {
    "surprise": 100,
    "laugh": 64,
    "think": 58,
    "level-up": 84,
    "heavy": 76,
    "old-files": 76
  },
  "cheap-to-inform": {
    "surprise": 80,
    "laugh": 10,
    "think": 98,
    "level-up": 20,
    "heavy": 55,
    "old-files": 5
  },
  "canadian-crop-dusting": {
    "surprise": 88,
    "laugh": 98,
    "think": 18,
    "level-up": 25,
    "heavy": 85,
    "old-files": 8
  },
  "everybody-else-less": {
    "surprise": 64,
    "laugh": 58,
    "think": 82,
    "level-up": 50,
    "heavy": 82,
    "old-files": 44
  },
  "set-a-table-for-two": {
    "surprise": 90,
    "laugh": 100,
    "think": 22,
    "level-up": 18,
    "heavy": 25,
    "old-files": 0
  },
  "satans-loan": {
    "surprise": 62,
    "laugh": 12,
    "think": 96,
    "level-up": 54,
    "heavy": 78,
    "old-files": 18
  },
  "superstore-effect": {
    "surprise": 98,
    "laugh": 100,
    "think": 72,
    "level-up": 48,
    "heavy": 24,
    "old-files": 6
  },
  "twas-the-tism-mlord": {
    "surprise": 100,
    "laugh": 94,
    "think": 68,
    "level-up": 54,
    "heavy": 88,
    "old-files": 4
  }
});
/* RELEASE-MANIFEST:RADIO:END */
