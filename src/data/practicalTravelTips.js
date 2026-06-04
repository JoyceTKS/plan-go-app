const practicalTravelTipsByPlace = {
  Johor: {
    placeLabel: 'Johor',
    cashless: [
      {
        method: "Touch 'n Go eWallet",
        detail: 'Useful for many cashless payments such as parking, food, shopping, and selected transport services.'
      },
      {
        method: 'Bank Card',
        detail: 'Accepted in shopping malls, hotels, cafes, and tourist areas.'
      }
    ],
    cashTip: 'Carry some cash for night markets, small shops, and local food stalls.',
    apps: [
      { name: 'Grab', detail: 'Useful for short city trips, food delivery, and airport rides.' },
      { name: 'Google Maps', detail: 'Helpful for driving directions and finding nearby attractions.' },
      { name: 'KTMB Mobile', detail: 'Useful for booking train tickets between Johor and other Malaysian cities.' }
    ],
    etiquette: [
      'Dress modestly when visiting religious places.',
      'Be polite in villages and traditional areas.',
      'Remove shoes before entering mosques, temples, or homes.'
    ]
  },
  Kedah: {
    placeLabel: 'Kedah',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Useful in towns, malls, restaurants, and petrol stations.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, malls, and larger restaurants.' }
    ],
    cashTip: 'Bring cash when visiting rural areas, villages, or nature spots.',
    apps: [
      { name: 'Grab', detail: 'Useful in main towns and tourist areas, but may be limited in rural places.' },
      { name: 'Google Maps', detail: 'Useful for driving between towns, paddy fields, and attractions.' },
      { name: 'KTMB Mobile', detail: 'Helpful for booking train trips to Alor Setar or nearby northern routes.' }
    ],
    etiquette: [
      'Dress modestly, especially in traditional Malay areas.',
      'Respect prayer times and religious places.',
      'Speak politely and avoid loud behavior in villages.'
    ]
  },
  Kelantan: {
    placeLabel: 'Kelantan',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in some modern shops, restaurants, petrol stations, and town areas.' },
      { method: 'Bank Card', detail: 'Accepted in hotels and larger shops, but not everywhere.' }
    ],
    cashTip: 'Cash is important for markets, local stalls, and small shops.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for finding local food, markets, and attractions.' },
      { name: 'Grab', detail: 'Available in some town areas, but may be limited.' },
      { name: 'KTMB Mobile', detail: 'Helpful if travelling by train to or from Kelantan.' }
    ],
    etiquette: [
      'Dress modestly because Kelantan is more traditional.',
      'Be respectful when visiting mosques and religious areas.',
      'Avoid overly revealing clothing in public places.'
    ]
  },
  Melaka: {
    placeLabel: 'Melaka',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Common in many tourist areas, cafes, shops, and parking areas.' },
      { method: 'Bank Card', detail: 'Accepted in malls, hotels, cafes, and many restaurants.' }
    ],
    cashTip: 'Carry some cash for Jonker Street, night markets, and local stalls.',
    apps: [
      { name: 'Grab', detail: 'Good for moving around the city and tourist spots.' },
      { name: 'Google Maps', detail: 'Useful for walking routes around heritage areas.' },
      { name: 'Waze', detail: 'Helpful for drivers because Melaka can be busy during weekends and holidays.' }
    ],
    etiquette: [
      'Respect heritage buildings and museums.',
      'Do not touch old artifacts or decorations.',
      'Be polite when taking photos near religious sites.'
    ]
  },
  'Negeri Sembilan': {
    placeLabel: 'Negeri Sembilan',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Useful in towns, restaurants, petrol stations, and selected parking areas.' },
      { method: 'Bank Card', detail: 'Accepted in malls, hotels, and larger restaurants.' }
    ],
    cashTip: 'Bring cash when visiting kampung areas or small local eateries.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for road trips and finding local attractions.' },
      { name: 'Grab', detail: 'Available mainly in Seremban and busy areas.' },
      { name: 'KTMB Mobile', detail: 'Useful for KTM Komuter or train travel around Seremban and nearby areas.' }
    ],
    etiquette: [
      'Respect Minangkabau culture and traditional houses.',
      'Ask permission before taking photos of private homes.',
      'Dress modestly when visiting cultural sites.'
    ]
  },
  Pahang: {
    placeLabel: 'Pahang',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Useful in towns, petrol stations, parking areas, and some restaurants.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, malls, resorts, and larger restaurants.' }
    ],
    cashTip: 'Carry cash when visiting Cameron Highlands, beaches, villages, or national parks.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for long-distance driving and hill routes.' },
      { name: 'Waze', detail: 'Helpful for road trips to Cameron Highlands, Genting Highlands, and Kuantan.' },
      { name: 'Google Weather', detail: 'Useful before visiting highlands, beaches, or outdoor attractions.' }
    ],
    etiquette: [
      'Respect nature areas and do not litter.',
      'Follow rules in national parks and hiking trails.',
      'Dress warmly for Cameron Highlands.'
    ]
  },
  Penang: {
    placeLabel: 'Penang',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Widely used for many food, transport, parking, and shopping payments.' },
      { method: 'Bank Card', detail: 'Accepted in malls, cafes, hotels, and tourist areas.' }
    ],
    cashTip: 'Carry some cash for hawker food, street markets, and old shops.',
    apps: [
      { name: 'MyRapid PULSE', detail: 'Useful for Rapid Penang bus information and public transport planning.' },
      { name: 'Grab', detail: 'Useful for transport and food delivery around George Town and tourist areas.' },
      { name: 'Google Maps', detail: 'Essential for walking around George Town and finding food spots.' }
    ],
    etiquette: [
      'Respect street art and heritage buildings.',
      'Queue politely at famous food stalls.',
      'Remove shoes before entering temples or religious places.'
    ]
  },
  Perak: {
    placeLabel: 'Perak',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Useful in Ipoh, malls, cafes, petrol stations, and selected parking areas.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, malls, cafes, and larger restaurants.' }
    ],
    cashTip: 'Bring cash when visiting caves, temples, old-town shops, or smaller towns.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for Ipoh food spots, cave temples, and road trips.' },
      { name: 'Grab', detail: 'Available mainly in Ipoh and bigger towns.' },
      { name: 'KTMB Mobile', detail: 'Useful for ETS train travel to Ipoh and other Perak stations.' }
    ],
    etiquette: [
      'Respect cave temples and quiet religious spaces.',
      'Dress modestly when visiting temples.',
      'Do not make loud noise in prayer areas.'
    ]
  },
  Perlis: {
    placeLabel: 'Perlis',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in some shops, petrol stations, and modern restaurants.' },
      { method: 'Bank Card', detail: 'Accepted in hotels and larger shops, but not everywhere.' }
    ],
    cashTip: 'Prepare cash because some local shops and eateries may not accept cashless payment.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for driving and finding local attractions.' },
      { name: 'KTMB Mobile', detail: 'Helpful for train travel to Arau and northern Malaysia routes.' },
      { name: 'Google Weather', detail: 'Helpful for outdoor activities and border-area travel.' }
    ],
    etiquette: [
      'Dress modestly in rural and traditional areas.',
      'Be polite when visiting villages.',
      'Respect local customs and religious places.'
    ]
  },
  Sabah: {
    placeLabel: 'Sabah',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in Kota Kinabalu, malls, cafes, and some tourist areas.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, malls, restaurants, and tourist shops.' }
    ],
    cashTip: 'Bring enough cash when visiting islands, villages, markets, or mountain areas.',
    apps: [
      { name: 'Grab', detail: 'Useful in Kota Kinabalu and main city areas.' },
      { name: 'Google Maps', detail: 'Helpful for road trips, islands, and nature attractions.' },
      { name: 'Google Weather', detail: 'Important for island hopping, Mount Kinabalu trips, and outdoor activities.' }
    ],
    etiquette: [
      'Respect local ethnic cultures and traditions.',
      'Ask before taking photos of people or village areas.',
      'Follow guides’ instructions during island or mountain trips.'
    ]
  },
  Sarawak: {
    placeLabel: 'Sarawak',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in Kuching, Miri, malls, cafes, and some restaurants.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, malls, larger restaurants, and tourist areas.' }
    ],
    cashTip: 'Carry cash when visiting longhouses, markets, villages, or nature areas.',
    apps: [
      { name: 'Grab', detail: 'Available mainly in Kuching, Miri, and larger towns.' },
      { name: 'Google Maps', detail: 'Useful for city travel and long-distance routes.' },
      { name: 'Google Weather', detail: 'Helpful before visiting national parks, caves, or river areas.' }
    ],
    etiquette: [
      'Respect longhouse customs and local traditions.',
      'Ask permission before entering private areas.',
      'Be polite when joining cultural visits.'
    ]
  },
  Selangor: {
    placeLabel: 'Selangor',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Very common for many food, parking, shopping, and selected transport payments.' },
      { method: 'Bank Card', detail: 'Widely accepted in malls, cafes, hotels, and restaurants.' }
    ],
    cashTip: 'Cashless payment is easy here, but keep some cash for small stalls.',
    apps: [
      { name: 'Grab', detail: 'Very useful for transport and food delivery.' },
      { name: 'Google Maps', detail: 'Essential for traffic, routes, and public transport directions.' },
      { name: 'MyRapid PULSE', detail: 'Useful for MRT, LRT, BRT, Rapid KL buses, and public transport planning.' }
    ],
    etiquette: [
      'Respect different cultures and religions.',
      'Dress modestly when visiting mosques and temples.',
      'Be patient with traffic and crowded areas.'
    ]
  },
  Terengganu: {
    placeLabel: 'Terengganu',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in towns, petrol stations, and some restaurants.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, resorts, and larger restaurants.' }
    ],
    cashTip: 'Bring cash before going to islands, beaches, markets, or small shops.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for beaches, islands, and local attractions.' },
      { name: 'Google Weather', detail: 'Important before island trips or boat rides.' },
      { name: 'Grab', detail: 'Useful in some town areas, but availability may be limited outside cities.' }
    ],
    etiquette: [
      'Dress modestly, especially in traditional areas.',
      'Respect local Muslim customs.',
      'Follow island rules and keep beaches clean.'
    ]
  },
  'Kuala Lumpur': {
    placeLabel: 'Kuala Lumpur',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Widely used for many public transport, food, parking, and shopping payments.' },
      { method: 'Bank Card', detail: 'Accepted almost everywhere in malls, hotels, restaurants, and attractions.' }
    ],
    cashTip: 'Use cashless payment, but carry small cash for street food and markets.',
    apps: [
      { name: 'MyRapid PULSE', detail: 'Very useful for MRT, LRT, Monorail, BRT, and Rapid KL bus planning.' },
      { name: 'Grab', detail: 'Best for transport, food delivery, and late-night rides.' },
      { name: 'Google Maps', detail: 'Useful for MRT/LRT routes, walking directions, and traffic.' }
    ],
    etiquette: [
      'Stand on the correct side of escalators.',
      'Respect people from different cultures and religions.',
      'Dress properly when visiting mosques or temples.'
    ]
  },
  Putrajaya: {
    placeLabel: 'Putrajaya',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Useful for many parking, food, and selected transport payments.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, restaurants, cafes, and official areas.' }
    ],
    cashTip: 'Bring some cash for small cafes or local stalls.',
    apps: [
      { name: 'Grab', detail: 'Useful because attractions are spread out.' },
      { name: 'Google Maps', detail: 'Helpful for finding bridges, parks, and government buildings.' },
      { name: 'MyRapid PULSE', detail: 'Useful if travelling by MRT or public transport from Klang Valley.' }
    ],
    etiquette: [
      'Dress modestly when visiting mosques.',
      'Keep quiet and respectful in official areas.',
      'Do not take photos where signs say it is not allowed.'
    ]
  },
  Labuan: {
    placeLabel: 'Labuan',
    cashless: [
      { method: "Touch 'n Go eWallet", detail: 'Available in some shops, cafes, and restaurants.' },
      { method: 'Bank Card', detail: 'Accepted in hotels, duty-free shops, and larger restaurants.' }
    ],
    cashTip: 'Carry cash when exploring outside town areas, markets, or small food stalls.',
    apps: [
      { name: 'Google Maps', detail: 'Useful for beaches, museums, and town attractions.' },
      { name: 'Grab', detail: 'May be limited, so check availability before depending on it.' },
      { name: 'Google Weather', detail: 'Helpful before beach trips, boat rides, or outdoor plans.' }
    ],
    etiquette: [
      'Respect quiet island communities.',
      'Dress modestly in local areas.',
      'Keep beaches and public areas clean.'
    ]
  },
  Singapore: {
    placeLabel: 'Singapore',
    cashless: [
      { method: 'EZ-Link / SimplyGo', detail: 'Used for MRT, buses, and public transport.' },
      { method: 'Bank Card', detail: 'Widely accepted in malls, restaurants, attractions, and many public transport payments.' }
    ],
    cashTip: 'Most places accept cashless payment, but some hawker stalls may still prefer cash or QR payment.',
    apps: [
      { name: 'MyTransport.SG', detail: 'Useful for MRT, bus arrivals, routes, traffic, and public transport information.' },
      { name: 'Grab', detail: 'Useful for private transport, food delivery, and airport rides.' },
      { name: 'Google Maps', detail: 'Useful for MRT routes, bus routes, walking directions, and nearby places.' }
    ],
    etiquette: [
      'Keep public places clean.',
      'Queue properly and follow public transport rules.',
      'Do not eat or drink on MRT trains.',
      'Respect different cultures and religions.'
    ]
  }
}

const practicalTravelTipAliases = {
  'Central Singapore': 'Singapore',
  'East Singapore': 'Singapore',
  'North-East Singapore': 'Singapore',
  'North Singapore': 'Singapore',
  'West Singapore': 'Singapore',
  'Marina Bay Sands': 'Singapore',
  'Sentosa Island': 'Singapore',
  'Gardens by the Bay': 'Singapore',
  'Merlion Park': 'Singapore',
  'Jewel Changi': 'Singapore',
  'Universal Studios Singapore': 'Singapore',
  'Singapore Flyer': 'Singapore',
  'Clarke Quay': 'Singapore',
  'Genting Highlands': 'Pahang',
  Langkawi: 'Kedah',
  'Cameron Highlands': 'Pahang',
  'Batu Caves': 'Selangor',
  'Mount Kinabalu': 'Sabah',
  'Taman Negara': 'Pahang',
  'Melaka River': 'Melaka',
  Kundasang: 'Sabah'
}

export const getPracticalTravelTips = (place) => {
  if (!place) {
    return null
  }

  return practicalTravelTipsByPlace[place] || practicalTravelTipsByPlace[practicalTravelTipAliases[place]] || null
}
