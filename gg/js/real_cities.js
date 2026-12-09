/**
 * real_cities.js - Real-World City & State Database for Google Photorealistic 3D Tiles
 * Contains exact geographical coordinates, base heights, spawn points, and
 * rooftop helipad coordinates for iconic cities across the US and the globe.
 * Also includes dynamic live geocoding for searching ANY state or city in the world.
 */

const REAL_CITY_DATABASE = [
  // --- NEW YORK ---
  {
    id: 'nyc-manhattan',
    name: 'New York City (Manhattan)',
    state: 'New York',
    country: 'United States',
    tagline: 'Wall Street, Battery Park & Towering Financial Canyons',
    description: 'Explore the photorealistic 3D skyscrapers of Lower Manhattan, walk along Broadway, or take off from Battery Park.',
    badge: 'Mega Metropolis',
    icon: '🗽',
    lon: -74.0134,
    lat: 40.7050,
    baseHeight: 12.0,
    heading: 35,
    pitch: -20,
    range: 120,
    solidLaunchPad: {
      name: 'Battery Park Solid Launchport',
      lon: -74.0134,
      lat: 40.7050,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['One World Trade Center', 'Wall Street', 'Battery Park Helipad', 'Trinity Church']
  },
  {
    id: 'nyc-midtown',
    name: 'New York City (Midtown)',
    state: 'New York',
    country: 'United States',
    tagline: 'Empire State Building, Times Square & Central Park',
    description: 'Soar through Midtown Manhattan among the world\'s most famous high-rises and solid skyscraper roofs.',
    badge: 'Midtown Core',
    icon: '🏙️',
    lon: -73.9857,
    lat: 40.7484,
    baseHeight: 25.0,
    heading: 0,
    pitch: -22,
    range: 150,
    solidLaunchPad: {
      name: 'Empire State Plaza Pad',
      lon: -73.9857,
      lat: 40.7484,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Empire State Building', 'Chrysler Building', 'Times Square', 'Grand Central']
  },

  // --- CALIFORNIA ---
  {
    id: 'ca-san-francisco',
    name: 'San Francisco (Financial & Bay)',
    state: 'California',
    country: 'United States',
    tagline: 'Salesforce Tower, Embarcadero Waterfront & Hills',
    description: 'Steep coastal hills, modern glass towers, and the Embarcadero waterfront with solid piers and landing decks.',
    badge: 'Bay Area',
    icon: '🌁',
    lon: -122.3990,
    lat: 37.7925,
    baseHeight: 14.0,
    heading: 45,
    pitch: -20,
    range: 130,
    solidLaunchPad: {
      name: 'Embarcadero Waterfront Pad',
      lon: -122.3990,
      lat: 37.7925,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Salesforce Tower', 'Transamerica Pyramid', 'Ferry Building', 'Embarcadero Center']
  },
  {
    id: 'ca-los-angeles',
    name: 'Los Angeles (Downtown)',
    state: 'California',
    country: 'United States',
    tagline: 'Wilshire Grand, US Bank Tower & Bunker Hill',
    description: 'Sun-drenched downtown avenues with soaring glass spires and rooftop helipads in the California sun.',
    badge: 'West Coast Hub',
    icon: '🌴',
    lon: -118.2551,
    lat: 34.0505,
    baseHeight: 90.0,
    heading: 45,
    pitch: -20,
    range: 140,
    solidLaunchPad: {
      name: 'Grand Avenue Center Pad',
      lon: -118.2551,
      lat: 34.0505,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Wilshire Grand Spine', 'US Bank Tower', 'Walt Disney Concert Hall', 'Bunker Hill']
  },

  // --- TEXAS ---
  {
    id: 'tx-austin',
    name: 'Austin (Downtown & Colorado River)',
    state: 'Texas',
    country: 'United States',
    tagline: 'Silicon Hills, Lady Bird Lake & Congress Avenue',
    description: 'High-tech towers along Lady Bird Lake with wide boulevards and solid riverside promenades.',
    badge: 'Tech Capital',
    icon: '🤠',
    lon: -97.7431,
    lat: 30.2672,
    baseHeight: 145.0,
    heading: 0,
    pitch: -20,
    range: 120,
    solidLaunchPad: {
      name: 'Congress Avenue River Pad',
      lon: -97.7431,
      lat: 30.2672,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Texas Capitol Vista', 'Frost Bank Tower', 'The Independent Spire', 'Congress Bridge']
  },
  {
    id: 'tx-houston',
    name: 'Houston (Downtown Space City)',
    state: 'Texas',
    country: 'United States',
    tagline: 'JPMorgan Chase Tower, Theater District & Plazas',
    description: 'Massive downtown street grid flanked by monolithic energy towers and expansive pedestrian plazas.',
    badge: 'Space City',
    icon: '🚀',
    lon: -95.3663,
    lat: 29.7589,
    baseHeight: 15.0,
    heading: 60,
    pitch: -20,
    range: 140,
    solidLaunchPad: {
      name: 'Houston Civic Center Pad',
      lon: -95.3663,
      lat: 29.7589,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['JPMorgan Chase Tower', 'Heritage Plaza', 'Buffalo Bayou Park', 'Market Square']
  },

  // --- FLORIDA ---
  {
    id: 'fl-miami',
    name: 'Miami (Brickell & Biscayne Bay)',
    state: 'Florida',
    country: 'United States',
    tagline: 'Waterfront Towers, Neon Art Deco & Palms',
    description: 'Gleaming coastal towers along Biscayne Bay with palm-lined avenues, marinas, and rooftop infinity decks.',
    badge: 'Tropical Coast',
    icon: '🌴',
    lon: -80.1918,
    lat: 25.7617,
    baseHeight: 4.0,
    heading: 75,
    pitch: -22,
    range: 130,
    solidLaunchPad: {
      name: 'Brickell Bay Launch Station',
      lon: -80.1918,
      lat: 25.7617,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Panorama Tower', 'Brickell City Centre', 'Biscayne Marina', 'Bayfront Park']
  },

  // --- ILLINOIS ---
  {
    id: 'il-chicago',
    name: 'Chicago (The Loop & Willis Tower)',
    state: 'Illinois',
    country: 'United States',
    tagline: 'Architectural Monoliths, Deep Canyons & Riverwalk',
    description: 'World-famous skyscraper canyons, the Chicago River, and towering steel monoliths with solid rooftops.',
    badge: 'The Windy City',
    icon: '🏙️',
    lon: -87.6359,
    lat: 41.8789,
    baseHeight: 180.0,
    heading: 45,
    pitch: -20,
    range: 150,
    solidLaunchPad: {
      name: 'Loop Plaza Ground Heliport',
      lon: -87.6359,
      lat: 41.8789,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Willis Tower (Sears)', 'Wacker Drive Canyon', 'Chicago Riverwalk', 'Millennium Park']
  },

  // --- WASHINGTON ---
  {
    id: 'wa-seattle',
    name: 'Seattle (Space Needle & Downtown)',
    state: 'Washington',
    country: 'United States',
    tagline: 'Space Needle, Elliott Bay Waterfront & Spores',
    description: 'Explore Seattle\'s iconic Space Needle and downtown high-rises overlooking Puget Sound.',
    badge: 'Pacific Northwest',
    icon: '🌲',
    lon: -122.3493,
    lat: 47.6205,
    baseHeight: 65.0,
    heading: 130,
    pitch: -20,
    range: 140,
    solidLaunchPad: {
      name: 'Seattle Center Launch Deck',
      lon: -122.3493,
      lat: 47.6205,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Space Needle Spire', 'Columbia Center', 'Pike Place Waterfront', 'Seattle Center']
  },

  // --- NEVADA ---
  {
    id: 'nv-las-vegas',
    name: 'Las Vegas (The Strip)',
    state: 'Nevada',
    country: 'United States',
    tagline: 'The Strip, Bellagio Fountains & Resort Towers',
    description: 'Vast boulevards flanked by world-famous resort towers, illuminated fountain lakes, and pedestrian plazas.',
    badge: 'Neon Strip',
    icon: '🎰',
    lon: -115.1728,
    lat: 36.1147,
    baseHeight: 610.0,
    heading: 0,
    pitch: -20,
    range: 140,
    solidLaunchPad: {
      name: 'Strip Central Heliport',
      lon: -115.1728,
      lat: 36.1147,
      heightOffset: 1.0,
      radius: 14.0
    },
    landmarks: ['Bellagio Fountains', 'Eiffel Tower Vegas', 'Caesars Palace', 'The Strip Boulevard']
  },

  // --- INTERNATIONAL ICONIC CITIES ---
  {
    id: 'intl-tokyo',
    name: 'Tokyo (Shibuya & Shinjuku)',
    state: 'Tokyo',
    country: 'Japan',
    tagline: 'Shibuya Crossing, Neon Towers & Tokyo Tower',
    description: 'The world\'s most vibrant megacity with dense alleyways, elevated rail decks, and glowing neon facades.',
    badge: 'Megacity',
    icon: '🗼',
    lon: 139.7006,
    lat: 35.6595,
    baseHeight: 25.0,
    heading: 30,
    pitch: -22,
    range: 130,
    solidLaunchPad: {
      name: 'Shibuya Crossing Ground Pad',
      lon: 139.7006,
      lat: 35.6595,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Shibuya Scramble Crossing', 'Shibuya 109', 'Miyashita Park', 'Shinjuku High-Rises']
  },
  {
    id: 'intl-paris',
    name: 'Paris (Eiffel Tower & Champ de Mars)',
    state: 'Île-de-France',
    country: 'France',
    tagline: 'Eiffel Tower, Seine Riverbanks & Radial Avenues',
    description: 'Stand right beside the photorealistic 3D Eiffel Tower, walk along the Seine, or take off over Paris.',
    badge: 'City of Light',
    icon: '🥖',
    lon: 2.2945,
    lat: 48.8584,
    baseHeight: 33.0,
    heading: 135,
    pitch: -20,
    range: 140,
    solidLaunchPad: {
      name: 'Champ de Mars Ground Pad',
      lon: 2.2945,
      lat: 48.8584,
      heightOffset: 1.0,
      radius: 14.0
    },
    landmarks: ['Eiffel Tower Spire', 'Champ de Mars Promenade', 'Pont d\'Iéna', 'Trocadéro Fountains']
  },
  {
    id: 'intl-london',
    name: 'London (Tower Bridge & The Shard)',
    state: 'Greater London',
    country: 'United Kingdom',
    tagline: 'Tower Bridge, Thames Embankment & The Shard',
    description: 'Iconic London landmarks with photorealistic stone towers, the Thames riverwalk, and soaring glass spires.',
    badge: 'Historic Capital',
    icon: '💂',
    lon: -0.0754,
    lat: 51.5055,
    baseHeight: 12.0,
    heading: 85,
    pitch: -20,
    range: 130,
    solidLaunchPad: {
      name: 'Tower Bridge Plaza Pad',
      lon: -0.0754,
      lat: 51.5055,
      heightOffset: 1.0,
      radius: 12.0
    },
    landmarks: ['Tower Bridge North Pylon', 'The Shard Summit', 'HMS Belfast Deck', 'City Hall Plaza']
  },
  {
    id: 'intl-dubai',
    name: 'Dubai (Downtown & Burj Khalifa)',
    state: 'Dubai Emirate',
    country: 'United Arab Emirates',
    tagline: 'Burj Khalifa Pinnacle, Dancing Fountains & Marina',
    description: 'The world\'s tallest architectural marvels rising from marble plazas and artificial canals.',
    badge: 'Futuristic Spire',
    icon: '✨',
    lon: 55.2744,
    lat: 25.1972,
    baseHeight: 14.0,
    heading: 60,
    pitch: -22,
    range: 160,
    solidLaunchPad: {
      name: 'Burj Khalifa Plaza Terminal',
      lon: 55.2744,
      lat: 25.1972,
      heightOffset: 1.0,
      radius: 14.0
    },
    landmarks: ['Burj Khalifa Pinnacle', 'Dubai Mall Promenade', 'Dubai Dancing Fountain', 'Address Skydeck']
  }
];

// Helper to query unique states
function getAvailableStates() {
  const stateSet = new Set();
  REAL_CITY_DATABASE.forEach(c => stateSet.add(c.state));
  return Array.from(stateSet).sort();
}

// Helper to query cities by state
function getCitiesByState(stateName) {
  if (!stateName || stateName === 'all') return REAL_CITY_DATABASE;
  return REAL_CITY_DATABASE.filter(c => c.state.toLowerCase() === stateName.toLowerCase());
}

// Search cities and states with fuzzy/substring matching
function searchRealCities(query) {
  if (!query || !query.trim()) return REAL_CITY_DATABASE;
  const q = query.trim().toLowerCase();
  return REAL_CITY_DATABASE.filter(c => {
    return c.name.toLowerCase().includes(q) ||
           c.state.toLowerCase().includes(q) ||
           c.country.toLowerCase().includes(q) ||
           c.tagline.toLowerCase().includes(q);
  });
}

// Live geocoding for ANY typed city/state in the world using OpenStreetMap Nominatim
async function geocodeAddress(query) {
  if (!query || !query.trim()) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const response = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!response.ok) return null;
    const data = await response.json();
    if (data && data.length > 0) {
      const item = data[0];
      const lon = parseFloat(item.lon);
      const lat = parseFloat(item.lat);
      const parts = item.display_name.split(',');
      const cityName = parts[0].trim();
      const stateName = parts.length > 2 ? parts[parts.length - 2].trim() : 'Real Location';
      const countryName = parts[parts.length - 1].trim();

      const customCity = {
        id: 'geocoded-' + Date.now(),
        name: cityName,
        state: stateName,
        country: countryName,
        tagline: item.display_name,
        description: `Live geocoded photorealistic 3D city location at [${lon.toFixed(4)}, ${lat.toFixed(4)}]`,
        badge: 'Live Geocoded',
        icon: '📍',
        lon: lon,
        lat: lat,
        baseHeight: 20.0,
        heading: 0,
        pitch: -20,
        range: 130,
        solidLaunchPad: {
          name: `${cityName} Ground Launchpad`,
          lon: lon,
          lat: lat,
          heightOffset: 1.0,
          radius: 12.0
        },
        landmarks: [cityName, stateName, 'Urban Core']
      };

      REAL_CITY_DATABASE.push(customCity);
      return customCity;
    }
  } catch (e) {
    console.warn('Geocoding failed:', e);
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { REAL_CITY_DATABASE, getAvailableStates, getCitiesByState, searchRealCities, geocodeAddress };
} else if (typeof window !== 'undefined') {
  window.REAL_CITY_DATABASE = REAL_CITY_DATABASE;
  window.getAvailableStates = getAvailableStates;
  window.getCitiesByState = getCitiesByState;
  window.searchRealCities = searchRealCities;
  window.geocodeAddress = geocodeAddress;
}
