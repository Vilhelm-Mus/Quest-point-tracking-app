// What a new user starts with: 0 points, a set of quests and skill cards. All of it can be edited or deleted.
import { uid } from './model.js';

const card = (name, how, up, upv, down = '', downv = 0) => ({ id: uid(), name, how, up, upv, down, downv });
const slot = (label, on, ...cards) => ({ label, cards, on: on ? cards[0].id : null });
const quest = (id, area, axes, name, note, more = {}) => ({ id, area, axes, name, note, base: 10, type: 'tap', pin: false, rep: true, per: 1, unit: '', each: false, main: [], help: [], ...more });

export const seed = () => ({
  app: 'quest-points', v: 1, backupAt: null, mine: false, rules: 3, clock: null,
  quests: [
    quest('push', 'body', ['power'], 'Incline push-up ×12', 'Three seconds down', { main: ['chest'], help: ['triceps', 'shoulder'] }),
    quest('row', 'body', ['power'], 'Dumbbell row ×15', 'Flat back, hold 2 s', { main: ['upback'], help: ['biceps', 'forearm'] }),
    quest('walk', 'body', ['power', 'agility'], 'Walk', 'Push off the toes', { type: 'walk', base: 0, main: ['calf'] }),
    quest('sleep', 'body', ['power', 'calm'], 'Sleep', 'Lights out by eleven', { type: 'sleep', base: 20 }),
    quest('lang', 'mind', ['wisdom'], 'Language 20 min', 'Phone in a drawer'),
    quest('pause', 'mind', ['calm'], 'Paused to reply', 'One breath first'),
    quest('draw', 'soul', ['meaning', 'wisdom'], 'Draw 20 min', 'For fun, no erasing'),
    quest('thank', 'soul', ['bond'], 'Thanked someone', 'Say what for'),
    quest('rest', 'body', ['power', 'calm'], 'Rest day', 'Light stretch only', { type: 'once' }),
    quest('press', 'body', ['power'], 'Shoulder press ×12', 'Ribs down, no lean', { rep: false, main: ['shoulder'], help: ['triceps'] }),
    quest('curl', 'body', ['power'], 'Hammer curl ×12', 'Lower for 3 seconds', { rep: false, main: ['biceps'], help: ['forearm'] }),
    quest('squat', 'body', ['power'], 'Split squat ×10', 'Each side', { rep: false, main: ['quad', 'glute'], help: ['abs'] }),
    quest('hinge', 'body', ['power'], 'Deadlift ×10', 'One leg, each side', { rep: false, main: ['ham'], help: ['glute', 'lowback'] }),
    quest('raise', 'body', ['power'], 'Calf raise ×12', 'One leg, each side', { rep: false, main: ['calf'] }),
    quest('bug', 'body', ['power'], 'Dead bug ×10', 'Lower back stays flat', { rep: false, main: ['abs'] })
  ],
  todos: [], books: [], past: [], days: {}, main: [0, 3, 6],
  slots: [
    slot('Lift', true, card('Slow tempo', 'Lower for three seconds', 'muscle', 15, 'agility', 10), card('Two-second hold', 'Pause at the hardest point', 'muscle', 10, 'agility', 5), card('Close grip', 'Hands under the chest', 'triceps', 20, 'chest', 12)),
    slot('Walk', true, card('Push off', 'Drive through the toes', 'walk', 12, 'agility', 20), card('Speed walk', 'Quick, short steps', 'agility', 15, 'calf', 15), card('Hill route', 'Choose the slope', 'legs', 18, 'agility', 25)),
    slot('Recover', true, card('Lights out early', 'In bed before eleven', 'q:sleep', 10), card('Protein first', 'Start the meal with protein', 'muscle', 5), card('Screen-free hour', 'Phone away before bed', 'q:sleep', 8)),
    slot('Speak', true, card('Think first', 'One breath before replying', 'calm', 10), card('Listen more', 'Let them finish', 'bond', 10, 'wisdom', 5), card('Soft voice', 'Lower the volume, slow down', 'calm', 8)),
    slot('Study', true, card('Deep focus', 'One thing, phone away', 'wisdom', 10, 'calm', 5), card('Say it aloud', 'Speak every new word', 'wisdom', 12, 'calm', 8), card('Little and often', 'Short rounds all day', 'wisdom', 5)),
    slot('Let go', false, card('Three breaths', 'Before reacting', 'calm', 10), card('Write it down', 'Then close the notebook', 'calm', 8), card('Not mine to fix', 'Name what I cannot control', 'calm', 12)),
    slot('People', true, card('Fully present', 'Phone face down', 'bond', 10), card('Give freely', 'Help and expect nothing', 'meaning', 10), card('Reach out', 'Message someone first', 'bond', 8)),
    slot('Create', true, card('Make with love', 'For the joy of it', 'meaning', 10), card('No judging', 'Finish before you critique', 'meaning', 8), card('Share it', 'Show one person', 'bond', 8)),
    slot('Quiet', true, card('Gratitude', 'Thank one thing a day', 'bond', 5), card('Nature time', 'Ten minutes outside', 'meaning', 8), card('Prayer', 'A still moment', 'meaning', 8))
  ]
});
