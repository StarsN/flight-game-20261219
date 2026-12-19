// config.js — the atlas data: 6 aircraft, 12 named routes, 18 missions, 4 weathers.
// Every number the HUD, hangar and briefing cards show comes from here.

export const AIRCRAFT = [
  { id: 'kestrel',  name: 'Kestrel K-2',     kind: 'prop',  topSpeed: 92,  accel: 26, turn: 1.15, climb: 1.0,  fuel: 100, hull: 100, stall: 24, color: '#e8b23a', trim: '#274b73', blurb: 'Trainer prop. Forgiving stall, honest rudder.' },
  { id: 'albatross',name: 'Albatross A-7',   kind: 'prop',  topSpeed: 108, accel: 30, turn: 0.95, climb: 1.15, fuel: 150, hull: 110, stall: 27, color: '#eef2f4', trim: '#c8452c', blurb: 'Long-wing courier. Sips fuel, glides forever.' },
  { id: 'viper',    name: 'Viper V-9',       kind: 'jet',   topSpeed: 168, accel: 52, turn: 1.35, climb: 1.6,  fuel: 120, hull: 85,  stall: 38, color: '#5b7d99', trim: '#f2c14e', blurb: 'Interceptor jet. Fast hands, faster mistakes.' },
  { id: 'mule',     name: 'Mule M-4 Cargo',  kind: 'prop',  topSpeed: 84,  accel: 22, turn: 0.8,  climb: 0.85, fuel: 180, hull: 160, stall: 22, color: '#7a8b5a', trim: '#e8e3d3', blurb: 'Cargo hauler. Carries 6 crates, shrugs off bumps.' },
  { id: 'dart',     name: 'Dart D-1 Racer',  kind: 'jet',   topSpeed: 196, accel: 64, turn: 1.5,  climb: 1.8,  fuel: 90,  hull: 70,  stall: 44, color: '#c0392b', trim: '#f7f3e8', blurb: 'Reno-style racer. Built for ring courses.' },
  { id: 'owl',      name: 'Night Owl N-3',   kind: 'jet',   topSpeed: 132, accel: 40, turn: 1.05, climb: 1.3,  fuel: 140, hull: 100, stall: 31, color: '#2e3a5c', trim: '#7fd4c1', blurb: 'Night mail jet. Lit panel, calm in weather.' },
];

export const ROUTES = [
  { name: 'Ember Bay Circuit',    island: 'Ember Isle',   weather: 'golden',  rings: 6,  par: 95 },
  { name: 'Coral Runway Approach',island: 'Coral Cay',    weather: 'clear',   rings: 5,  par: 80 },
  { name: 'Stormwall Slalom',     island: 'Gale Rock',    weather: 'storm',   rings: 8,  par: 120 },
  { name: 'Moonpost Night Mail',  island: 'Lantern Isle', weather: 'night',   rings: 6,  par: 105 },
  { name: 'Canyon Thread',        island: 'Red Mesa',     weather: 'golden',  rings: 9,  par: 130 },
  { name: 'Harbor Cargo Lift',    island: 'Port Sable',   weather: 'clear',   rings: 4,  par: 90 },
  { name: 'Summit Photo Survey',  island: 'Crown Peak',   weather: 'clear',   rings: 7,  par: 115 },
  { name: 'Fogbank Delivery',     island: 'Mistral Atoll',weather: 'storm',   rings: 6,  par: 125 },
  { name: 'Sunset Grand Tour',    island: 'Ember Isle',   weather: 'golden',  rings: 10, par: 150 },
  { name: 'Crosswind Landing',    island: 'Coral Cay',    weather: 'storm',   rings: 3,  par: 70 },
  { name: 'Aurora Post Run',      island: 'Lantern Isle', weather: 'night',   rings: 8,  par: 135 },
  { name: 'Atlas Championship',   island: 'Crown Peak',   weather: 'golden',  rings: 12, par: 180 },
];

// goal: rings | cargo | photo | landing | mixed — 18 sorties across the 12 routes.
export const MISSIONS = [
  { route: 0,  goal: 'rings',   title: 'First Light Rings',      brief: 'Thread 6 golden rings over Ember Bay, then land.' },
  { route: 1,  goal: 'landing', title: 'Coral Cay Touchdown',    brief: 'Grease the landing: gear down, sink under 3 m/s.' },
  { route: 2,  goal: 'rings',   title: 'Stormwall Slalom',       brief: '8 rings in gusting rain. Throttle discipline wins.' },
  { route: 3,  goal: 'cargo',   title: 'Moonpost Night Mail',    brief: 'Drop 3 mail crates on the lantern pads. Press B.' },
  { route: 4,  goal: 'rings',   title: 'Canyon Thread',          brief: '9 low rings through Red Mesa. Watch the walls.' },
  { route: 5,  goal: 'cargo',   title: 'Harbor Cargo Lift',      brief: 'Deliver 4 crates to Port Sable docks.' },
  { route: 6,  goal: 'photo',   title: 'Summit Photo Survey',    brief: 'Photograph 5 summit beacons. Press F in the frame.' },
  { route: 7,  goal: 'mixed',   title: 'Fogbank Delivery',       brief: 'Rings then cargo, in fog. Trust the instruments.' },
  { route: 8,  goal: 'rings',   title: 'Sunset Grand Tour',      brief: '10 rings at golden hour. Beat par for gold.' },
  { route: 9,  goal: 'landing', title: 'Crosswind Landing',      brief: 'Storm crosswind. Crab in, flare late, roll out.' },
  { route: 10, goal: 'mixed',   title: 'Aurora Post Run',        brief: 'Night rings + mail drop under the aurora.' },
  { route: 11, goal: 'mixed',   title: 'Atlas Championship',     brief: '12 rings, cargo, photo, landing. The full atlas.' },
  { route: 0,  goal: 'photo',   title: 'Ember Bay Postcards',    brief: 'Frame 4 bay landmarks for the atlas cover.' },
  { route: 4,  goal: 'cargo',   title: 'Mesa Supply Drop',       brief: 'Crates onto mesa pads. Low and slow.' },
  { route: 6,  goal: 'rings',   title: 'Crown Peak Spiral',      brief: 'Climbing spiral of 7 rings around the peak.' },
  { route: 3,  goal: 'landing', title: 'Lantern Night Landing',  brief: 'Runway lights only. Instruments lit, hands calm.' },
  { route: 2,  goal: 'mixed',   title: 'Gale Rock Rescue',       brief: 'Rings to the rock, crate to the lighthouse.' },
  { route: 8,  goal: 'photo',   title: 'Golden Hour Album',      brief: '5 sunset frames before the light goes.' },
];

export const WEATHERS = {
  clear:  { skyTop: '#2e6fb7', skyMid: '#7db8dd', skyLow: '#dceef5', sun: '#fff3c4', fog: 2600, wind: 2,  rain: 0,   light: 1.0,  sea: '#1d6f8e', seaHi: '#3fa3c0' },
  golden: { skyTop: '#3a4a8c', skyMid: '#c96f4a', skyLow: '#f7c873', sun: '#ffdf8a', fog: 2400, wind: 3,  rain: 0,   light: 0.95, sea: '#275d7d', seaHi: '#e09a5a' },
  storm:  { skyTop: '#232c3d', skyMid: '#46536b', skyLow: '#8b98a8', sun: '#cfd8e2', fog: 1300, wind: 11, rain: 1,   light: 0.62, sea: '#1c3d52', seaHi: '#4d7186' },
  night:  { skyTop: '#050a1e', skyMid: '#101d42', skyLow: '#274068', sun: '#e8eef7', fog: 1900, wind: 4,  rain: 0,   light: 0.5,  sea: '#0c2a44', seaHi: '#2c5a7d' },
};

export const WORLD = {
  seaLevel: 0,
  ringRadius: 26,
  totalRingsInAtlas: 40,
  runwayLength: 420,
  runwayWidth: 34,
};
