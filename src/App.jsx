import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import aeroplane from './assets/aeroplane.png'
import cardIcon from './assets/card_icon.png'
import cultureIcon from './assets/culture_icon.png'
import homepage from './assets/homepage.png'
import loginRegister from './assets/login_register.png'
import logoutIcon from './assets/logout_icon.png'
import malaysiaimage from './assets/malaysiaimage.png'
import phoneIcon from './assets/phone_icon.png'
import pnglogo from './assets/pnglogo.png'
import problemIcon from './assets/problem_icon.png'
import settingIcon from './assets/setting_icon.png'
import singaporeimage from './assets/singaporeimage.png'
import weatherCloudyVideo from './assets/weather-cloudy.mp4'
import weatherRainVideo from './assets/weather-rain.mp4'
import weatherStormVideo from './assets/weather-storm.mp4'
import weatherSunnyVideo from './assets/weather-sunny.mp4'
import { getPracticalTravelTips } from './data/practicalTravelTips'
import './App.css'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
const GOOGLE_CLIENT_ID = '603905655953-v8rok7hqa6cm1p7p4jp5dgfont27bacp.apps.googleusercontent.com'
const TRANSPORT_QUOTE_CACHE_STORAGE_KEY = 'plan-go-transport-quote-cache'
const CACHED_IMAGE_ASSET_REVISION = '2026-05-22-4'
const DESTINATION_CONTENT_REVISION_KEY = 'planngo-destination-content-revision'
const PROBLEM_REPORT_CATEGORIES = [
  'Login or authentication issue',
  'Weather information not loading',
  'Map or location service issue',
  'Trip saving problem',
  'Account management issue',
  'Slow system performance',
  'API connection problem',
  'Incorrect travel information',
  'Bug or technical error',
  'Other'
]
const REPORT_ATTACHMENT_ACCEPT = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf'
const REPORT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024
const AUTH_TOKEN_STORAGE_KEY = 'plan-go-auth-token'
const AUTH_SESSION_EXPIRED_EVENT = 'plan-go-auth-expired'

const readStoredAuthToken = () => {
  if (typeof window === 'undefined') {
    return ''
  }

  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

const persistAuthToken = (token) => {
  if (typeof window === 'undefined') {
    return
  }

  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token)
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage failures.
  }
}

const getTokenExpiryMs = (token) => {
  if (!token) {
    return null
  }

  try {
    const payload = token.split('.')[1]
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const decoded = JSON.parse(atob(normalized))

    if (decoded?.exp) {
      return decoded.exp * 1000
    }
  } catch {
    return null
  }

  return null
}

const isTokenExpired = (token) => {
  const expiresAt = getTokenExpiryMs(token)

  if (!expiresAt) {
    return false
  }

  return Date.now() >= expiresAt
}

const expireAuthSession = () => {
  persistAuthToken('')

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT))
  }
}

const getAuthHeaders = (headers = {}) => {
  const token = readStoredAuthToken()

  if (!token) {
    return headers
  }

  return {
    ...headers,
    Authorization: `Bearer ${token}`
  }
}

const apiFetch = (url, options = {}) => {
  const headers = getAuthHeaders(options.headers || {})
  return fetch(url, {
    ...options,
    headers
  }).then((response) => {
    if (response.status === 401 && readStoredAuthToken()) {
      expireAuthSession()
    }

    return response
  })
}

const applyAuthSession = (result, setCurrentUser) => {
  if (result?.token) {
    persistAuthToken(result.token)
  }

  if (result?.user) {
    setCurrentUser(result.user)
  }
}

const readStoredTransportQuoteCache = () => {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const storedValue = window.localStorage.getItem(TRANSPORT_QUOTE_CACHE_STORAGE_KEY)
    return storedValue ? JSON.parse(storedValue) : {}
  } catch {
    return {}
  }
}

const getAuthErrorMessage = (error) => {
  if (error.message.includes('Database is not connected')) {
    return 'Database is not connected. Please add your current IP address in MongoDB Atlas Network Access, then restart the backend.'
  }

  return error.message
}

const readApiResponse = async (response, fallbackMessage) => {
  const contentType = response.headers.get('content-type') || ''
  const responseText = await response.text()

  if (contentType.includes('application/json')) {
    try {
      const parsed = responseText ? JSON.parse(responseText) : {}

      if (parsed?.success === false && parsed?.message) {
        throw new Error(parsed.message)
      }

      return parsed
    } catch (error) {
      if (error instanceof Error && error.message && error.message !== `${fallbackMessage}: server returned invalid JSON`) {
        throw error
      }

      throw new Error(`${fallbackMessage}: server returned invalid JSON`)
    }
  }

  if (responseText.trim().startsWith('<')) {
    throw new Error(`${fallbackMessage}: API route returned HTML. Make sure the backend on port 5000 is restarted.`)
  }

  throw new Error(responseText || fallbackMessage)
}

const FavoriteHeartIcon = ({ filled = false }) => (
  <svg className={`favorite-heart-icon ${filled ? 'is-filled' : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
  </svg>
)

const ChecklistIcon = () => (
  <svg className="checklist-menu-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M9 11l2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 4h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M8 8h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const formatFavoritePlanDateRange = (startDate = '', endDate = '') => {
  if (!startDate || !endDate) {
    return ''
  }

  const formatDate = (value) => {
    const date = new Date(`${value}T00:00:00`)

    if (Number.isNaN(date.getTime())) {
      return value
    }

    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(date)
  }

  return `${formatDate(startDate)} - ${formatDate(endDate)}`
}

function TravelPlanItineraryPanel({
  plan,
  destinationLabel,
  selectedDayIndex,
  onDayChange,
  keyPrefix = 'travel-plan'
}) {
  const days = Array.isArray(plan?.days) ? plan.days : []
  const selectedDay = days[selectedDayIndex] || days[0] || null

  if (!plan || !selectedDay) {
    return null
  }

  return (
    <>
      <div className="travel-guide-day-nav" aria-label="Generated itinerary day selector">
        <button type="button" className="travel-guide-day-arrow" aria-label="Previous day" onClick={() => onDayChange(-1)}>
          &#9664;
        </button>
        <h3>{selectedDay.label || `Day ${selectedDay.dayNumber || selectedDayIndex + 1}`}</h3>
        <button type="button" className="travel-guide-day-arrow" aria-label="Next day" onClick={() => onDayChange(1)}>
          &#9654;
        </button>
      </div>

      <div className="travel-guide-plan-summary">
        <div>
          <span className="travel-guide-plan-kicker">Stay suggestion</span>
          <strong>{plan.hotelSuggestion?.name || `${destinationLabel} central stay`}</strong>
          <p>
            {plan.hotelSuggestion?.area || destinationLabel}
            {plan.hotelSuggestion?.nightlyBudget ? ` - ${plan.hotelSuggestion.nightlyBudget}` : ''}
          </p>
        </div>
        <div>
          <span className="travel-guide-plan-kicker">Why this works</span>
          <p>{plan.hotelSuggestion?.reason || plan.overview || 'Balanced for easy sightseeing, food stops and a smooth first-time visit.'}</p>
        </div>
      </div>

      <div className="travel-guide-itinerary-shell">
        <div className="travel-guide-itinerary-header">
          <span className="travel-guide-pin">&#128205;</span>
          <div className="travel-guide-itinerary-heading">
            <span className="travel-guide-itinerary-title">
              {selectedDay.area || selectedDay.title || `${destinationLabel} adventure`}
            </span>
            {selectedDay.theme ? <span className="travel-guide-itinerary-theme">{selectedDay.theme}</span> : null}
          </div>
        </div>

        <div className="travel-guide-schedule">
          {(selectedDay.items || []).map((item, index) => (
            <article
              key={`${keyPrefix}-${selectedDay.dayNumber || selectedDayIndex + 1}-${item.time}-${index}`}
              className="travel-guide-schedule-item"
            >
              <div className="travel-guide-schedule-time">{item.time || 'Flexible'}</div>
              <span className="travel-guide-schedule-marker" aria-hidden="true">
                <span className="travel-guide-schedule-marker-ripple" />
                <span className="travel-guide-schedule-marker-core" />
              </span>
              <div className="travel-guide-schedule-copy">
                <h4>{item.title || 'Explore'}</h4>
                <p>{item.description || item.notes || 'Enjoy the moment and explore the area.'}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

const malaysiaStates = [
  'Penang',
  'Johor',
  'Kedah',
  'Kelantan',
  'Melaka',
  'Negeri Sembilan',
  'Pahang',
  'Perak',
  'Perlis',
  'Sabah',
  'Sarawak',
  'Selangor',
  'Kuala Lumpur',
  'Putrajaya',
  'Labuan',
  'Terengganu'
]

const travelExchangeCountryOptions = [
  { country: 'Singapore', currencyCode: 'SGD', currencyLabel: 'Singapore Dollar' },
  { country: 'Malaysia', currencyCode: 'MYR', currencyLabel: 'Malaysian Ringgit' },
  { country: 'Thailand', currencyCode: 'THB', currencyLabel: 'Thai Baht' },
  { country: 'Indonesia', currencyCode: 'IDR', currencyLabel: 'Indonesian Rupiah' },
  { country: 'Japan', currencyCode: 'JPY', currencyLabel: 'Japanese Yen' },
  { country: 'South Korea', currencyCode: 'KRW', currencyLabel: 'South Korean Won' },
  { country: 'China', currencyCode: 'CNY', currencyLabel: 'Chinese Yuan' },
  { country: 'Vietnam', currencyCode: 'VND', currencyLabel: 'Vietnamese Dong' },
  { country: 'Australia', currencyCode: 'AUD', currencyLabel: 'Australian Dollar' },
  { country: 'United States', currencyCode: 'USD', currencyLabel: 'United States Dollar' },
  { country: 'United Kingdom', currencyCode: 'GBP', currencyLabel: 'British Pound' },
  { country: 'Eurozone', currencyCode: 'EUR', currencyLabel: 'Euro' }
]

const singaporeDestinationPlaces = new Set([
  'Central Singapore',
  'East Singapore',
  'North-East Singapore',
  'North Singapore',
  'West Singapore'
])

const getDefaultTravelExchangePair = (place = '') =>
  singaporeDestinationPlaces.has(place)
    ? { baseCurrency: 'MYR', targetCurrency: 'SGD' }
    : { baseCurrency: 'SGD', targetCurrency: 'MYR' }

const malaysiaCultureHistory = {
  Penang: {
    culture:
      'Penang is known for its living multicultural heritage, where Malay, Chinese, Indian, Peranakan and Eurasian influences shape daily life, architecture, festivals and one of Malaysia’s most celebrated street-food traditions.',
    highlights: ['George Town heritage streets', 'Peranakan culture', 'Temple and clan-house traditions', 'Hawker food culture'],
    timeline: [
      { year: '1786', description: 'Francis Light established Penang Island as a British trading post.' },
      { year: '1826', description: 'Penang became part of the Straits Settlements together with Melaka and Singapore.' },
      { year: '1941-1945', description: 'Penang was occupied by Japan during the Second World War.' },
      { year: '1957', description: 'Penang became part of the independent Federation of Malaya.' },
      { year: '2008', description: 'George Town was inscribed as a UNESCO World Heritage Site.' }
    ]
  },
  Johor: {
    culture:
      'Johor’s culture reflects royal heritage, strong Malay traditions and deep links with maritime trade across the Straits of Johor, while its cities also show longstanding Chinese, Indian and Arab influences.',
    highlights: ['Johor royal heritage', 'Zapin dance traditions', 'Traditional Malay cuisine', 'Historic port and trading culture'],
    timeline: [
      { year: '1528', description: 'The Johor Sultanate emerged after the fall of the Melaka Sultanate.' },
      { year: '1855', description: 'The modern Johor state administration took shape under Temenggong Ibrahim.' },
      { year: '1886', description: 'Sultan Abu Bakar was formally recognized as Sultan of Johor.' },
      { year: '1948', description: 'Johor joined the Federation of Malaya.' },
      { year: '1957', description: 'Johor became part of independent Malaya.' }
    ]
  },
  Kedah: {
    culture:
      'Kedah is often associated with old Malay court traditions and paddy-growing heritage, with a cultural landscape shaped by rural village life, Islamic scholarship and links to the northern Malay world.',
    highlights: ['Paddy-field traditions', 'Royal and court heritage', 'Village craft culture', 'Northern Malay customs'],
    timeline: [
      { year: '1821', description: 'Kedah was invaded by Siam, beginning a turbulent period in the state’s history.' },
      { year: '1842', description: 'The Kedah Sultanate was restored after years of conflict and exile.' },
      { year: '1909', description: 'Kedah came under British influence after the Anglo-Siamese Treaty.' },
      { year: '1957', description: 'Kedah became part of the independent Federation of Malaya.' }
    ]
  },
  Kelantan: {
    culture:
      'Kelantan is known for deeply rooted Malay traditions, Islamic learning and performing arts such as dikir barat, batik-making, silverwork and traditional shadow play.',
    highlights: ['Dikir barat', 'Kelantan batik and songket', 'Traditional shadow play', 'Strong Malay-Islamic heritage'],
    timeline: [
      { year: '1909', description: 'Kelantan came under British advisory influence after the Anglo-Siamese Treaty.' },
      { year: '1941', description: 'The Japanese invasion of Malaya began at Kota Bharu in Kelantan.' },
      { year: '1948', description: 'Kelantan joined the Federation of Malaya.' },
      { year: '1957', description: 'Kelantan became part of independent Malaya.' }
    ]
  },
  Melaka: {
    culture:
      'Melaka has one of the richest historical layers in Malaysia, blending Malay, Chinese, Indian, Portuguese, Dutch and British influences into a distinctive urban heritage and Peranakan culture.',
    highlights: ['Melaka Sultanate legacy', 'Peranakan heritage', 'Portuguese-Eurasian community', 'Historic trading-port architecture'],
    timeline: [
      { year: 'Around 1400', description: 'Melaka was founded and grew into a major Malay trading sultanate.' },
      { year: '1511', description: 'Melaka was conquered by the Portuguese.' },
      { year: '1641', description: 'Melaka passed to Dutch control.' },
      { year: '1824', description: 'The Anglo-Dutch Treaty placed Melaka under British control.' },
      { year: '2008', description: 'Melaka City was inscribed as a UNESCO World Heritage Site.' }
    ]
  },
  'Negeri Sembilan': {
    culture:
      'Negeri Sembilan is especially known for Minangkabau influence, visible in its rooflines, adat perpatih matrilineal customs and a cultural identity closely tied to clan traditions and ceremonial life.',
    highlights: ['Minangkabau architecture', 'Adat perpatih customs', 'Royal ceremonial culture', 'Traditional Negeri Sembilan cuisine'],
    timeline: [
      { year: '1773', description: 'Raja Melewar became the first Yamtuan Besar of Negeri Sembilan.' },
      { year: '1895', description: 'Negeri Sembilan joined the Federated Malay States under British administration.' },
      { year: '1948', description: 'Negeri Sembilan entered the Federation of Malaya.' },
      { year: '1957', description: 'Negeri Sembilan became part of independent Malaya.' }
    ]
  },
  Pahang: {
    culture:
      'Pahang combines royal traditions, riverine settlements, forest communities and Orang Asli heritage, with cultural practices shaped by both inland and coastal life.',
    highlights: ['Pekan royal heritage', 'Orang Asli communities', 'Songket and weaving traditions', 'River and forest culture'],
    timeline: [
      { year: '1888', description: 'Pahang became a British protectorate.' },
      { year: '1895', description: 'Pahang joined the Federated Malay States.' },
      { year: '1948', description: 'Pahang entered the Federation of Malaya.' },
      { year: '1957', description: 'Pahang became part of independent Malaya.' }
    ]
  },
  Perak: {
    culture:
      'Perak’s heritage reflects royal traditions, former tin-mining wealth and a mix of Malay, Chinese and Indian communities, alongside famous crafts, cave temples and old river towns.',
    highlights: ['Kuala Kangsar royal town', 'Tin-mining heritage', 'Cave temples and old towns', 'Labu sayong craft tradition'],
    timeline: [
      { year: '1874', description: 'The Pangkor Treaty marked the beginning of formal British residential influence in Perak.' },
      { year: '1896', description: 'Perak became part of the Federated Malay States.' },
      { year: '1948', description: 'Perak joined the Federation of Malaya.' },
      { year: '1957', description: 'Perak became part of independent Malaya.' }
    ]
  },
  Perlis: {
    culture:
      'Perlis has a compact but distinctive northern identity shaped by Malay village traditions, close historical ties with Siam and a landscape known for orchards, limestone hills and quiet rural life.',
    highlights: ['Harumanis and orchard culture', 'Northern Malay traditions', 'Thai-influenced heritage', 'Small-state royal history'],
    timeline: [
      { year: '1843', description: 'Perlis emerged as a separate polity under the Syed dynasty.' },
      { year: '1909', description: 'Perlis came under British influence after the Anglo-Siamese Treaty.' },
      { year: '1948', description: 'Perlis joined the Federation of Malaya.' },
      { year: '1957', description: 'Perlis became part of independent Malaya.' }
    ]
  },
  Sabah: {
    culture:
      'Sabah is one of Malaysia’s most diverse cultural regions, home to Kadazan-Dusun, Bajau, Murut and many other communities whose languages, festivals, music and maritime traditions remain central to local identity.',
    highlights: ['Kadazan-Dusun traditions', 'Bajau maritime culture', 'Harvest festival heritage', 'Indigenous musical traditions'],
    timeline: [
      { year: '1881', description: 'North Borneo came under the British North Borneo Chartered Company.' },
      { year: '1946', description: 'North Borneo became a British Crown Colony after the Second World War.' },
      { year: '1963', description: 'Sabah joined the Federation of Malaysia.' },
      { year: '1965', description: 'Sabah remained in Malaysia after Singapore’s separation.' }
    ]
  },
  Sarawak: {
    culture:
      'Sarawak’s culture is shaped by many indigenous communities, especially Iban, Bidayuh and Orang Ulu peoples, with longhouse traditions, beadwork, weaving, music and river-based life remaining deeply important.',
    highlights: ['Longhouse heritage', 'Iban, Bidayuh and Orang Ulu cultures', 'Traditional weaving and beadwork', 'Riverine trading history'],
    timeline: [
      { year: '1841', description: 'James Brooke became Rajah of Sarawak.' },
      { year: '1946', description: 'Sarawak was ceded to Britain and became a Crown Colony.' },
      { year: '1963', description: 'Sarawak joined the Federation of Malaysia.' },
      { year: '1970s', description: 'Modern state development expanded while indigenous identities remained central to Sarawak’s heritage.' }
    ]
  },
  Selangor: {
    culture:
      'Selangor blends old royal institutions with one of Malaysia’s most urban and industrial regions, creating a cultural identity where Malay court heritage coexists with strong multicultural city life.',
    highlights: ['Selangor royal heritage', 'Urban multicultural communities', 'Former tin-mining towns', 'Mosques, temples and historic settlements'],
    timeline: [
      { year: '1875', description: 'A British Resident was appointed in Selangor after the Klang War era.' },
      { year: '1896', description: 'Selangor joined the Federated Malay States.' },
      { year: '1957', description: 'Selangor became part of independent Malaya.' },
      { year: '1974', description: 'Kuala Lumpur was separated from Selangor to become a Federal Territory.' }
    ]
  },
  'Kuala Lumpur': {
    culture:
      'Kuala Lumpur is Malaysia’s most cosmopolitan city, with a cultural identity shaped by early tin-mining roots, migration, trade, religion and the meeting of many communities in the national capital.',
    highlights: ['Historic market and mining roots', 'Multicultural urban life', 'National monuments and museums', 'Street food and modern city culture'],
    timeline: [
      { year: '1857', description: 'Kuala Lumpur began as a tin-mining settlement at the confluence of the Klang and Gombak rivers.' },
      { year: '1896', description: 'Kuala Lumpur became the capital of the Federated Malay States.' },
      { year: '1957', description: 'Malayan independence was proclaimed in Kuala Lumpur.' },
      { year: '1974', description: 'Kuala Lumpur became a Federal Territory.' }
    ]
  },
  Putrajaya: {
    culture:
      'Putrajaya expresses Malaysia’s contemporary civic identity through planned urban design, Islamic-inspired architecture, ceremonial spaces and administrative symbolism rather than long precolonial settlement history.',
    highlights: ['Ceremonial boulevards', 'Modern Islamic-inspired architecture', 'Federal administrative identity', 'Garden-city planning'],
    timeline: [
      { year: '1995', description: 'Development of Putrajaya began as Malaysia’s new federal administrative centre.' },
      { year: '1999', description: 'Federal government ministries started relocating to Putrajaya.' },
      { year: '2001', description: 'Putrajaya became a Federal Territory.' }
    ]
  },
  Labuan: {
    culture:
      'Labuan’s identity is rooted in maritime trade, island life and links with Borneo and Brunei, with Malay, Bruneian-Malay, Chinese and other communities shaping a small but distinctive cultural mix.',
    highlights: ['Maritime and island heritage', 'Bruneian-Malay cultural links', 'Trading-port history', 'War memorial and naval history'],
    timeline: [
      { year: '1846', description: 'Labuan was ceded to Britain and later developed as a strategic port.' },
      { year: '1946', description: 'After the Second World War, Labuan was administered with the British Crown Colony of North Borneo.' },
      { year: '1963', description: 'Labuan became part of Sabah within Malaysia.' },
      { year: '1984', description: 'Labuan became a Federal Territory.' }
    ]
  },
  Terengganu: {
    culture:
      'Terengganu is known for strong Malay coastal traditions, Islamic scholarship, boat-building, brassware, songket weaving and a cultural life closely tied to the South China Sea.',
    highlights: ['Songket weaving', 'Traditional boat-building', 'Coastal Malay culture', 'Islamic heritage and old inscriptions'],
    timeline: [
      { year: '1909', description: 'Terengganu came under British advisory influence after the Anglo-Siamese Treaty.' },
      { year: '1911', description: 'Terengganu promulgated an early written state constitution.' },
      { year: '1948', description: 'Terengganu joined the Federation of Malaya.' },
      { year: '1957', description: 'Terengganu became part of independent Malaya.' }
    ]
  }
}

const singaporeSharedTimeline = [
  { year: '1819', description: 'The British established a trading settlement in Singapore in 1819.' },
  { year: '1826', description: 'Singapore became part of the Straits Settlements together with Penang and Melaka.' },
  {
    year: '1959',
    description: 'Singapore became a self-governing state in 1959, with the PAP forming the first fully elected government.'
  },
  {
    year: '1963',
    description: 'Singapore merged with the Federation of Malaya, Sabah and Sarawak to form Malaysia on 16 September 1963.'
  },
  {
    year: '1965',
    description: 'Singapore separated from Malaysia on 9 August 1965 and became an independent sovereign state.'
  }
]

const curatedCultureHistoryByPlace = {
  Penang: {
    culture:
      'Penang is known for its living multicultural heritage, where Malay, Chinese, Indian, Peranakan and Eurasian influences shape daily life, architecture, festivals and one of Malaysia’s most celebrated street-food traditions.',
    highlights: ['George Town heritage streets', 'Peranakan culture', 'Temple and clan-house traditions', 'Hawker food culture'],
    timeline: [
      { year: '1786', description: 'Francis Light established a British settlement on Penang Island in 1786.' },
      { year: '1826', description: 'Penang became part of the Straits Settlements with Singapore and Melaka.' },
      { year: '1957', description: 'Penang became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Penang remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Johor: {
    culture:
      'Johor’s culture reflects royal heritage, strong Malay traditions and deep links with maritime trade across the Straits of Johor, while its cities also show longstanding Chinese, Indian and Arab influences.',
    highlights: ['Johor royal heritage', 'Zapin dance traditions', 'Traditional Malay cuisine', 'Historic port and trading culture'],
    timeline: [
      {
        year: '1528',
        description: 'The Johor Sultanate emerged after the fall of Melaka, continuing the Malay sultanate tradition in the southern peninsula.'
      },
      {
        year: '1914',
        description: 'Johor accepted a British adviser in 1914, becoming the last Malay state in the peninsula to come under British influence.'
      },
      { year: '1957', description: 'Johor became one of the states of the independent Federation of Malaya in 1957.' },
      { year: '1963', description: 'Johor remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Kedah: {
    culture:
      'Kedah is often associated with old Malay court traditions and paddy-growing heritage, with a cultural landscape shaped by rural village life, Islamic scholarship and links to the northern Malay world.',
    highlights: ['Paddy-field traditions', 'Royal and court heritage', 'Village craft culture', 'Northern Malay customs'],
    timeline: [
      { year: 'Ancient period', description: 'Kedah is one of the oldest Malay states, with a long history as a trading centre.' },
      {
        year: '1909',
        description: 'Under the 1909 Anglo-Siamese Treaty, Kedah came under British protection after Siam transferred its rights over the northern Malay states.'
      },
      { year: '1957', description: 'Kedah became one of the states of the independent Federation of Malaya in 1957.' },
      { year: '1963', description: 'Kedah remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Kelantan: {
    culture:
      'Kelantan is known for deeply rooted Malay traditions, Islamic learning and performing arts such as dikir barat, batik-making, silverwork and traditional shadow play.',
    highlights: ['Dikir barat', 'Kelantan batik and songket', 'Traditional shadow play', 'Strong Malay-Islamic heritage'],
    timeline: [
      { year: 'Early history', description: 'Kelantan developed as a Malay state on the north-eastern coast of the Malay Peninsula.' },
      { year: '1909', description: 'Kelantan came under British protection after the 1909 Anglo-Siamese Treaty.' },
      { year: '1957', description: 'Kelantan became one of the states of the independent Federation of Malaya in 1957.' },
      { year: '1963', description: 'Kelantan remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Melaka: {
    culture:
      'Melaka has one of the richest historical layers in Malaysia, blending Malay, Chinese, Indian, Portuguese, Dutch and British influences into a distinctive urban heritage and Peranakan culture.',
    highlights: ['Melaka Sultanate legacy', 'Peranakan heritage', 'Portuguese-Eurasian community', 'Historic trading-port architecture'],
    timeline: [
      { year: 'Around 1400', description: 'The Melaka Sultanate rose around the 15th century and became a major Malay trading kingdom.' },
      { year: '1511', description: 'Melaka was captured by the Portuguese in 1511.' },
      { year: '1641', description: 'The Dutch took control of Melaka in 1641.' },
      { year: '1824', description: 'Melaka was transferred to British control in 1824 and later became part of the Straits Settlements.' },
      { year: '1957', description: 'Melaka became one of the states of independent Malaya in 1957.' }
    ]
  },
  'Negeri Sembilan': {
    culture:
      'Negeri Sembilan is especially known for Minangkabau influence, visible in its rooflines, adat perpatih matrilineal customs and a cultural identity closely tied to clan traditions and ceremonial life.',
    highlights: ['Minangkabau architecture', 'Adat perpatih customs', 'Royal ceremonial culture', 'Traditional Negeri Sembilan cuisine'],
    timeline: [
      {
        year: '1773',
        description: 'Raja Melewar became the first Yamtuan Besar of Negeri Sembilan in the late 18th century, reflecting the state’s Minangkabau-linked traditions.'
      },
      {
        year: '1895',
        description: 'Negeri Sembilan became one of the Federated Malay States together with Perak, Selangor and Pahang.'
      },
      { year: '1957', description: 'Negeri Sembilan became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Negeri Sembilan remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Pahang: {
    culture:
      'Pahang combines royal traditions, riverine settlements, forest communities and Orang Asli heritage, with cultural practices shaped by both inland and coastal life.',
    highlights: ['Pekan royal heritage', 'Orang Asli communities', 'Songket and weaving traditions', 'River and forest culture'],
    timeline: [
      { year: '1888', description: 'Pahang accepted British protection in 1888.' },
      { year: '1895', description: 'Pahang became one of the Federated Malay States with Perak, Selangor and Negeri Sembilan.' },
      { year: '1957', description: 'Pahang became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Pahang remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Perak: {
    culture:
      'Perak’s heritage reflects royal traditions, former tin-mining wealth and a mix of Malay, Chinese and Indian communities, alongside famous crafts, cave temples and old river towns.',
    highlights: ['Kuala Kangsar royal town', 'Tin-mining heritage', 'Cave temples and old towns', 'Labu sayong craft tradition'],
    timeline: [
      { year: '1874', description: 'The Pangkor Agreement of 1874 introduced the British Resident system in Perak.' },
      { year: '1895', description: 'Perak became one of the Federated Malay States with Selangor, Negeri Sembilan and Pahang.' },
      { year: '1957', description: 'Perak became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Perak remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Perlis: {
    culture:
      'Perlis has a compact but distinctive northern identity shaped by Malay village traditions, close historical ties with Siam and a landscape known for orchards, limestone hills and quiet rural life.',
    highlights: ['Harumanis and orchard culture', 'Northern Malay traditions', 'Thai-influenced heritage', 'Small-state royal history'],
    timeline: [
      { year: '19th century', description: 'Perlis developed as a separate Malay state in the 19th century.' },
      { year: '1909', description: 'Perlis came under British protection after the 1909 Anglo-Siamese Treaty.' },
      { year: '1957', description: 'Perlis became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Perlis remained a state when Malaysia was formed in 1963.' }
    ]
  },
  Sabah: {
    culture:
      'Sabah is one of Malaysia’s most diverse cultural regions, home to Kadazan-Dusun, Bajau, Murut and many other communities whose languages, festivals, music and maritime traditions remain central to local identity.',
    highlights: ['Kadazan-Dusun traditions', 'Bajau maritime culture', 'Harvest festival heritage', 'Indigenous musical traditions'],
    timeline: [
      { year: '1881', description: 'The British North Borneo Company received a royal charter in 1881 and administered North Borneo.' },
      { year: '1946', description: 'After World War II, North Borneo became a British Crown Colony in 1946.' },
      {
        year: '1963',
        description: 'Sabah, together with Sarawak, Singapore and the Federation of Malaya, formed Malaysia on 16 September 1963.'
      },
      { year: '1965', description: 'After Singapore separated from Malaysia in 1965, Sabah remained one of Malaysia’s states.' }
    ]
  },
  Sarawak: {
    culture:
      'Sarawak’s culture is shaped by many indigenous communities, especially Iban, Bidayuh and Orang Ulu peoples, with longhouse traditions, beadwork, weaving, music and river-based life remaining deeply important.',
    highlights: ['Longhouse heritage', 'Iban, Bidayuh and Orang Ulu cultures', 'Traditional weaving and beadwork', 'Riverine trading history'],
    timeline: [
      { year: '1841', description: 'James Brooke became ruler of Sarawak in 1841, beginning the Brooke Raj period.' },
      { year: '1946', description: 'Sarawak became a British Crown Colony in 1946 after the Brooke administration ended.' },
      {
        year: '1963',
        description: 'Sarawak, together with Sabah, Singapore and the Federation of Malaya, formed Malaysia on 16 September 1963.'
      },
      { year: '1965', description: 'After Singapore separated from Malaysia in 1965, Sarawak remained one of Malaysia’s states.' }
    ]
  },
  Selangor: {
    culture:
      'Selangor blends old royal institutions with one of Malaysia’s most urban and industrial regions, creating a cultural identity where Malay court heritage coexists with strong multicultural city life.',
    highlights: ['Selangor royal heritage', 'Urban multicultural communities', 'Former tin-mining towns', 'Mosques, temples and historic settlements'],
    timeline: [
      { year: '1766', description: 'The Selangor Sultanate was established in the 18th century.' },
      { year: '1874', description: 'After the Selangor Civil War, British influence expanded in Selangor in 1874.' },
      { year: '1895', description: 'Selangor became one of the Federated Malay States with Perak, Negeri Sembilan and Pahang.' },
      { year: '1957', description: 'Selangor became one of the states of independent Malaya in 1957.' }
    ]
  },
  'Kuala Lumpur': {
    culture:
      'Kuala Lumpur is Malaysia’s most cosmopolitan city, with a cultural identity shaped by early tin-mining roots, migration, trade, religion and the meeting of many communities in the national capital.',
    highlights: ['Historic market and mining roots', 'Multicultural urban life', 'National monuments and museums', 'Street food and modern city culture'],
    timeline: [
      { year: '1857', description: 'Kuala Lumpur’s origins date to 1857, when Chinese tin miners founded a settlement near Ampang.' },
      { year: '1972', description: 'Kuala Lumpur was designated a municipality in 1972.' },
      { year: '1974', description: 'Kuala Lumpur became Malaysia’s first Federal Territory in 1974.' }
    ]
  },
  Putrajaya: {
    culture:
      'Putrajaya expresses Malaysia’s contemporary civic identity through planned urban design, Islamic-inspired architecture, ceremonial spaces and administrative symbolism rather than long precolonial settlement history.',
    highlights: ['Ceremonial boulevards', 'Modern Islamic-inspired architecture', 'Federal administrative identity', 'Garden-city planning'],
    timeline: [
      { year: '1995', description: 'Putrajaya’s development began in the 1990s as Malaysia’s planned federal administrative centre.' },
      { year: '1999', description: 'The federal government began moving administrative functions to Putrajaya in 1999.' },
      { year: '2001', description: 'Putrajaya was declared Malaysia’s third Federal Territory in 2001.' }
    ]
  },
  Labuan: {
    culture:
      'Labuan’s identity is rooted in maritime trade, island life and links with Borneo and Brunei, with Malay, Bruneian-Malay, Chinese and other communities shaping a small but distinctive cultural mix.',
    highlights: ['Maritime and island heritage', 'Bruneian-Malay cultural links', 'Trading-port history', 'War memorial and naval history'],
    timeline: [
      { year: '1846', description: 'Labuan was ceded to Britain by the Sultan of Brunei in 1846.' },
      { year: '1848', description: 'Labuan became a British Crown Colony in 1848.' },
      { year: '1963', description: 'Labuan became part of Malaysia through Sabah in 1963.' },
      { year: '1984', description: 'Labuan became Malaysia’s second Federal Territory in 1984.' }
    ]
  },
  Terengganu: {
    culture:
      'Terengganu is known for strong Malay coastal traditions, Islamic scholarship, boat-building, brassware, songket weaving and a cultural life closely tied to the South China Sea.',
    highlights: ['Songket weaving', 'Traditional boat-building', 'Coastal Malay culture', 'Islamic heritage and old inscriptions'],
    timeline: [
      { year: '18th century', description: 'The Terengganu Sultanate developed as an important Malay state on the east coast.' },
      { year: '1909', description: 'Terengganu came under British influence after the 1909 Anglo-Siamese Treaty.' },
      { year: '1957', description: 'Terengganu became one of the states of independent Malaya in 1957.' },
      { year: '1963', description: 'Terengganu remained a state when Malaysia was formed in 1963.' }
    ]
  },
  'Central Singapore': {
    culture:
      'Singapore’s heritage reflects a long history of maritime trade, migration and urban multiculturalism, shaped by Malay, Chinese, Indian and Eurasian communities as well as its role as a major regional port.',
    highlights: ['Maritime trading heritage', 'Multicultural city traditions', 'Colonial-era civic districts', 'Hawker food culture'],
    timeline: singaporeSharedTimeline
  },
  'East Singapore': {
    culture:
      'Singapore’s heritage reflects a long history of maritime trade, migration and urban multiculturalism, shaped by Malay, Chinese, Indian and Eurasian communities as well as its role as a major regional port.',
    highlights: ['Maritime trading heritage', 'Multicultural city traditions', 'Colonial-era civic districts', 'Hawker food culture'],
    timeline: singaporeSharedTimeline
  },
  'North-East Singapore': {
    culture:
      'Singapore’s heritage reflects a long history of maritime trade, migration and urban multiculturalism, shaped by Malay, Chinese, Indian and Eurasian communities as well as its role as a major regional port.',
    highlights: ['Maritime trading heritage', 'Multicultural city traditions', 'Colonial-era civic districts', 'Hawker food culture'],
    timeline: singaporeSharedTimeline
  },
  'North Singapore': {
    culture:
      'Singapore’s heritage reflects a long history of maritime trade, migration and urban multiculturalism, shaped by Malay, Chinese, Indian and Eurasian communities as well as its role as a major regional port.',
    highlights: ['Maritime trading heritage', 'Multicultural city traditions', 'Colonial-era civic districts', 'Hawker food culture'],
    timeline: singaporeSharedTimeline
  },
  'West Singapore': {
    culture:
      'Singapore’s heritage reflects a long history of maritime trade, migration and urban multiculturalism, shaped by Malay, Chinese, Indian and Eurasian communities as well as its role as a major regional port.',
    highlights: ['Maritime trading heritage', 'Multicultural city traditions', 'Colonial-era civic districts', 'Hawker food culture'],
    timeline: singaporeSharedTimeline
  }
}

const singaporeRegions = [
  'Central Singapore',
  'East Singapore',
  'North-East Singapore',
  'North Singapore',
  'West Singapore'
]

const pickRandom = (items, usedNames) => {
  const availableItems = items.filter((item) => !usedNames.has(item))
  const randomIndex = Math.floor(Math.random() * availableItems.length)
  const selectedItem = availableItems[randomIndex]
  usedNames.add(selectedItem)
  return selectedItem
}

const getUserInitials = (username = '') => {
  const words = username.trim().split(/\s+/).filter(Boolean)

  if (words.length === 0) {
    return 'U'
  }

  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase()
  }

  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

const getDisplayName = (user) => user?.displayName?.trim() || user?.username || 'User'
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const FEATURED_IMAGE_RETRY_COUNT = 30
const DESTINATION_IMAGE_RETRY_COUNT = 120
const DESTINATION_CONTENT_STORAGE_KEY = 'planngo-destination-content-v5'

const hasDisplayableImage = (item = {}) =>
  Boolean(item?.localImageUrl || item?.imageUrl || item?.originalImageUrl)

const dedupeImageItems = (items = []) => {
  const seenKeys = new Set()

  return items.filter((item) => {
    const imageKey =
      item?.localImageUrl ||
      item?.imageUrl ||
      item?.originalImageUrl ||
      `${item?.displayName || item?.subject || 'item'}-${item?.description || ''}`

    if (!imageKey || seenKeys.has(imageKey)) {
      return false
    }

    seenKeys.add(imageKey)
    return true
  })
}

const normalizeFoodCardKey = (item = {}) =>
  String(item?.displayName || item?.subject || '')
    .toLowerCase()
    .replace(/\bsingapore\b|\bmalaysia\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const dedupeFoodGuideItems = (items = []) => {
  const seenFoodKeys = new Set()

  return dedupeImageItems(items).filter((item) => {
    const foodKey = normalizeFoodCardKey(item)

    if (!foodKey || seenFoodKeys.has(foodKey)) {
      return false
    }

    seenFoodKeys.add(foodKey)
    return true
  })
}

const excludeFoodGuideItems = (items = [], excludedItems = []) => {
  const excludedKeys = new Set(excludedItems.map((item) => normalizeFoodCardKey(item)).filter(Boolean))

  return items.filter((item) => {
    const foodKey = normalizeFoodCardKey(item)
    return foodKey && !excludedKeys.has(foodKey)
  })
}

const getUniqueImageCount = (items = []) => dedupeImageItems(items).filter(hasDisplayableImage).length

const hasCompleteFeaturedImages = (images = []) => {
  const attractions = images.filter((image) => image?.category === 'attraction').length
  const foods = images.filter((image) => image?.category === 'food').length
  return attractions >= 2 && foods >= 2
}

const getExpectedSectionImageCount = (section) => {
  if (section === 'attractions') {
    return 6
  }

  if (section === 'food') {
    return 10
  }

  if (section === 'culture') {
    return 4
  }

  if (section === 'hero') {
    return 1
  }

  return 1
}

const hasCompleteDestinationSection = (section, images = []) =>
  getUniqueImageCount(images) >= getExpectedSectionImageCount(section)

const hasCompleteDestinationPayload = (payload) =>
  !!payload &&
  !!payload.hero &&
  getUniqueImageCount(payload.sections?.attractions || []) >= 6 &&
  getUniqueImageCount(payload.sections?.food || []) >= 10 &&
  getUniqueImageCount(payload.sections?.culture || []) >= 4 &&
  getUniqueImageCount(payload.cultureActivities || []) >= 5

const getDestinationPayloadProgressKey = (payload) =>
  [
    payload?.hero ? '1' : '0',
    getUniqueImageCount(payload?.sections?.attractions || []),
    getUniqueImageCount(payload?.sections?.food || []),
    getUniqueImageCount(payload?.sections?.culture || []),
    getUniqueImageCount(payload?.cultureActivities || [])
  ].join(':')

const isRemoteHttpUrl = (value = '') => /^https?:\/\//i.test(value)

const getResolvedAssetUrl = (assetUrl = '') => {
  if (!assetUrl) {
    return ''
  }

  if (isRemoteHttpUrl(assetUrl)) {
    return assetUrl
  }

  if (assetUrl.startsWith('/')) {
    const absoluteUrl = `${API_BASE_URL}${assetUrl}`

    if (assetUrl.startsWith('/cached-images/')) {
      const separator = absoluteUrl.includes('?') ? '&' : '?'
      return `${absoluteUrl}${separator}imgv=${CACHED_IMAGE_ASSET_REVISION}`
    }

    return absoluteUrl
  }

  return assetUrl
}

const getProxiedImageUrl = (imageUrl) =>
  isRemoteHttpUrl(imageUrl) ? `${API_BASE_URL}/api/image-proxy?url=${encodeURIComponent(imageUrl)}` : ''

const withRetryParam = (src, retryToken) => {
  if (!src || !retryToken) {
    return src
  }

  const separator = src.includes('?') ? '&' : '?'
  return `${src}${separator}retry=${retryToken}`
}

const CachedImage = ({ image, alt, ...props }) => {
  const primarySrc =
    getResolvedAssetUrl(image?.localImageUrl) ||
    getResolvedAssetUrl(image?.imageUrl) ||
    getProxiedImageUrl(image?.originalImageUrl)
  const fallbackSrc =
    getResolvedAssetUrl(image?.imageUrl) ||
    getResolvedAssetUrl(image?.localImageUrl) ||
    getProxiedImageUrl(image?.originalImageUrl) ||
    ''
  const [failedPrimary, setFailedPrimary] = useState('')
  const [retryToken, setRetryToken] = useState(0)

  const resolvedPrimarySrc = withRetryParam(primarySrc, retryToken)
  const resolvedFallbackSrc = withRetryParam(fallbackSrc, retryToken)
  const isUsingFallback = failedPrimary === primarySrc
  const src = isUsingFallback ? resolvedFallbackSrc : resolvedPrimarySrc

  if (!src) {
    return null
  }

  return (
    <img
      {...props}
      src={src}
      alt={alt}
      onError={() => {
        if (!isUsingFallback && primarySrc !== fallbackSrc && fallbackSrc) {
          setFailedPrimary(primarySrc)
          setRetryToken((current) => current + 1)
          return
        }

        if (retryToken < 4) {
          setFailedPrimary('')
          setRetryToken((current) => current + 1)
        }
      }}
    />
  )
}

const buildFeatureTiles = (recommendationImages = []) => {
  const attractions = recommendationImages.filter((image) => image.category === 'attraction')
  const foods = recommendationImages.filter((image) => image.category === 'food')

  return [
    { image: attractions[0], className: 'feature-tile-large' },
    { image: attractions[1], className: '' },
    { image: foods[0], className: 'feature-tile-tall' },
    { image: foods[1], className: '' }
  ]
}

const RecommendationGrid = ({ place, images = [] }) => {
  const tiles = buildFeatureTiles(images)
  const imageSignature = tiles
    .map((tile) => tile.image?.localImageUrl || tile.image?.imageUrl || tile.image?.originalImageUrl || 'missing')
    .join('|')

  return (
    <div className="recommendation-grid">
      {tiles.map((tile, index) =>
        tile.image ? (
          <CachedImage
            key={`${place}-${index}-${imageSignature}-${tile.image._id || tile.image.imageUrl}`}
            image={tile.image}
            alt={tile.image.altText || `${place} recommendation`}
            className={`feature-tile ${tile.className}`.trim()}
            loading="lazy"
          />
        ) : (
          <span
            key={`${place}-placeholder-${index}`}
            className={`feature-placeholder ${tile.className}`.trim()}
            aria-hidden="true"
          />
        )
      )}
    </div>
  )
}

const getDestinationImageTitle = (image, fallbackLabel = 'Featured Spot') => {
  const rawTitle = image?.subject || image?.altText || fallbackLabel
  return rawTitle.replace(/\s+photo$/i, '').trim()
}

const getRecommendedStarsText = (stars = 0) => '★'.repeat(Math.max(0, Math.min(5, Number(stars) || 0)))
const formatHotelRatingValue = (rating) => {
  const numericRating = Number(rating)
  return Number.isFinite(numericRating) ? numericRating.toFixed(1) : 'N/A'
}
const formatHotelReviewCount = (count) => {
  const numericCount = Number(count)
  return Number.isFinite(numericCount) && numericCount > 0 ? `${numericCount.toLocaleString()} reviews` : ''
}

const readStoredDestinationContent = () => {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const storedValue = window.localStorage.getItem(DESTINATION_CONTENT_STORAGE_KEY)

    if (!storedValue) {
      return {}
    }

    const parsedValue = JSON.parse(storedValue)
    return parsedValue && typeof parsedValue === 'object' ? parsedValue : {}
  } catch {
    return {}
  }
}

const destinationTabs = [
  { id: 'home', label: 'Home', section: 'attractions', title: 'Popular Attractions' },
  { id: 'attractions', label: 'Attractions', section: 'attractions', title: 'Popular Attractions' },
  { id: 'food', label: 'Food Guide', section: 'food', title: 'Local Food Guide' },
  { id: 'culture', label: 'Culture & History', section: 'culture', title: 'Culture & History' },
  { id: 'transport', label: 'Transport & Accommodation', section: 'transport', title: 'Transport & Accommodation' },
  { id: 'travel', label: 'Travel Guide', section: 'travel', title: 'Travel Guide' },
  { id: 'flight', label: 'Flight Search', section: 'travel', title: 'Flight Search' }
]

const flightOriginCountryOptions = [
  { value: 'thailand', label: 'Thailand' },
  { value: 'singapore', label: 'Singapore' },
  { value: 'indonesia', label: 'Indonesia' },
  { value: 'vietnam', label: 'Vietnam' },
  { value: 'philippines', label: 'Philippines' },
  { value: 'china', label: 'China' },
  { value: 'japan', label: 'Japan' },
  { value: 'korea', label: 'South Korea' },
  { value: 'india', label: 'India' },
  { value: 'australia', label: 'Australia' }
]

const formatDateInputValue = (date) => {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

const addDaysToDateInputValue = (dateInputValue, daysToAdd) => {
  if (!dateInputValue || !Number.isFinite(daysToAdd)) {
    return ''
  }

  const date = new Date(`${dateInputValue}T00:00:00`)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  date.setDate(date.getDate() + daysToAdd)
  return formatDateInputValue(date)
}

const getTripLengthFromDates = (startDate, endDate) => {
  if (!startDate || !endDate) {
    return null
  }

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return null
  }

  const diffMs = end.getTime() - start.getTime()
  const nights = Math.round(diffMs / 86400000)
  const days = nights + 1

  return { days, nights, label: `${days}D${nights}N` }
}

const getTripLengthLabelFromDays = (daysValue) => {
  const days = Number(daysValue)

  if (!Number.isInteger(days) || days <= 0) {
    return ''
  }

  return `${days}D${Math.max(days - 1, 0)}N`
}

const formatExchangeAmount = (value) => {
  const numericValue = Number(value)

  if (!Number.isFinite(numericValue)) {
    return ''
  }

  return numericValue.toFixed(2).replace(/\.00$/, '').replace(/(\.\d*[1-9])0+$/, '$1')
}

const getNormalizedTravelExchangeRate = (exchangeRate) => {
  if (!exchangeRate) {
    return null
  }

  const rate = Number(exchangeRate.rate)

  if (!Number.isFinite(rate) || rate <= 0) {
    return {
      ...exchangeRate,
      rate: Number.NaN,
      displayRate: ''
    }
  }
  return {
    ...exchangeRate,
    rate,
    displayRate: formatExchangeAmount(rate)
  }
}

const getTravelWeatherTheme = (summary = '') => {
  const normalizedSummary = String(summary).toLowerCase()

  if (normalizedSummary.includes('thunder')) {
    return 'storm'
  }

  if (
    normalizedSummary.includes('rain') ||
    normalizedSummary.includes('drizzle') ||
    normalizedSummary.includes('shower')
  ) {
    return 'rain'
  }

  if (normalizedSummary.includes('cloud')) {
    return 'cloudy'
  }

  if (normalizedSummary.includes('mist') || normalizedSummary.includes('fog') || normalizedSummary.includes('haze')) {
    return 'mist'
  }

  return 'sunny'
}

const getTravelWeatherVideo = (theme) => {
  if (theme === 'rain') {
    return weatherRainVideo
  }

  if (theme === 'storm') {
    return weatherStormVideo
  }

  if (theme === 'cloudy' || theme === 'mist') {
    return weatherCloudyVideo
  }

  if (theme === 'sunny') {
    return weatherSunnyVideo
  }

  return ''
}

const getTravelWeatherIcon = (summary = '') => {
  const theme = getTravelWeatherTheme(summary)

  if (theme === 'rain') {
    return '🌧'
  }

  if (theme === 'storm') {
    return '⛈'
  }

  if (theme === 'cloudy') {
    return '☁'
  }

  if (theme === 'mist') {
    return '🌫'
  }

  return '☀'
}

const getOpenWeatherIconUrl = (iconCode = '') => {
  if (!iconCode) {
    return ''
  }

  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`
}

const formatTravelMetricValue = (value, suffix = '') => {
  if (value === null || value === undefined || value === '') {
    return 'N/A'
  }

  return `${value}${suffix}`
}

const formatTravelWind = (speed, direction) => {
  if (!Number.isFinite(speed)) {
    return 'N/A'
  }

  const roundedSpeed = Number(speed.toFixed(1))
  return direction ? `${roundedSpeed} m/s ${direction}` : `${roundedSpeed} m/s`
}

const getTravelWeatherLocationLabel = (location = '', place = '') => {
  if (!location) {
    return ''
  }

  const countryCode = singaporeDestinationPlaces.has(place) ? 'SG' : 'MY'
  return `${location}, ${countryCode}`
}

const buildTravelWeatherChart = (hourlyEntries = []) => {
  const validEntries = hourlyEntries.filter((entry) => Number.isFinite(entry.temperatureC))

  if (!validEntries.length) {
    return null
  }

  const temperatures = validEntries.map((entry) => entry.temperatureC)
  const minTemp = Math.min(...temperatures)
  const maxTemp = Math.max(...temperatures)
  const tempRange = Math.max(maxTemp - minTemp, 1)
  const chartWidth = Math.max((validEntries.length - 1) * 72, 1)
  const chartHeight = 120
  const topPadding = 12
  const bottomPadding = 12
  const usableHeight = chartHeight - topPadding - bottomPadding

  const points = validEntries.map((entry, index) => {
    const x = validEntries.length === 1 ? chartWidth / 2 : (index / (validEntries.length - 1)) * chartWidth
    const normalized = (entry.temperatureC - minTemp) / tempRange
    const y = topPadding + usableHeight - normalized * usableHeight

    return {
      x,
      y,
      temperatureC: entry.temperatureC
    }
  })

  const polylinePoints = points.map((point) => `${point.x},${point.y}`).join(' ')
  const areaPoints = [
    `0,${chartHeight}`,
    ...points.map((point) => `${point.x},${point.y}`),
    `${chartWidth},${chartHeight}`
  ].join(' ')

  return {
    chartWidth,
    chartHeight,
    polylinePoints,
    areaPoints,
    points
  }
}

function App() {
  const [scrollProgress, setScrollProgress] = useState(0)
  const [authMode, setAuthMode] = useState(null)
  const [selectedCountry, setSelectedCountry] = useState('')
  const [selectedState, setSelectedState] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isSignupPasswordVisible, setIsSignupPasswordVisible] = useState(false)
  const [isSignupConfirmPasswordVisible, setIsSignupConfirmPasswordVisible] = useState(false)
  const [loginUsername, setLoginUsername] = useState('')
  const [passwordValue, setPasswordValue] = useState('')
  const [signupUsername, setSignupUsername] = useState('')
  const [signupEmail, setSignupEmail] = useState('')
  const [signupPhoneNumber, setSignupPhoneNumber] = useState('')
  const [signupPasswordValue, setSignupPasswordValue] = useState('')
  const [signupConfirmPasswordValue, setSignupConfirmPasswordValue] = useState('')
  const [signupOtp, setSignupOtp] = useState('')
  const [signupStep, setSignupStep] = useState('details')
  const [authMessage, setAuthMessage] = useState('')
  const [authMessageType, setAuthMessageType] = useState('')
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false)
  const [isGoogleReady, setIsGoogleReady] = useState(false)
  const [googleTokenClient, setGoogleTokenClient] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  const [isFaqOpen, setIsFaqOpen] = useState(false)
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false)
  const [isTermsOpen, setIsTermsOpen] = useState(false)
  const [featuredImagesByPlace, setFeaturedImagesByPlace] = useState({})
  const [featuredImagesRevisionByPlace, setFeaturedImagesRevisionByPlace] = useState({})
  const [selectedDestinationPlace, setSelectedDestinationPlace] = useState('')
  const [activeDestinationTab, setActiveDestinationTab] = useState('home')
  const [pendingDestinationPlace, setPendingDestinationPlace] = useState('')
  const [destinationContentByPlace, setDestinationContentByPlace] = useState(() => readStoredDestinationContent())
  const [destinationContentRevisionByPlace, setDestinationContentRevisionByPlace] = useState({})
  const [isDestinationLoading, setIsDestinationLoading] = useState(false)
  const [destinationError, setDestinationError] = useState('')
  const [homeAttractionsIndex, setHomeAttractionsIndex] = useState(0)
  const [homeFoodIndex, setHomeFoodIndex] = useState(0)
  const [travelStartDate, setTravelStartDate] = useState('')
  const [travelEndDate, setTravelEndDate] = useState('')
  const [tripLengthDays, setTripLengthDays] = useState('')
  const [travelPlan, setTravelPlan] = useState(null)
  const [isTravelPlanLoading, setIsTravelPlanLoading] = useState(false)
  const [travelPlanError, setTravelPlanError] = useState('')
  const [travelPlanPrompt, setTravelPlanPrompt] = useState('')
  const [selectedTravelPlanDayIndex, setSelectedTravelPlanDayIndex] = useState(0)
  const [isSavingFavoritePlan, setIsSavingFavoritePlan] = useState(false)
  const [favoritePlanActionMessage, setFavoritePlanActionMessage] = useState('')
  const [savedFavoritePlanId, setSavedFavoritePlanId] = useState('')
  const [isFavoritePlansOpen, setIsFavoritePlansOpen] = useState(false)
  const [isTravelChecklistOpen, setIsTravelChecklistOpen] = useState(false)
  const [checklistItems, setChecklistItems] = useState([])
  const [checklistTips, setChecklistTips] = useState([])
  const [checklistTipsExpiresAt, setChecklistTipsExpiresAt] = useState('')
  const [checklistTipsSource, setChecklistTipsSource] = useState('')
  const [isChecklistLoading, setIsChecklistLoading] = useState(false)
  const [isChecklistSaving, setIsChecklistSaving] = useState(false)
  const [isChecklistTipsRefreshing, setIsChecklistTipsRefreshing] = useState(false)
  const [checklistError, setChecklistError] = useState('')
  const [checklistMessage, setChecklistMessage] = useState('')
  const [newChecklistLabel, setNewChecklistLabel] = useState('')
  const [editingChecklistId, setEditingChecklistId] = useState('')
  const [editingChecklistLabel, setEditingChecklistLabel] = useState('')
  const [favoriteTravelPlans, setFavoriteTravelPlans] = useState([])
  const [isFavoritePlansLoading, setIsFavoritePlansLoading] = useState(false)
  const [favoritePlansError, setFavoritePlansError] = useState('')
  const [selectedFavoritePlan, setSelectedFavoritePlan] = useState(null)
  const [selectedFavoritePlanDayIndex, setSelectedFavoritePlanDayIndex] = useState(0)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [settingsUsername, setSettingsUsername] = useState('')
  const [settingsPhoneNumber, setSettingsPhoneNumber] = useState('')
  const [settingsNewPassword, setSettingsNewPassword] = useState('')
  const [settingsConfirmPassword, setSettingsConfirmPassword] = useState('')
  const [settingsOtp, setSettingsOtp] = useState('')
  const [settingsMessage, setSettingsMessage] = useState('')
  const [settingsMessageType, setSettingsMessageType] = useState('')
  const [isSettingsSubmitting, setIsSettingsSubmitting] = useState(false)
  const [isPasswordOtpSent, setIsPasswordOtpSent] = useState(false)
  const [isReportProblemOpen, setIsReportProblemOpen] = useState(false)
  const [reportCategory, setReportCategory] = useState('')
  const [reportOtherCategory, setReportOtherCategory] = useState('')
  const [reportDescription, setReportDescription] = useState('')
  const [reportContactEmail, setReportContactEmail] = useState('')
  const [reportAttachment, setReportAttachment] = useState(null)
  const [reportMessage, setReportMessage] = useState('')
  const [reportMessageType, setReportMessageType] = useState('')
  const [isReportSubmitting, setIsReportSubmitting] = useState(false)
  const [travelInsights, setTravelInsights] = useState(null)
  const [isTravelInsightsLoading, setIsTravelInsightsLoading] = useState(false)
  const [travelInsightsError, setTravelInsightsError] = useState('')
  const [transportEstimates, setTransportEstimates] = useState(null)
  const [isTransportLoading, setIsTransportLoading] = useState(false)
  const [transportError, setTransportError] = useState('')
  const [transportOriginId, setTransportOriginId] = useState('')
  const [transportDestinationId, setTransportDestinationId] = useState('')
  const [transportQuoteCacheByRoute, setTransportQuoteCacheByRoute] = useState(() => readStoredTransportQuoteCache())
  const [flightFromCountry, setFlightFromCountry] = useState('thailand')
  const [flightStartDate, setFlightStartDate] = useState('')
  const [flightEndDate, setFlightEndDate] = useState('')
  const [flightSearchResults, setFlightSearchResults] = useState(null)
  const [isFlightLoading, setIsFlightLoading] = useState(false)
  const [flightError, setFlightError] = useState('')
  const [selectedTravelForecastIndex, setSelectedTravelForecastIndex] = useState(0)
  const [travelBaseCurrency, setTravelBaseCurrency] = useState('SGD')
  const [travelBaseAmount, setTravelBaseAmount] = useState('1')
  const [travelTargetAmount, setTravelTargetAmount] = useState('')
  const [brokenAvatarUrl, setBrokenAvatarUrl] = useState('')
  const profileMenuRef = useRef(null)
  const showcaseDragRef = useRef({})
  const foodTopTrackRef = useRef(null)
  const cultureHeritageDragRef = useRef(null)
  const destinationContentRef = useRef(destinationContentByPlace)
  const selectedDestinationContent = selectedDestinationPlace ? destinationContentByPlace[selectedDestinationPlace] : null
  const destinationContentReady = hasCompleteDestinationPayload(selectedDestinationContent)
  const selectedDestinationRevision = selectedDestinationPlace ? destinationContentRevisionByPlace[selectedDestinationPlace] || 0 : 0
  const transportQuoteCacheKey = `${selectedDestinationPlace}::${transportOriginId || transportEstimates?.selectedTransportOriginId || ''}::${transportDestinationId || transportEstimates?.selectedTransportDestinationId || ''}`
  const visibleTransportEstimates = Array.isArray(transportEstimates?.estimates)
    ? transportEstimates.estimates.filter((route) => route?.source === 'TaxiScrape API')
    : []
  const cachedTransportEstimates = Array.isArray(transportQuoteCacheByRoute?.[transportQuoteCacheKey])
    ? transportQuoteCacheByRoute[transportQuoteCacheKey]
    : []
  const displayedTransportEstimates = visibleTransportEstimates.length ? visibleTransportEstimates : cachedTransportEstimates
  const isShowingCachedTransportEstimates = !visibleTransportEstimates.length && cachedTransportEstimates.length > 0
  const effectiveTransportOriginId = transportOriginId || transportEstimates?.selectedTransportOriginId || ''
  const effectiveTransportDestinationId = transportDestinationId || transportEstimates?.selectedTransportDestinationId || ''
  const isSameTransportSelection =
    Boolean(effectiveTransportOriginId) &&
    Boolean(effectiveTransportDestinationId) &&
    effectiveTransportOriginId === effectiveTransportDestinationId
  const groupedTransportLocations = useMemo(() => {
    const locations = Array.isArray(transportEstimates?.transportLocations) ? transportEstimates.transportLocations : []
    const groups = []
    const seenCategories = new Map()

    locations.forEach((location) => {
      const category = location?.category || 'Places'

      if (!seenCategories.has(category)) {
        const nextGroup = { category, options: [] }
        seenCategories.set(category, nextGroup)
        groups.push(nextGroup)
      }

      seenCategories.get(category).options.push(location)
    })

    return groups
  }, [transportEstimates])
  const defaultTravelExchangePair = useMemo(
    () => getDefaultTravelExchangePair(selectedDestinationPlace),
    [selectedDestinationPlace]
  )
  const effectiveTravelBaseCurrency =
    travelInsights?.place === selectedDestinationPlace ? travelBaseCurrency : defaultTravelExchangePair.baseCurrency
  const effectiveTravelTargetCurrency = defaultTravelExchangePair.targetCurrency
  const showAuthMessage = useCallback((message, type) => {
    setAuthMessage(message)
    setAuthMessageType(type)
  }, [])

  useEffect(() => {
    const token = readStoredAuthToken()

    if (!token || isTokenExpired(token)) {
      if (token) {
        expireAuthSession()
      }
      return undefined
    }

    let cancelled = false

    const restoreSession = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/auth/me`)
        const result = await readApiResponse(response, 'Failed to restore session')

        if (!response.ok) {
          throw new Error(result.message || 'Failed to restore session')
        }

        if (!cancelled && result.user) {
          setCurrentUser(result.user)
        }
      } catch {
        if (!cancelled) {
          expireAuthSession()
        }
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  const handleSessionExpired = useCallback(() => {
    setCurrentUser(null)
    setSelectedDestinationPlace('')
    setPendingDestinationPlace('')
    setIsProfileMenuOpen(false)
    setIsLogoutConfirmOpen(false)
    setIsFavoritePlansOpen(false)
    setIsTravelChecklistOpen(false)
    setIsReportProblemOpen(false)
    setIsSettingsOpen(false)
    setFavoriteTravelPlans([])
    setChecklistItems([])
    setChecklistTips([])
    setSelectedFavoritePlan(null)
    setSavedFavoritePlanId('')
    setFavoritePlanActionMessage('')
    setAuthMode('login')
    showAuthMessage('Your session has expired. Please log in again.', 'error')
  }, [showAuthMessage])

  useEffect(() => {
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [handleSessionExpired])

  useEffect(() => {
    if (!currentUser) {
      return undefined
    }

    const token = readStoredAuthToken()

    if (!token) {
      handleSessionExpired()
      return undefined
    }

    const expiresAt = getTokenExpiryMs(token)

    if (!expiresAt) {
      return undefined
    }

    const remainingMs = expiresAt - Date.now()

    if (remainingMs <= 0) {
      expireAuthSession()
      return undefined
    }

    const timerId = window.setTimeout(() => {
      expireAuthSession()
    }, remainingMs)

    return () => window.clearTimeout(timerId)
  }, [currentUser, handleSessionExpired])

  const handleGoogleLoginResponse = useCallback(
    async (accessToken) => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken })
        })
        const result = await readApiResponse(response, 'Google login failed')

        if (!response.ok) {
          throw new Error(result.message || 'Google login failed')
        }

        applyAuthSession(result, setCurrentUser)
        if (pendingDestinationPlace) {
          setSelectedDestinationPlace(pendingDestinationPlace)
          setActiveDestinationTab('home')
          setDestinationError('')
          setPendingDestinationPlace('')
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
        setIsProfileMenuOpen(false)
        setIsLogoutConfirmOpen(false)
        showAuthMessage(`Welcome, ${getDisplayName(result.user)}!`, 'success')
        setAuthMode(null)
      } catch (error) {
        showAuthMessage(getAuthErrorMessage(error), 'error')
      } finally {
        setIsAuthSubmitting(false)
      }
    },
    [pendingDestinationPlace, showAuthMessage]
  )

  const featuredPlaces = useMemo(() => {
    const usedNames = new Set()

    return [
      pickRandom(malaysiaStates, usedNames),
      pickRandom(singaporeRegions, usedNames),
      pickRandom(malaysiaStates, usedNames),
      pickRandom(singaporeRegions, usedNames)
    ]
  }, [])

  const recommendationPlaces = useMemo(() => {
    if (selectedState) {
      return [selectedState]
    }

    if (selectedCountry === 'malaysia') {
      return malaysiaStates
    }

    if (selectedCountry === 'singapore') {
      return singaporeRegions
    }

    return featuredPlaces
  }, [featuredPlaces, selectedCountry, selectedState])

  const recommendationTitle =
    selectedState
      ? `${selectedState} Attractions`
      : selectedCountry === 'malaysia'
      ? 'Malaysia Attractions'
      : selectedCountry === 'singapore'
        ? 'Singapore Attractions'
        : 'Featured Recommendations'

  useEffect(() => {
    const abortController = new AbortController()

    const loadFeaturedImages = async () => {
      const loadedEntries = []

      for (const place of recommendationPlaces) {
        try {
          let latestImages = []

          for (let attempt = 0; attempt < FEATURED_IMAGE_RETRY_COUNT; attempt += 1) {
            const response = await fetch(
              `${API_BASE_URL}/api/home/recommendations?place=${encodeURIComponent(place)}`,
              { signal: abortController.signal }
            )
            const result = await readApiResponse(response, `Failed to load featured images for ${place}`)

            if (!response.ok) {
              throw new Error(result.message || `Failed to load featured images for ${place}`)
            }

            latestImages = result.images || []
            setFeaturedImagesByPlace((previous) => ({
              ...previous,
              [place]: latestImages
            }))
            setFeaturedImagesRevisionByPlace((previous) => ({
              ...previous,
              [place]: (previous[place] || 0) + 1
            }))

            if (hasCompleteFeaturedImages(latestImages) || attempt === FEATURED_IMAGE_RETRY_COUNT - 1) {
              break
            }

            await wait(1500)
          }

          loadedEntries.push([place, latestImages])
        } catch (error) {
          if (error.name === 'AbortError') {
            return
          }

          loadedEntries.push([place, []])
          setFeaturedImagesByPlace((previous) => ({
            ...previous,
            [place]: []
          }))
          setFeaturedImagesRevisionByPlace((previous) => ({
            ...previous,
            [place]: (previous[place] || 0) + 1
          }))
        }
      }

      setFeaturedImagesByPlace((previous) => ({
        ...previous,
        ...Object.fromEntries(loadedEntries)
      }))
    }

    loadFeaturedImages()

    return () => {
      abortController.abort()
    }
  }, [recommendationPlaces])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const storedRevision = window.localStorage.getItem(DESTINATION_CONTENT_REVISION_KEY)

    if (storedRevision !== CACHED_IMAGE_ASSET_REVISION) {
      window.localStorage.removeItem(DESTINATION_CONTENT_STORAGE_KEY)
      window.localStorage.setItem(DESTINATION_CONTENT_REVISION_KEY, CACHED_IMAGE_ASSET_REVISION)
      setDestinationContentByPlace({})
      setDestinationContentRevisionByPlace({})
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(DESTINATION_CONTENT_STORAGE_KEY, JSON.stringify(destinationContentByPlace))
  }, [destinationContentByPlace])

  useEffect(() => {
    destinationContentRef.current = destinationContentByPlace
  }, [destinationContentByPlace])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(TRANSPORT_QUOTE_CACHE_STORAGE_KEY, JSON.stringify(transportQuoteCacheByRoute))
  }, [transportQuoteCacheByRoute])

  useEffect(() => {
    setTransportOriginId('')
    setTransportDestinationId('')
    setTravelStartDate('')
    setTravelEndDate('')
    setTripLengthDays('')
    setTravelPlan(null)
    setTravelPlanError('')
    setTravelPlanPrompt('')
    setSelectedTravelPlanDayIndex(0)
  }, [selectedDestinationPlace])

  useEffect(() => {
    if (!selectedDestinationPlace || !currentUser) {
      return
    }

    const abortController = new AbortController()

    const loadDestinationContent = async () => {
      setIsDestinationLoading(true)
      setDestinationError('')

      try {
        let latestResult = null
        let lastProgressKey = ''
        let stagnantAttempts = 0

        for (let attempt = 0; attempt < DESTINATION_IMAGE_RETRY_COUNT; attempt += 1) {
          const response = await apiFetch(
            `${API_BASE_URL}/api/destination/content?place=${encodeURIComponent(selectedDestinationPlace)}`,
            { signal: abortController.signal }
          )
          const result = await readApiResponse(response, `Failed to load destination page for ${selectedDestinationPlace}`)

          if (!response.ok) {
            throw new Error(result.message || `Failed to load destination page for ${selectedDestinationPlace}`)
          }

          latestResult = result
          setDestinationContentByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: result
          }))
          setDestinationContentRevisionByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: (previous[selectedDestinationPlace] || 0) + 1
          }))

          const progressKey = getDestinationPayloadProgressKey(result)

          if (progressKey === lastProgressKey) {
            stagnantAttempts += 1
          } else {
            stagnantAttempts = 0
            lastProgressKey = progressKey
          }

          if (
            hasCompleteDestinationPayload(result) ||
            stagnantAttempts >= 2 ||
            attempt === DESTINATION_IMAGE_RETRY_COUNT - 1
          ) {
            break
          }

          await wait(1500)
        }

        if (!latestResult) {
          setDestinationContentByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: {
              hero: null,
              sections: {},
              cultureActivities: [],
              cultureActivitiesIntro: ''
            }
          }))
          setDestinationContentRevisionByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: (previous[selectedDestinationPlace] || 0) + 1
          }))
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setDestinationError(error.message || 'Failed to load destination page.')
      } finally {
        setIsDestinationLoading(false)
      }
    }

    loadDestinationContent()

    return () => {
      abortController.abort()
    }
  }, [selectedDestinationPlace, currentUser])

  useEffect(() => {
    const currentDestinationContent = selectedDestinationPlace ? destinationContentRef.current[selectedDestinationPlace] : null
    const currentDestinationMeta = destinationTabs.find((tab) => tab.id === activeDestinationTab) || destinationTabs[0]

    if (
      !selectedDestinationPlace ||
      !currentUser ||
      !currentDestinationContent ||
      activeDestinationTab === 'home' ||
      activeDestinationTab === 'transport' ||
      activeDestinationTab === 'travel' ||
      activeDestinationTab === 'flight'
    ) {
      return
    }

    const section = currentDestinationMeta.section
    const currentSectionImages = currentDestinationContent.sections?.[section] || []
    const missingCultureActivities =
      section === 'culture' && getUniqueImageCount(currentDestinationContent.cultureActivities || []) < 5

    if (!section || (hasCompleteDestinationSection(section, currentSectionImages) && !missingCultureActivities)) {
      return
    }

    const abortController = new AbortController()

    const loadDestinationSection = async () => {
      setIsDestinationLoading(true)
      setDestinationError('')

      try {
        let latestImages = currentSectionImages
        let lastProgressKey = `${getUniqueImageCount(currentSectionImages)}:${getUniqueImageCount(
          currentDestinationContent.cultureActivities || []
        )}`
        let stagnantAttempts = 0

        for (let attempt = 0; attempt < DESTINATION_IMAGE_RETRY_COUNT; attempt += 1) {
          const response = await apiFetch(
            `${API_BASE_URL}/api/destination/section?place=${encodeURIComponent(selectedDestinationPlace)}&section=${encodeURIComponent(section)}`,
            { signal: abortController.signal }
          )
          const result = await readApiResponse(response, `Failed to load ${currentDestinationMeta.title} for ${selectedDestinationPlace}`)

          if (!response.ok) {
            throw new Error(result.message || `Failed to load ${currentDestinationMeta.title} for ${selectedDestinationPlace}`)
          }

          latestImages = result.images || []
          setDestinationContentByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: {
              ...previous[selectedDestinationPlace],
              cultureActivities:
                section === 'culture' && Array.isArray(result.cultureActivities)
                  ? result.cultureActivities
                  : previous[selectedDestinationPlace]?.cultureActivities || [],
              cultureActivitiesIntro:
                section === 'culture' && typeof result.cultureActivitiesIntro === 'string'
                  ? result.cultureActivitiesIntro
                  : previous[selectedDestinationPlace]?.cultureActivitiesIntro || '',
              sections: {
                ...previous[selectedDestinationPlace].sections,
                [section]: latestImages
              }
            }
          }))
          setDestinationContentRevisionByPlace((previous) => ({
            ...previous,
            [selectedDestinationPlace]: (previous[selectedDestinationPlace] || 0) + 1
          }))

          const latestCultureActivities =
            section === 'culture' && Array.isArray(result.cultureActivities)
              ? result.cultureActivities
              : currentDestinationContent.cultureActivities || []
          const progressKey = `${getUniqueImageCount(latestImages)}:${getUniqueImageCount(latestCultureActivities)}`

          if (progressKey === lastProgressKey) {
            stagnantAttempts += 1
          } else {
            stagnantAttempts = 0
            lastProgressKey = progressKey
          }

          const sectionComplete = hasCompleteDestinationSection(section, latestImages)
          const cultureActivitiesComplete = section !== 'culture' || getUniqueImageCount(latestCultureActivities) >= 5

          if (
            (sectionComplete && cultureActivitiesComplete) ||
            stagnantAttempts >= 2 ||
            attempt === DESTINATION_IMAGE_RETRY_COUNT - 1
          ) {
            break
          }

          await wait(1500)
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setDestinationError(error.message || 'Failed to load destination section.')
      } finally {
        setIsDestinationLoading(false)
      }
    }

    loadDestinationSection()

    return () => {
      abortController.abort()
    }
  }, [activeDestinationTab, currentUser, selectedDestinationPlace])

  useEffect(() => {
    if (!selectedDestinationPlace || !currentUser || activeDestinationTab !== 'travel') {
      return
    }

    const abortController = new AbortController()

    const loadTravelInsights = async () => {
      setIsTravelInsightsLoading(true)
      setTravelInsightsError('')

      try {
        const searchParams = new URLSearchParams({
          place: selectedDestinationPlace
        })

        if (effectiveTravelBaseCurrency) {
          searchParams.set('baseCurrency', effectiveTravelBaseCurrency)
        }

        if (effectiveTravelTargetCurrency) {
          searchParams.set('targetCurrency', effectiveTravelTargetCurrency)
        }

        if (travelStartDate) {
          searchParams.set('startDate', travelStartDate)
        }

        if (travelEndDate) {
          searchParams.set('endDate', travelEndDate)
        }

        const response = await apiFetch(`${API_BASE_URL}/api/travel/insights?${searchParams.toString()}`, {
          signal: abortController.signal
        })
        const result = await readApiResponse(response, `Failed to load travel insights for ${selectedDestinationPlace}`)

        if (!response.ok) {
          throw new Error(result.message || `Failed to load travel insights for ${selectedDestinationPlace}`)
        }

        setTravelInsights(result)
        setSelectedTravelForecastIndex(0)
        if (result?.exchangeRate?.baseCurrency) {
          setTravelBaseCurrency(result.exchangeRate.baseCurrency)
        }

        const normalizedExchangeRate = getNormalizedTravelExchangeRate(result?.exchangeRate)
        const rate = Number(normalizedExchangeRate?.rate)
        if (Number.isFinite(rate) && rate > 0) {
          setTravelBaseAmount('1')
          setTravelTargetAmount(formatExchangeAmount(rate))
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setTravelInsightsError(error.message || 'Failed to load travel insights.')
      } finally {
        setIsTravelInsightsLoading(false)
      }
    }

    loadTravelInsights()

    return () => {
      abortController.abort()
    }
  }, [
    activeDestinationTab,
    currentUser,
    effectiveTravelBaseCurrency,
    effectiveTravelTargetCurrency,
    selectedDestinationPlace,
    travelBaseCurrency,
    travelEndDate,
    travelStartDate
  ])

  useEffect(() => {
    if (!selectedDestinationPlace || !currentUser || activeDestinationTab !== 'transport') {
      return
    }

    const abortController = new AbortController()

    const loadTransportEstimates = async () => {
      setIsTransportLoading(true)
      setTransportError('')

      try {
        const transportQuery = new URLSearchParams({
          place: selectedDestinationPlace
        })

        if (transportOriginId) {
          transportQuery.set('originId', transportOriginId)
        }

        if (transportDestinationId) {
          transportQuery.set('destinationId', transportDestinationId)
        }

        const response = await fetch(
          `${API_BASE_URL}/api/transport/estimates?${transportQuery.toString()}`,
          { signal: abortController.signal }
        )
        const result = await readApiResponse(response, `Failed to load transport estimates for ${selectedDestinationPlace}`)

        if (!response.ok) {
          throw new Error(result.message || `Failed to load transport estimates for ${selectedDestinationPlace}`)
        }

        setTransportEstimates(result)

        const nextVisibleTransportEstimates = Array.isArray(result.estimates)
          ? result.estimates.filter((route) => route?.source === 'TaxiScrape API')
          : []
        const nextTransportQuoteCacheKey = `${selectedDestinationPlace}::${transportOriginId || result.selectedTransportOriginId || ''}::${transportDestinationId || result.selectedTransportDestinationId || ''}`

        if (nextVisibleTransportEstimates.length) {
          setTransportQuoteCacheByRoute((previous) => ({
            ...previous,
            [nextTransportQuoteCacheKey]: nextVisibleTransportEstimates
          }))
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setTransportError(error.message || 'Failed to load transport estimates.')
      } finally {
        setIsTransportLoading(false)
      }
    }

    loadTransportEstimates()

    return () => {
      abortController.abort()
    }
  }, [activeDestinationTab, currentUser, selectedDestinationPlace, transportDestinationId, transportOriginId])

  const handleTripLengthDaysChange = (nextValue) => {
    const numericOnlyValue = nextValue.replace(/[^\d]/g, '')

    setTravelPlan(null)
    setTravelPlanError('')
    setSelectedTravelPlanDayIndex(0)
    setTripLengthDays(numericOnlyValue)

    if (!travelStartDate) {
      setTravelPlanPrompt(
        numericOnlyValue
          ? 'Pick your FROM date and I will auto-fill the TO date for you.'
          : 'Choose your dates and let AI sketch a fun itinerary for you.'
      )
      return
    }

    const days = Number(numericOnlyValue)

    if (!Number.isInteger(days) || days <= 0) {
      setTravelEndDate('')
      setTravelPlanPrompt('')
      return
    }

    setTravelEndDate(addDaysToDateInputValue(travelStartDate, Math.max(days - 1, 0)))
    setTravelPlanPrompt('')
  }

  const handleGenerateTravelPlan = async () => {
    if (!canGenerateTravelPlan) {
      setTravelPlanError('Choose both your start and end dates first, then tap AI Generate Plan.')
      return
    }

    setIsTravelPlanLoading(true)
    setTravelPlanError('')
    setTravelPlanPrompt('')

    try {
      const searchParams = new URLSearchParams({
        place: selectedDestinationPlace,
        startDate: travelStartDate,
        endDate: travelEndDate
      })

      if (activeTravelDurationLabel) {
        searchParams.set('durationLabel', activeTravelDurationLabel)
      }

      const response = await fetch(`${API_BASE_URL}/api/travel/plan?${searchParams.toString()}`)
      const result = await readApiResponse(response, `Failed to generate travel plan for ${selectedDestinationPlace}`)

      if (!response.ok) {
        throw new Error(result.message || `Failed to generate travel plan for ${selectedDestinationPlace}`)
      }

      setTravelPlan(result)
      setSelectedTravelPlanDayIndex(0)
      setSavedFavoritePlanId('')
      setFavoritePlanActionMessage('')
    } catch (error) {
      setTravelPlanError(error.message || 'Failed to generate travel plan.')
    } finally {
      setIsTravelPlanLoading(false)
    }
  }

  const handleTravelPlanDayChange = (direction) => {
    if (!displayedTravelPlanDays.length) {
      return
    }

    setSelectedTravelPlanDayIndex((currentIndex) => {
      const nextIndex = currentIndex + direction

      if (nextIndex < 0) {
        return displayedTravelPlanDays.length - 1
      }

      if (nextIndex >= displayedTravelPlanDays.length) {
        return 0
      }

      return nextIndex
    })
  }

  const buildTravelPlanFavoriteKey = (place, startDate, endDate) => `${place}::${startDate}::${endDate}`

  const loadFavoriteTravelPlans = async () => {
    if (!currentUser?.id) {
      setFavoriteTravelPlans([])
      return
    }

    setIsFavoritePlansLoading(true)
    setFavoritePlansError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/favorites`)
      const result = await readApiResponse(response, 'Failed to load favorite travel plans')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to load favorite travel plans')
      }

      setFavoriteTravelPlans(Array.isArray(result.favorites) ? result.favorites : [])
    } catch (error) {
      setFavoritePlansError(error.message || 'Failed to load favorite travel plans.')
      setFavoriteTravelPlans([])
    } finally {
      setIsFavoritePlansLoading(false)
    }
  }

  const handleOpenFavoritePlans = () => {
    setIsProfileMenuOpen(false)
    setIsTravelChecklistOpen(false)
    setSelectedFavoritePlan(null)
    setSelectedFavoritePlanDayIndex(0)
    setIsFavoritePlansOpen(true)
    loadFavoriteTravelPlans()
  }

  const handleCloseFavoritePlans = () => {
    setIsFavoritePlansOpen(false)
    setSelectedFavoritePlan(null)
    setSelectedFavoritePlanDayIndex(0)
    setFavoritePlansError('')
  }

  const loadTravelChecklist = async () => {
    if (!currentUser?.id) {
      setChecklistItems([])
      setChecklistTips([])
      return
    }

    setIsChecklistLoading(true)
    setChecklistError('')
    setChecklistMessage('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist`)
      const result = await readApiResponse(response, 'Failed to load travel checklist')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to load travel checklist')
      }

      setChecklistItems(Array.isArray(result.items) ? result.items : [])
      setChecklistTips(Array.isArray(result.tips) ? result.tips : [])
      setChecklistTipsExpiresAt(result.tipsExpiresAt || '')
      setChecklistTipsSource(result.tipsSource || '')
    } catch (error) {
      setChecklistError(error.message || 'Failed to load travel checklist.')
      setChecklistItems([])
      setChecklistTips([])
    } finally {
      setIsChecklistLoading(false)
    }
  }

  const handleOpenTravelChecklist = () => {
    setIsProfileMenuOpen(false)

    if (!currentUser) {
      setAuthMode('login')
      showAuthMessage('Please log in to use your travel checklist.', 'error')
      return
    }
    setIsFavoritePlansOpen(false)
    setEditingChecklistId('')
    setEditingChecklistLabel('')
    setNewChecklistLabel('')
    setChecklistMessage('')
    setChecklistError('')
    setIsTravelChecklistOpen(true)
    loadTravelChecklist()
  }

  const handleCloseTravelChecklist = () => {
    setIsTravelChecklistOpen(false)
    setEditingChecklistId('')
    setEditingChecklistLabel('')
    setNewChecklistLabel('')
    setChecklistError('')
    setChecklistMessage('')
  }

  const handleAddChecklistItem = async (event) => {
    event.preventDefault()

    const label = newChecklistLabel.trim()

    if (!label) {
      setChecklistMessage('')
      setChecklistError('Please enter an item name.')
      return
    }

    const isDuplicateLabel = checklistItems.some(
      (item) => item.label.trim().toLowerCase() === label.toLowerCase()
    )

    if (isDuplicateLabel) {
      setChecklistMessage('')
      setChecklistError('This checklist item already exists.')
      return
    }

    setIsChecklistSaving(true)
    setChecklistMessage('')
    setChecklistError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ label })
      })
      const result = await readApiResponse(response, 'Failed to add checklist item')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to add checklist item')
      }

      if (result.item) {
        setChecklistItems((currentItems) => [...currentItems, result.item])
      } else {
        await loadTravelChecklist()
      }

      setNewChecklistLabel('')
      setChecklistMessage('Item added to your checklist.')
      setChecklistError('')
    } catch (error) {
      setChecklistMessage('')
      setChecklistError(error.message || 'Failed to add checklist item.')
    } finally {
      setIsChecklistSaving(false)
    }
  }

  const handleToggleChecklistItem = async (item) => {
    if (!item?.id) {
      return
    }

    const nextChecked = !item.isChecked

    setChecklistItems((currentItems) =>
      currentItems.map((currentItem) =>
        currentItem.id === item.id ? { ...currentItem, isChecked: nextChecked } : currentItem
      )
    )

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist/items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ isChecked: nextChecked })
      })
      const result = await readApiResponse(response, 'Failed to update checklist item')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to update checklist item')
      }
    } catch (error) {
      setChecklistItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === item.id ? { ...currentItem, isChecked: item.isChecked } : currentItem
        )
      )
      setChecklistError(error.message || 'Failed to update checklist item.')
    }
  }

  const handleStartEditChecklistItem = (item) => {
    setEditingChecklistId(item.id)
    setEditingChecklistLabel(item.label)
    setChecklistMessage('')
    setChecklistError('')
  }

  const handleCancelEditChecklistItem = () => {
    setEditingChecklistId('')
    setEditingChecklistLabel('')
  }

  const handleSaveChecklistItem = async (itemId) => {
    const label = editingChecklistLabel.trim()

    if (!label) {
      setChecklistMessage('Item name cannot be empty.')
      setChecklistError('')
      return
    }

    const isDuplicateLabel = checklistItems.some(
      (item) => item.id !== itemId && item.label.trim().toLowerCase() === label.toLowerCase()
    )

    if (isDuplicateLabel) {
      setChecklistMessage('')
      setChecklistError('This checklist item already exists.')
      return
    }

    setIsChecklistSaving(true)
    setChecklistMessage('')
    setChecklistError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist/items/${encodeURIComponent(itemId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ label })
      })
      const result = await readApiResponse(response, 'Failed to update checklist item')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to update checklist item')
      }

      if (result.item) {
        setChecklistItems((currentItems) =>
          currentItems.map((currentItem) => (currentItem.id === itemId ? result.item : currentItem))
        )
      }

      setEditingChecklistId('')
      setEditingChecklistLabel('')
      setChecklistMessage('Checklist item updated.')
      setChecklistError('')
    } catch (error) {
      setChecklistMessage('')
      setChecklistError(error.message || 'Failed to update checklist item.')
    } finally {
      setIsChecklistSaving(false)
    }
  }

  const handleDeleteChecklistItem = async (itemId) => {
    if (!itemId) {
      return
    }

    setIsChecklistSaving(true)
    setChecklistMessage('')
    setChecklistError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE'
      })
      const result = await readApiResponse(response, 'Failed to remove checklist item')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to remove checklist item')
      }

      setChecklistItems((currentItems) => currentItems.filter((currentItem) => currentItem.id !== itemId))

      if (editingChecklistId === itemId) {
        setEditingChecklistId('')
        setEditingChecklistLabel('')
      }

      setChecklistMessage('Checklist item removed.')
    } catch (error) {
      setChecklistError(error.message || 'Failed to remove checklist item.')
    } finally {
      setIsChecklistSaving(false)
    }
  }

  const handleRefreshChecklistTips = async () => {
    setIsChecklistTipsRefreshing(true)
    setChecklistMessage('')
    setChecklistError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/checklist/tips/refresh`, {
        method: 'POST'
      })
      const result = await readApiResponse(response, 'Failed to refresh checklist tips')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to refresh checklist tips')
      }

      setChecklistTips(Array.isArray(result.tips) ? result.tips : [])
      setChecklistTipsExpiresAt(result.tipsExpiresAt || '')
      setChecklistTipsSource(result.tipsSource || '')
      setChecklistMessage('Travel tips refreshed.')
    } catch (error) {
      setChecklistError(error.message || 'Failed to refresh checklist tips.')
    } finally {
      setIsChecklistTipsRefreshing(false)
    }
  }

  const handleOpenSettings = () => {
    if (!currentUser) {
      setAuthMode('login')
      showAuthMessage('Please log in to manage your account settings.', 'error')
      return
    }

    setIsProfileMenuOpen(false)
    setSettingsUsername(currentUser.username || '')
    setSettingsPhoneNumber(currentUser.phoneNumber || '')
    setSettingsNewPassword('')
    setSettingsConfirmPassword('')
    setSettingsOtp('')
    setSettingsMessage('')
    setSettingsMessageType('')
    setIsPasswordOtpSent(false)
    setIsSettingsOpen(true)
  }

  const handleCloseSettings = () => {
    setIsSettingsOpen(false)
    setSettingsMessage('')
    setSettingsMessageType('')
    setIsPasswordOtpSent(false)
  }

  const handleUpdateProfileSettings = async () => {
    if (!currentUser?.id) {
      return
    }

    setIsSettingsSubmitting(true)
    setSettingsMessage('')
    setSettingsMessageType('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/auth/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: settingsUsername,
          phoneNumber: settingsPhoneNumber
        })
      })
      const result = await readApiResponse(response, 'Failed to update profile')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to update profile')
      }

      if (result.user) {
        setCurrentUser(result.user)
      }

      setSettingsMessage(result.message || 'Profile updated successfully.')
      setSettingsMessageType('success')
    } catch (error) {
      setSettingsMessage(error.message || 'Failed to update profile.')
      setSettingsMessageType('error')
    } finally {
      setIsSettingsSubmitting(false)
    }
  }

  const handleSendPasswordChangeOtp = async () => {
    if (!currentUser?.id) {
      return
    }

    setIsSettingsSubmitting(true)
    setSettingsMessage('')
    setSettingsMessageType('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/auth/profile/password/send-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      })
      const result = await readApiResponse(response, 'Failed to send OTP')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to send OTP')
      }

      setIsPasswordOtpSent(true)
      setSettingsMessage(result.message || 'OTP sent to your email.')
      setSettingsMessageType('success')
    } catch (error) {
      setSettingsMessage(error.message || 'Failed to send OTP.')
      setSettingsMessageType('error')
    } finally {
      setIsSettingsSubmitting(false)
    }
  }

  const handleChangePasswordSettings = async () => {
    if (!currentUser?.id) {
      return
    }

    if (!settingsNewPassword || !settingsConfirmPassword) {
      setSettingsMessage('Please enter and confirm your new password.')
      setSettingsMessageType('error')
      return
    }

    if (!settingsOtp) {
      setSettingsMessage('Please enter the OTP sent to your email.')
      setSettingsMessageType('error')
      return
    }

    setIsSettingsSubmitting(true)
    setSettingsMessage('')
    setSettingsMessageType('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/auth/profile/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          otp: settingsOtp,
          newPassword: settingsNewPassword,
          confirmPassword: settingsConfirmPassword
        })
      })
      const result = await readApiResponse(response, 'Failed to update password')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to update password')
      }

      if (result.user) {
        setCurrentUser(result.user)
      }

      setSettingsNewPassword('')
      setSettingsConfirmPassword('')
      setSettingsOtp('')
      setIsPasswordOtpSent(false)
      setSettingsMessage(result.message || 'Password updated successfully.')
      setSettingsMessageType('success')
    } catch (error) {
      setSettingsMessage(error.message || 'Failed to update password.')
      setSettingsMessageType('error')
    } finally {
      setIsSettingsSubmitting(false)
    }
  }

  const handleOpenReportProblem = () => {
    setIsProfileMenuOpen(false)
    setReportCategory('')
    setReportOtherCategory('')
    setReportDescription('')
    setReportContactEmail(currentUser?.email || '')
    setReportAttachment(null)
    setReportMessage('')
    setReportMessageType('')
    setIsReportProblemOpen(true)
  }

  const handleCloseReportProblem = () => {
    setIsReportProblemOpen(false)
    setReportMessage('')
    setReportMessageType('')
  }

  const handleReportAttachmentChange = async (event) => {
    const file = event.target.files?.[0]

    if (!file) {
      setReportAttachment(null)
      return
    }

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'application/pdf'])

    if (!allowedTypes.has(file.type)) {
      setReportMessage('Supported file types are JPG, PNG, and PDF.')
      setReportMessageType('error')
      event.target.value = ''
      setReportAttachment(null)
      return
    }

    if (file.size > REPORT_ATTACHMENT_MAX_BYTES) {
      setReportMessage('Attachment must be smaller than 5 MB.')
      setReportMessageType('error')
      event.target.value = ''
      setReportAttachment(null)
      return
    }

    const contentBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const result = String(reader.result || '')
        resolve(result.includes(',') ? result.split(',')[1] : result)
      }
      reader.onerror = () => reject(new Error('Unable to read attachment.'))
      reader.readAsDataURL(file)
    })

    setReportAttachment({
      filename: file.name,
      mimeType: file.type,
      contentBase64
    })
    setReportMessage('')
    setReportMessageType('')
  }

  const handleSubmitReportProblem = async (event) => {
    event.preventDefault()

    if (!reportCategory) {
      setReportMessage('Please select a problem category.')
      setReportMessageType('error')
      return
    }

    if (reportCategory === 'Other' && !reportOtherCategory.trim()) {
      setReportMessage('Please describe your issue under Other.')
      setReportMessageType('error')
      return
    }

    if (!reportDescription.trim()) {
      setReportMessage('Please describe your problem.')
      setReportMessageType('error')
      return
    }

    if (!reportContactEmail.trim()) {
      setReportMessage('Please enter a valid contact email address.')
      setReportMessageType('error')
      return
    }

    setIsReportSubmitting(true)
    setReportMessage('')
    setReportMessageType('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/support/report-problem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          category: reportCategory,
          otherCategory: reportCategory === 'Other' ? reportOtherCategory.trim() : '',
          description: reportDescription.trim(),
          contactEmail: reportContactEmail.trim(),
          attachment: reportAttachment
        })
      })
      const result = await readApiResponse(response, 'Failed to submit problem report')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to submit problem report')
      }

      setReportMessage(result.message || 'Your problem report has been submitted.')
      setReportMessageType('success')
      setReportCategory('')
      setReportOtherCategory('')
      setReportDescription('')
      setReportAttachment(null)
    } catch (error) {
      setReportMessage(error.message || 'Failed to submit problem report.')
      setReportMessageType('error')
    } finally {
      setIsReportSubmitting(false)
    }
  }

  const handleSaveFavoriteTravelPlan = async () => {
    if (!currentUser?.id) {
      setFavoritePlanActionMessage('Please log in to save this travel plan.')
      return
    }

    if (!travelPlan || !selectedDestinationPlace || !travelStartDate || !travelEndDate) {
      setFavoritePlanActionMessage('Generate a travel plan first before saving it.')
      return
    }

    setIsSavingFavoritePlan(true)
    setFavoritePlanActionMessage('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/travel/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          place: selectedDestinationPlace,
          startDate: travelStartDate,
          endDate: travelEndDate,
          durationLabel: activeTravelDurationLabel || travelPlan.durationLabel || '',
          plan: travelPlan
        })
      })
      const result = await readApiResponse(response, 'Failed to save favorite travel plan')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to save favorite travel plan')
      }

      setSavedFavoritePlanId(result.favorite?.id || '')
      setFavoritePlanActionMessage('Saved to Favorite Travel Plan.')
      loadFavoriteTravelPlans()
    } catch (error) {
      setFavoritePlanActionMessage(error.message || 'Failed to save favorite travel plan.')
    } finally {
      setIsSavingFavoritePlan(false)
    }
  }

  const handleRemoveFavoriteTravelPlan = async (favoriteId) => {
    if (!currentUser?.id || !favoriteId) {
      return
    }

    setFavoritePlansError('')

    try {
      const response = await apiFetch(
        `${API_BASE_URL}/api/travel/favorites/${encodeURIComponent(favoriteId)}`,
        {
          method: 'DELETE'
        }
      )
      const result = await readApiResponse(response, 'Failed to remove favorite travel plan')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to remove favorite travel plan')
      }

      setFavoriteTravelPlans((currentFavorites) => currentFavorites.filter((favorite) => favorite.id !== favoriteId))

      if (selectedFavoritePlan?.id === favoriteId) {
        setSelectedFavoritePlan(null)
        setSelectedFavoritePlanDayIndex(0)
      }

      if (savedFavoritePlanId === favoriteId) {
        setSavedFavoritePlanId('')
      }
    } catch (error) {
      setFavoritePlansError(error.message || 'Failed to remove favorite travel plan.')
    }
  }

  const handleOpenFavoriteInTravelGuide = (favorite) => {
    if (!favorite?.plan || !favorite.place) {
      return
    }

    setIsFavoritePlansOpen(false)
    setSelectedFavoritePlan(null)
    setSelectedFavoritePlanDayIndex(0)
    setSelectedDestinationPlace(favorite.place)
    setActiveDestinationTab('travel')
    setTravelStartDate(favorite.startDate || '')
    setTravelEndDate(favorite.endDate || '')
    setTripLengthDays(String(getTripLengthFromDates(favorite.startDate, favorite.endDate)?.days || ''))
    setTravelPlan(favorite.plan)
    setSelectedTravelPlanDayIndex(0)
    setSavedFavoritePlanId(favorite.id || '')
    setFavoritePlanActionMessage('')
    setTravelPlanError('')
    setTravelPlanPrompt('')
  }

  const handleFavoritePlanDayChange = (direction) => {
    const favoriteDays = Array.isArray(selectedFavoritePlan?.plan?.days) ? selectedFavoritePlan.plan.days : []

    if (!favoriteDays.length) {
      return
    }

    setSelectedFavoritePlanDayIndex((currentIndex) => {
      const nextIndex = currentIndex + direction

      if (nextIndex < 0) {
        return favoriteDays.length - 1
      }

      if (nextIndex >= favoriteDays.length) {
        return 0
      }

      return nextIndex
    })
  }

  useEffect(() => {
    if (!currentUser?.id || !travelPlan || activeDestinationTab !== 'travel') {
      return
    }

    loadFavoriteTravelPlans()
  }, [currentUser?.id, travelPlan, activeDestinationTab, selectedDestinationPlace, travelStartDate, travelEndDate])

  const cycleDestinationShowcase = (setIndex, totalItems, direction) => {
    if (!totalItems) {
      return
    }

    setIndex((currentIndex) => {
      const nextIndex = currentIndex + direction
      if (nextIndex < 0) {
        return totalItems - 1
      }

      if (nextIndex >= totalItems) {
        return 0
      }

      return nextIndex
    })
  }

  const scrollFoodTopTrack = (direction) => {
    if (!foodTopTrackRef.current) {
      return
    }

    foodTopTrackRef.current.scrollBy({
      left: direction * foodTopTrackRef.current.clientWidth * 0.86,
      behavior: 'smooth'
    })
  }

  const handleShowcasePointerDown = (key, event) => {
    showcaseDragRef.current[key] = event.clientX
  }

  const handleShowcasePointerEnd = (key, totalItems, setIndex, event) => {
    const startX = showcaseDragRef.current[key]

    if (typeof startX !== 'number') {
      return
    }

    const deltaX = event.clientX - startX
    delete showcaseDragRef.current[key]

    if (Math.abs(deltaX) < 36) {
      return
    }

    cycleDestinationShowcase(setIndex, totalItems, deltaX < 0 ? 1 : -1)
  }

  const handleShowcasePointerCancel = (key) => {
    delete showcaseDragRef.current[key]
  }

  const handleCultureHeritagePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }

    event.preventDefault()
    const container = event.currentTarget
    cultureHeritageDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: container.scrollLeft
    }
    container.setPointerCapture?.(event.pointerId)
    container.dataset.dragging = 'true'
  }

  const handleCultureHeritagePointerMove = (event) => {
    const dragState = cultureHeritageDragRef.current

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return
    }

    const container = event.currentTarget
    const deltaX = event.clientX - dragState.startX
    event.preventDefault()
    container.scrollLeft = dragState.startScrollLeft - deltaX
  }

  const handleCultureHeritagePointerEnd = (event) => {
    const dragState = cultureHeritageDragRef.current

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return
    }

    const container = event.currentTarget
    container.releasePointerCapture?.(event.pointerId)
    container.dataset.dragging = 'false'
    cultureHeritageDragRef.current = null
  }

  const handleCultureHeritagePointerCancel = (event) => {
    const dragState = cultureHeritageDragRef.current

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return
    }

    event.currentTarget.dataset.dragging = 'false'
    cultureHeritageDragRef.current = null
  }

  const handleFlightSearchSubmit = async (event) => {
    event.preventDefault()

    if (!selectedDestinationPlace) {
      setFlightError('Please open a destination page first.')
      return
    }

    if (!flightStartDate) {
      setFlightError('Please select an outbound date.')
      return
    }

    if (!flightEndDate) {
      setFlightError('Please select a return date.')
      return
    }

    if (flightEndDate && flightEndDate < flightStartDate) {
      setFlightError('The return date must be on or after the outbound date.')
      return
    }

    setIsFlightLoading(true)
    setFlightError('')

    try {
      const searchParams = new URLSearchParams({
        destination: selectedDestinationPlace,
        fromCountry: flightFromCountry,
        startDate: flightStartDate
      })

      if (flightEndDate) {
        searchParams.set('endDate', flightEndDate)
      }

      const response = await fetch(`${API_BASE_URL}/api/flights/search?${searchParams.toString()}`)
      const result = await readApiResponse(response, `Failed to load flights for ${selectedDestinationPlace}`)

      if (!response.ok) {
        throw new Error(result.message || `Failed to load flights for ${selectedDestinationPlace}`)
      }

      setFlightSearchResults(result)
    } catch (error) {
      setFlightSearchResults(null)
      setFlightError(error.message || 'Failed to load flight search results.')
    } finally {
      setIsFlightLoading(false)
    }
  }

  const buildShowcaseItems = (items = [], centerIndex = 0) => {
    if (!items.length) {
      return []
    }

    const visibleCount = Math.min(items.length, 5)
    const startOffset = -Math.floor(visibleCount / 2)
    const offsets = Array.from({ length: visibleCount }, (_, index) => startOffset + index)

    return offsets.map((offset) => {
      const index = (centerIndex + offset + items.length) % items.length
      const image = items[index]
      return {
        ...image,
        offset,
        key: `${image._id || image.pexelsPhotoId || image.imageUrl || index}`
      }
    })
  }

  useEffect(() => {
    const onScroll = () => {
      const viewport = window.innerHeight || 1
      const start = viewport * 0.08
      const end = viewport * 0.92
      const raw = (window.scrollY - start) / (end - start)
      const next = Math.min(1, Math.max(0, raw))
      setScrollProgress(next)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const isSecondPageVisible = scrollProgress > 0.62
  const isAuthOpen = authMode !== null
  const isLoginOpen = authMode === 'login'
  const isSignupOpen = authMode === 'signup'
  const isAnyOverlayOpen =
    isAuthOpen ||
    isAboutOpen ||
    isFaqOpen ||
    isPrivacyOpen ||
    isTermsOpen ||
    isLogoutConfirmOpen ||
    isSettingsOpen
  const logoProgress = Math.min(1, scrollProgress / 0.62)
  const firstPageOpacity = Math.max(0, 1 - scrollProgress * 1.2)
  const secondPageOpacity = Math.min(1, Math.max(0, (scrollProgress - 0.16) / 0.72))
  const secondPageLift = (1 - secondPageOpacity) * 46
  const stateOptions = selectedCountry === 'malaysia' ? malaysiaStates : selectedCountry === 'singapore' ? singaporeRegions : []

  const handleLogout = useCallback(() => {
    setCurrentUser(null)
    persistAuthToken('')
    setSelectedDestinationPlace('')
    setPendingDestinationPlace('')
    setIsProfileMenuOpen(false)
    setIsLogoutConfirmOpen(false)
    setIsFavoritePlansOpen(false)
    setIsTravelChecklistOpen(false)
    setIsReportProblemOpen(false)
    setIsSettingsOpen(false)
    setFavoriteTravelPlans([])
    setChecklistItems([])
    setChecklistTips([])
    setSelectedFavoritePlan(null)
    setSavedFavoritePlanId('')
    setFavoritePlanActionMessage('')
    showAuthMessage('', '')
  }, [showAuthMessage])

  const renderGuestProfileMenu = () => (
    <>
      <button
        type="button"
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={isProfileMenuOpen}
        aria-label="Open profile menu"
        onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
      >
        <span className="profile-initials">G</span>
      </button>
      {isProfileMenuOpen ? (
        <section className="profile-dropdown" role="menu" aria-label="Profile options">
          <div className="profile-summary">
            <span className="profile-summary-avatar" aria-hidden="true">
              <span className="profile-initials">G</span>
            </span>
            <div className="profile-summary-text">
              <p className="profile-name">Guest</p>
            </div>
          </div>
          <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenTravelChecklist}>
            <span className="profile-menu-icon-svg" aria-hidden="true">
              <ChecklistIcon />
            </span>
            <span>Travel checklist</span>
          </button>
          <button
            type="button"
            className="profile-menu-item"
            role="menuitem"
            onClick={() => {
              setIsProfileMenuOpen(false)
              setAuthMode('login')
              showAuthMessage('', '')
            }}
          >
            <img src={logoutIcon} alt="" aria-hidden="true" />
            <span>Log In</span>
          </button>
          <button
            type="button"
            className="profile-menu-item"
            role="menuitem"
            onClick={() => {
              setIsProfileMenuOpen(false)
              setAuthMode('signup')
              showAuthMessage('', '')
            }}
          >
            <img src={settingIcon} alt="" aria-hidden="true" />
            <span>Sign up</span>
          </button>
        </section>
      ) : null}
    </>
  )

  const openLogoutConfirm = () => {
    setIsLogoutConfirmOpen(true)
  }

  const closeLogoutConfirm = () => {
    setIsLogoutConfirmOpen(false)
  }

  useEffect(() => {
    const initializeGoogleLogin = () => {
      if (!window.google?.accounts?.oauth2) {
        return
      }

      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse.error) {
            showAuthMessage('Google login failed', 'error')
            setIsAuthSubmitting(false)
            return
          }

          await handleGoogleLoginResponse(tokenResponse.access_token)
        }
      })

      setGoogleTokenClient(tokenClient)
      setIsGoogleReady(true)
    }

    if (window.google?.accounts?.oauth2) {
      initializeGoogleLogin()
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = initializeGoogleLogin
    script.onerror = () => showAuthMessage('Unable to load Google login', 'error')
    document.body.appendChild(script)

    return () => {
      script.remove()
    }
  }, [handleGoogleLoginResponse, showAuthMessage])

  useEffect(() => {
    if (!isProfileMenuOpen) {
      return
    }

    const handleOutsideClick = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setIsProfileMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('touchstart', handleOutsideClick)

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('touchstart', handleOutsideClick)
    }
  }, [isProfileMenuOpen])

  const handleLoginSubmit = async (event) => {
    event.preventDefault()
    setIsAuthSubmitting(true)
    showAuthMessage('', '')

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername,
          password: passwordValue
        })
      })
      const result = await readApiResponse(response, 'Login failed')

      if (!response.ok) {
        throw new Error(result.message || 'Login failed')
      }

      applyAuthSession(result, setCurrentUser)
      if (pendingDestinationPlace) {
        setSelectedDestinationPlace(pendingDestinationPlace)
        setActiveDestinationTab('home')
        setDestinationError('')
        setHomeAttractionsIndex(0)
        setHomeFoodIndex(0)
        setPendingDestinationPlace('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      setIsProfileMenuOpen(false)
      setIsLogoutConfirmOpen(false)
      showAuthMessage(`Welcome back, ${getDisplayName(result.user)}!`, 'success')
      setAuthMode(null)
    } catch (error) {
      showAuthMessage(getAuthErrorMessage(error), 'error')
    } finally {
      setIsAuthSubmitting(false)
    }
  }

  const handleSignupDetailsSubmit = async (event) => {
    event.preventDefault()
    setIsAuthSubmitting(true)
    showAuthMessage('', '')

    if (signupPasswordValue !== signupConfirmPasswordValue) {
      showAuthMessage('Password and confirm password do not match', 'error')
      setIsAuthSubmitting(false)
      return
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: signupUsername,
          email: signupEmail,
          phoneNumber: signupPhoneNumber,
          password: signupPasswordValue
        })
      })
      const result = await readApiResponse(response, 'Failed to send OTP')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to send OTP')
      }

      setSignupOtp('')
      setSignupStep('otp')
      showAuthMessage(result.message || 'OTP sent to your email.', 'success')
    } catch (error) {
      showAuthMessage(getAuthErrorMessage(error), 'error')
    } finally {
      setIsAuthSubmitting(false)
    }
  }

  const handleSignupResendOtp = async () => {
    setIsAuthSubmitting(true)
    showAuthMessage('', '')

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: signupUsername,
          email: signupEmail,
          phoneNumber: signupPhoneNumber,
          password: signupPasswordValue
        })
      })
      const result = await readApiResponse(response, 'Failed to resend OTP')

      if (!response.ok) {
        throw new Error(result.message || 'Failed to resend OTP')
      }

      setSignupOtp('')
      showAuthMessage(result.message || 'OTP resent to your email.', 'success')
    } catch (error) {
      showAuthMessage(getAuthErrorMessage(error), 'error')
    } finally {
      setIsAuthSubmitting(false)
    }
  }

  const handleSignupOtpSubmit = async (event) => {
    event.preventDefault()
    setIsAuthSubmitting(true)
    showAuthMessage('', '')

    if (!signupOtp.trim()) {
      showAuthMessage('Please enter the OTP sent to your email.', 'error')
      setIsAuthSubmitting(false)
      return
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: signupUsername,
          email: signupEmail,
          phoneNumber: signupPhoneNumber,
          password: signupPasswordValue,
          otp: signupOtp.trim()
        })
      })
      const result = await readApiResponse(response, 'Sign up failed')

      if (!response.ok) {
        throw new Error(result.message || 'Sign up failed')
      }

      applyAuthSession(result, setCurrentUser)
      showAuthMessage(`Sign up successful. Welcome, ${getDisplayName(result.user)}!`, 'success')
      setAuthMode(null)
      setSignupUsername('')
      setSignupEmail('')
      setSignupPhoneNumber('')
      setSignupPasswordValue('')
      setSignupConfirmPasswordValue('')
      setSignupOtp('')
      setSignupStep('details')
    } catch (error) {
      showAuthMessage(getAuthErrorMessage(error), 'error')
    } finally {
      setIsAuthSubmitting(false)
    }
  }

  const handleGoogleLoginClick = () => {
    showAuthMessage('', '')

    if (!googleTokenClient || !isGoogleReady) {
      showAuthMessage('Google login is still loading. Please try again.', 'error')
      return
    }

    setIsAuthSubmitting(true)
    googleTokenClient.requestAccessToken({ prompt: 'select_account' })
  }

  const openDestinationPage = (place) => {
    if (!currentUser) {
      setPendingDestinationPlace(place)
      setAuthMode('login')
      showAuthMessage('Please log in first to view destination details.', 'error')
      return
    }

    setDestinationContentByPlace((previous) => {
      if (!previous?.[place]) {
        return previous
      }

      const next = { ...previous }
      delete next[place]
      return next
    })
    setDestinationContentRevisionByPlace((previous) => ({
      ...previous,
      [place]: (previous[place] || 0) + 1
    }))
    setSelectedDestinationPlace(place)
    setActiveDestinationTab('home')
    setDestinationError('')
    setFlightSearchResults(null)
    setFlightError('')
    setHomeAttractionsIndex(0)
    setHomeFoodIndex(0)
    setIsProfileMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const activeDestinationMeta = destinationTabs.find((tab) => tab.id === activeDestinationTab) || destinationTabs[0]
  const rawActiveSectionItems = selectedDestinationContent?.sections?.[activeDestinationMeta.section] || []
  const activeSectionImages =
    activeDestinationMeta.section === 'culture'
      ? rawActiveSectionItems
      : activeDestinationMeta.section === 'food'
        ? dedupeFoodGuideItems(rawActiveSectionItems)
        : dedupeImageItems(rawActiveSectionItems)
  const foodStreetRecommendations = dedupeImageItems(selectedDestinationContent?.sections?.foodStreets || [])
  const cultureActivities = dedupeImageItems(selectedDestinationContent?.cultureActivities || [])
  const cultureActivitiesIntro =
    selectedDestinationContent?.cultureActivitiesIntro ||
    `${selectedDestinationPlace} keeps its living traditions vibrant through festivals, performances, spiritual celebrations and hands-on craft experiences throughout the year.`
  const selectedCultureHistory = curatedCultureHistoryByPlace[selectedDestinationPlace] || malaysiaCultureHistory[selectedDestinationPlace] || null
  const heroImageIndexBySection = {
    attractions: 0,
    food: 1,
    culture: 2,
    transport: 3,
    travel: 4,
    flight: 4
  }
  const sectionHeroCandidate =
    activeDestinationTab === 'home'
      ? null
      : activeSectionImages[heroImageIndexBySection[activeDestinationMeta.section]] || activeSectionImages[0]
  const destinationHeroImage = sectionHeroCandidate || selectedDestinationContent?.hero || null
  const destinationHeroTitleSuffix = {
    home: '',
    attractions: ' Attractions',
    food: ' Food',
    culture: ' Culture & History',
    transport: ' Transport & Accommodation',
    travel: ' Travel Guide',
    flight: ' Flight Search'
  }
  const destinationHeroTitle = `${selectedDestinationPlace}${destinationHeroTitleSuffix[activeDestinationTab] || ''}`
  const destinationHeroTitleClass = `destination-hero-title-${activeDestinationTab}`
  const homeAttractionsImages = useMemo(
    () => dedupeImageItems(selectedDestinationContent?.sections?.attractions || []),
    [selectedDestinationContent]
  )
  const homeFoodImages = useMemo(
    () => dedupeFoodGuideItems(selectedDestinationContent?.sections?.food || []),
    [selectedDestinationContent]
  )
  const homeAttractionsShowcase = buildShowcaseItems(homeAttractionsImages, homeAttractionsIndex)
  const homeFoodShowcase = buildShowcaseItems(homeFoodImages, homeFoodIndex)
  const topFoodRecommendations = activeDestinationTab === 'food' ? activeSectionImages.slice(0, 10) : []
  const remainingFoodRecommendations =
    activeDestinationTab === 'food' ? excludeFoodGuideItems(activeSectionImages, topFoodRecommendations) : activeSectionImages
  const practicalTravelTips = getPracticalTravelTips(selectedDestinationPlace)
  const todayDateValue = useMemo(() => formatDateInputValue(new Date()), [])
  const travelEndMinDate = travelStartDate && travelStartDate > todayDateValue ? travelStartDate : todayDateValue
  const flightEndMinDate = flightStartDate && flightStartDate > todayDateValue ? flightStartDate : todayDateValue
  const derivedTravelTripLength = getTripLengthFromDates(travelStartDate, travelEndDate)
  const activeTravelDurationLabel = derivedTravelTripLength?.label || getTripLengthLabelFromDays(tripLengthDays)
  const canGenerateTravelPlan = Boolean(selectedDestinationPlace && travelStartDate && travelEndDate)
  const displayedTravelPlanDays = Array.isArray(travelPlan?.days) ? travelPlan.days : []
  const selectedTravelPlanDay =
    displayedTravelPlanDays[selectedTravelPlanDayIndex] || displayedTravelPlanDays[0] || null
  const currentTravelPlanFavoriteKey =
    travelPlan && selectedDestinationPlace && travelStartDate && travelEndDate
      ? buildTravelPlanFavoriteKey(selectedDestinationPlace, travelStartDate, travelEndDate)
      : ''
  const isCurrentTravelPlanFavorited = Boolean(
    savedFavoritePlanId ||
      favoriteTravelPlans.some(
        (favorite) =>
          buildTravelPlanFavoriteKey(favorite.place, favorite.startDate, favorite.endDate) === currentTravelPlanFavoriteKey
      )
  )
  const normalizedTravelExchangeRate = useMemo(
    () => getNormalizedTravelExchangeRate(travelInsights?.exchangeRate),
    [travelInsights?.exchangeRate]
  )
  const travelExchangeRateValue = Number(normalizedTravelExchangeRate?.rate)
  const travelWeatherForecast = travelInsights?.weatherForecast || []
  const selectedTravelForecast =
    travelWeatherForecast[selectedTravelForecastIndex] || travelWeatherForecast[0] || null
  const selectedTravelForecastTheme = getTravelWeatherTheme(selectedTravelForecast?.summary)
  const selectedTravelForecastVideo = getTravelWeatherVideo(selectedTravelForecastTheme)
  const selectedTravelForecastChart = buildTravelWeatherChart(selectedTravelForecast?.hourly || [])
  const selectedTravelForecastTitle =
    selectedTravelForecast?.hourlyGranularityHours === 1 ? 'Hourly forecast' : '3-hour forecast'
  const resetHomeView = () => {
    setSelectedCountry('')
    setSelectedState('')
    setSelectedDestinationPlace('')
    setActiveDestinationTab('home')
    setDestinationError('')
    setIsProfileMenuOpen(false)
    setIsFavoritePlansOpen(false)
    setIsReportProblemOpen(false)
    setSelectedFavoritePlan(null)
    setAuthMode(null)
    setIsLogoutConfirmOpen(false)
    setIsAboutOpen(false)
    setIsFaqOpen(false)
    setIsPrivacyOpen(false)
    setIsTermsOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const renderSiteFooter = (className = '') => (
    <footer className={`site-footer ${className}`.trim()}>
      <nav className="footer-links" aria-label="Main links">
        <button type="button" className="footer-link-button" onClick={resetHomeView}>
          Home
        </button>
        <button
          type="button"
          className="footer-link-button"
          onClick={() => {
            setIsProfileMenuOpen(false)
            setAuthMode(null)
            setIsLogoutConfirmOpen(false)
            setIsAboutOpen(true)
            setIsFaqOpen(false)
            setIsPrivacyOpen(false)
            setIsTermsOpen(false)
          }}
        >
          About Us
        </button>
        <button
          type="button"
          className="footer-link-button"
          onClick={() => {
            setIsProfileMenuOpen(false)
            setAuthMode(null)
            setIsLogoutConfirmOpen(false)
            setIsAboutOpen(false)
            setIsFaqOpen(true)
            setIsPrivacyOpen(false)
            setIsTermsOpen(false)
          }}
        >
          FAQ
        </button>
      </nav>

      <nav className="footer-links" aria-label="Policy links">
        <button
          type="button"
          className="footer-link-button"
          onClick={() => {
            setIsProfileMenuOpen(false)
            setAuthMode(null)
            setIsLogoutConfirmOpen(false)
            setIsAboutOpen(false)
            setIsFaqOpen(false)
            setIsPrivacyOpen(true)
            setIsTermsOpen(false)
          }}
        >
          Privacy Policy
        </button>
        <button
          type="button"
          className="footer-link-button"
          onClick={() => {
            setIsProfileMenuOpen(false)
            setAuthMode(null)
            setIsLogoutConfirmOpen(false)
            setIsAboutOpen(false)
            setIsFaqOpen(false)
            setIsPrivacyOpen(false)
            setIsTermsOpen(true)
          }}
        >
          Terms &amp; Conditions
        </button>
        <span aria-hidden="true" />
      </nav>

      <address className="footer-contact">
        <span className="footer-contact-title">Contact Us</span>
        <span className="footer-contact-item">
          <img className="footer-icon" src="/email_icon.png" alt="" aria-hidden="true" />
          <span>planngo@gmail.com</span>
        </span>
        <span className="footer-contact-item">
          <img className="footer-icon" src="/instagram_icon.png" alt="" aria-hidden="true" />
          <span>plan&amp;go</span>
        </span>
      </address>
    </footer>
  )

  useEffect(() => {
    const preloadImages = (items = [], centerIndex = 0) => {
      if (!items.length) {
        return
      }

      const preloadOffsets = [-2, -1, 0, 1, 2]

      preloadOffsets.forEach((offset) => {
        const index = (centerIndex + offset + items.length) % items.length
        const src = items[index]?.localImageUrl || items[index]?.imageUrl || items[index]?.originalImageUrl || ''

        if (!src) {
          return
        }

        const img = new Image()
        img.decoding = 'async'
        img.src = src
      })
    }

    preloadImages(homeAttractionsImages, homeAttractionsIndex)
    preloadImages(homeFoodImages, homeFoodIndex)
  }, [homeAttractionsImages, homeAttractionsIndex, homeFoodImages, homeFoodIndex])

  return (
    <main
      className={`home-page ${isSecondPageVisible ? 'is-second-visible' : ''} ${
        isAnyOverlayOpen ? 'is-login-open' : ''
      } ${selectedDestinationPlace ? 'is-destination-open' : ''} ${isFavoritePlansOpen ? 'is-favorites-open' : ''} ${isTravelChecklistOpen ? 'is-checklist-open' : ''} ${isReportProblemOpen ? 'is-report-open' : ''}`}
      style={{ '--scroll-progress': scrollProgress, '--logo-progress': logoProgress }}
    >
      <img className="shared-logo" src={pnglogo} alt="Plan N Go" />
      {isReportProblemOpen ? (
        <section className="report-problem-page" aria-label="Report a problem">
          <header className="report-problem-topbar">
            <button type="button" className="report-problem-back-button" onClick={handleCloseReportProblem}>
              Back
            </button>
            <div className="report-problem-heading">
              <span className="report-problem-kicker">Support</span>
              <h1>Report a Problem</h1>
            </div>
          </header>

          <div className="report-problem-content">
            <p>
              We are committed to providing users with the best possible experience on Plan N Go. If you encounter any
              technical issues, incorrect information, or unexpected system behavior, please report the problem using
              the form below.
            </p>
            <p>Our support team will review the issue and work towards resolving it as soon as possible.</p>

            <form className="report-problem-form" onSubmit={handleSubmitReportProblem}>
              <section className="report-problem-section">
                <h2>Problem Categories</h2>
                <p>Please select the category that best describes your issue:</p>
                <div className="report-problem-category-list">
                  {PROBLEM_REPORT_CATEGORIES.map((category) => (
                    <label key={category} className="report-problem-category-option">
                      <input
                        type="radio"
                        name="report-category"
                        value={category}
                        checked={reportCategory === category}
                        onChange={() => setReportCategory(category)}
                      />
                      <span>{category}</span>
                    </label>
                  ))}
                </div>
                {reportCategory === 'Other' ? (
                  <label className="report-problem-field">
                    <span>Please specify your issue</span>
                    <input
                      type="text"
                      value={reportOtherCategory}
                      onChange={(event) => setReportOtherCategory(event.target.value)}
                      placeholder="Describe the category"
                    />
                  </label>
                ) : null}
              </section>

              <section className="report-problem-section">
                <h2>Describe Your Problem</h2>
                <p>Please provide detailed information about the issue you encountered.</p>
                <ul className="report-problem-example-list">
                  <li>What were you trying to do?</li>
                  <li>Which page or feature was affected?</li>
                  <li>Did any error message appear?</li>
                  <li>When did the issue occur?</li>
                </ul>
                <label className="report-problem-field">
                  <span>Problem details</span>
                  <textarea
                    rows="8"
                    value={reportDescription}
                    onChange={(event) => setReportDescription(event.target.value)}
                    placeholder="Tell us what happened..."
                  />
                </label>
                <p className="report-problem-note">Providing accurate details will help us resolve the issue more efficiently.</p>
              </section>

              <section className="report-problem-section">
                <h2>Screenshot Upload</h2>
                <p>Users may upload screenshots or images related to the issue for better clarification.</p>
                <p className="report-problem-note">Supported file types: JPG, PNG, PDF</p>
                <label className="report-problem-upload">
                  <span>Choose file</span>
                  <input type="file" accept={REPORT_ATTACHMENT_ACCEPT} onChange={handleReportAttachmentChange} />
                </label>
                {reportAttachment?.filename ? <p className="report-problem-file-name">Selected: {reportAttachment.filename}</p> : null}
              </section>

              <section className="report-problem-section">
                <h2>Contact Information</h2>
                <p>Please provide a valid email address so our support team can contact you if additional information is required.</p>
                <label className="report-problem-field">
                  <span>Email address</span>
                  <input
                    type="email"
                    value={reportContactEmail}
                    onChange={(event) => setReportContactEmail(event.target.value)}
                    placeholder="your.email@example.com"
                  />
                </label>
              </section>

              <section className="report-problem-section report-problem-info-grid">
                <div>
                  <h2>Response Time</h2>
                  <p>Our team aims to review and respond to submitted reports within 3 to 5 business days.</p>
                </div>
                <div>
                  <h2>Emergency Support</h2>
                  <p>
                    For urgent account security issues such as unauthorized account access or suspicious activity,
                    please contact support immediately.
                  </p>
                  <p>
                    Support Email: <a href="mailto:planngo@gmail.com">planngo@gmail.com</a>
                  </p>
                </div>
              </section>

              <section className="report-problem-section">
                <h2>Disclaimer</h2>
                <p>
                  Plan N Go integrates third-party APIs and external services. Some issues may be caused by external
                  providers such as weather or map services. While we strive to resolve all reported issues promptly,
                  certain problems may depend on third-party service availability.
                </p>
              </section>

              <section className="report-problem-section">
                <h2>Thank You</h2>
                <p>We appreciate your feedback and support in helping us improve Plan N Go for all users.</p>
              </section>

              {reportMessage ? <p className={`report-problem-message ${reportMessageType}`}>{reportMessage}</p> : null}

              <button type="submit" className="report-problem-submit-button" disabled={isReportSubmitting}>
                {isReportSubmitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </form>
          </div>
        </section>
      ) : isTravelChecklistOpen ? (
        <section className="travel-checklist-page" aria-label="Travel checklist">
          <header className="travel-checklist-topbar">
            <button type="button" className="travel-checklist-back-button" onClick={handleCloseTravelChecklist}>
              Back
            </button>
            <div className="travel-checklist-heading">
              <span className="travel-checklist-kicker">Packing</span>
              <h1>Travel Checklist</h1>
            </div>
          </header>

          <div className="travel-checklist-layout">
            <section className="travel-checklist-panel">
              <div className="travel-checklist-panel-head">
                <h2>Your packing list</h2>
                <p>Sample items are provided for you. Add, edit, delete, and tick off what you have packed.</p>
              </div>

              {isChecklistLoading ? (
                <p className="destination-status">Loading your travel checklist...</p>
              ) : (
                <>
                  <ul className="travel-checklist-items">
                    {checklistItems.map((item) => (
                      <li className={`travel-checklist-item ${item.isChecked ? 'is-checked' : ''}`} key={item.id}>
                        <label className="travel-checklist-check">
                          <input
                            type="checkbox"
                            checked={Boolean(item.isChecked)}
                            onChange={() => handleToggleChecklistItem(item)}
                          />
                          <span className="travel-checklist-checkbox" aria-hidden="true" />
                        </label>

                        {editingChecklistId === item.id ? (
                          <div className="travel-checklist-edit-row">
                            <input
                              type="text"
                              value={editingChecklistLabel}
                              onChange={(event) => setEditingChecklistLabel(event.target.value)}
                              aria-label="Edit checklist item"
                            />
                            <button type="button" onClick={() => handleSaveChecklistItem(item.id)} disabled={isChecklistSaving}>
                              Save
                            </button>
                            <button type="button" className="is-muted" onClick={handleCancelEditChecklistItem}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="travel-checklist-label">{item.label}</span>
                            <div className="travel-checklist-actions">
                              <button type="button" onClick={() => handleStartEditChecklistItem(item)}>
                                Edit
                              </button>
                              <button type="button" className="is-danger" onClick={() => handleDeleteChecklistItem(item.id)}>
                                Delete
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>

                  <form className="travel-checklist-add-form" onSubmit={handleAddChecklistItem}>
                    <input
                      type="text"
                      value={newChecklistLabel}
                      onChange={(event) => setNewChecklistLabel(event.target.value)}
                      placeholder="Add your own item, e.g. Camera"
                      aria-label="New checklist item"
                    />
                    <button type="submit" disabled={isChecklistSaving}>
                      {isChecklistSaving ? 'Saving...' : 'Add item'}
                    </button>
                  </form>

                  {checklistError ? (
                    <p className="destination-status error travel-checklist-inline-error">{checklistError}</p>
                  ) : null}
                  {checklistMessage ? <p className="travel-checklist-message">{checklistMessage}</p> : null}
                </>
              )}
            </section>

            <aside className="travel-checklist-tips-panel">
              <div className="travel-checklist-tips-head">
                <div>
                  <span className="travel-checklist-kicker">AI tips</span>
                  <h2>Packing knowledge</h2>
                </div>
                <button
                  type="button"
                  className="travel-checklist-refresh-button"
                  onClick={handleRefreshChecklistTips}
                  disabled={isChecklistTipsRefreshing}
                >
                  {isChecklistTipsRefreshing ? 'Refreshing...' : 'Refresh tips'}
                </button>
              </div>

              <p className="travel-checklist-tips-note">
                Practical reminders about medication, liquids, skincare limits, and airport rules.
                {checklistTipsExpiresAt ? (
                  <>
                    {' '}
                    Tips refresh after{' '}
                    {new Date(checklistTipsExpiresAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                    .
                  </>
                ) : null}
              </p>

              {checklistTipsSource ? (
                <p className="travel-checklist-tips-source">Source: {checklistTipsSource === 'gemini' ? 'Gemini AI' : 'Default guide'}</p>
              ) : null}

              <ul className="travel-checklist-tips-list">
                {checklistTips.map((tip, index) => (
                  <li key={`${index}-${tip.slice(0, 24)}`}>{tip}</li>
                ))}
              </ul>
            </aside>
          </div>
        </section>
      ) : isFavoritePlansOpen ? (
        <section className="favorite-plans-page" aria-label="Favorite travel plans">
          <header className="favorite-plans-topbar">
            <button type="button" className="favorite-plans-back-button" onClick={handleCloseFavoritePlans}>
              Back
            </button>
            <div className="favorite-plans-heading">
              <span className="favorite-plans-kicker">Saved plans</span>
              <h1>Favorite Travel Plan</h1>
            </div>
          </header>

          <section className="favorite-plans-content">
            {selectedFavoritePlan ? (
              <article className="favorite-plan-detail">
                <div className="favorite-plan-detail-head">
                  <button
                    type="button"
                    className="favorite-plan-back-link"
                    onClick={() => {
                      setSelectedFavoritePlan(null)
                      setSelectedFavoritePlanDayIndex(0)
                    }}
                  >
                    Back to saved plans
                  </button>
                  <div className="favorite-plan-detail-actions">
                    <button
                      type="button"
                      className="favorite-plan-open-button"
                      onClick={() => handleOpenFavoriteInTravelGuide(selectedFavoritePlan)}
                    >
                      Open in Travel Guide
                    </button>
                    <button
                      type="button"
                      className="favorite-plan-remove-button"
                      onClick={() => handleRemoveFavoriteTravelPlan(selectedFavoritePlan.id)}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="favorite-plan-detail-meta">
                  <h2>
                    {selectedFavoritePlan.place}
                    {selectedFavoritePlan.durationLabel ? ` - ${selectedFavoritePlan.durationLabel}` : ''}
                  </h2>
                  <p>{formatFavoritePlanDateRange(selectedFavoritePlan.startDate, selectedFavoritePlan.endDate)}</p>
                </div>

                <article className="travel-guide-day-frame favorite-plan-detail-frame">
                  <TravelPlanItineraryPanel
                    plan={selectedFavoritePlan.plan}
                    destinationLabel={selectedFavoritePlan.place}
                    selectedDayIndex={selectedFavoritePlanDayIndex}
                    onDayChange={handleFavoritePlanDayChange}
                    keyPrefix={`favorite-${selectedFavoritePlan.id}`}
                  />
                </article>
              </article>
            ) : (
              <>
                {isFavoritePlansLoading ? (
                  <p className="destination-status">Loading your favorite travel plans...</p>
                ) : favoritePlansError ? (
                  <p className="destination-status error">{favoritePlansError}</p>
                ) : favoriteTravelPlans.length ? (
                  <div className="favorite-plans-grid">
                    {favoriteTravelPlans.map((favorite) => (
                      <article className="favorite-plan-card" key={favorite.id}>
                        <div className="favorite-plan-card-copy">
                          <span className="favorite-plan-card-kicker">Gemini AI Itinerary</span>
                          <h2>
                            {favorite.place}
                            {favorite.durationLabel ? ` - ${favorite.durationLabel}` : ''}
                          </h2>
                          <p>{formatFavoritePlanDateRange(favorite.startDate, favorite.endDate)}</p>
                          <p className="favorite-plan-card-summary">
                            {favorite.plan?.hotelSuggestion?.name || favorite.plan?.overview || 'Saved travel plan'}
                          </p>
                        </div>
                        <div className="favorite-plan-card-actions">
                          <button
                            type="button"
                            className="favorite-plan-view-button"
                            onClick={() => {
                              setSelectedFavoritePlan(favorite)
                              setSelectedFavoritePlanDayIndex(0)
                            }}
                          >
                            View plan
                          </button>
                          <button
                            type="button"
                            className="favorite-plan-remove-button"
                            onClick={() => handleRemoveFavoriteTravelPlan(favorite.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="favorite-plans-empty">
                    <h2>No favorite plans yet</h2>
                    <p>Generate a travel plan in Travel Guide, then tap Favorite to save it here.</p>
                  </div>
                )}
              </>
            )}
          </section>
        </section>
      ) : selectedDestinationPlace ? (
        <section className="destination-page">
          <header className="destination-topbar">
            <img className="destination-inline-logo" src={pnglogo} alt="Plan N Go" />
            <nav className="destination-tabs" aria-label="Destination sections">
              {destinationTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`destination-tab-btn ${activeDestinationTab === tab.id ? 'active' : ''}`}
                  onClick={() => {
                    setActiveDestinationTab(tab.id)
                    setHomeAttractionsIndex(0)
                    setHomeFoodIndex(0)
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <div className="destination-account" ref={profileMenuRef}>
              {currentUser ? (
                <>
                  <button
                    type="button"
                    className="profile-trigger"
                    aria-haspopup="menu"
                    aria-expanded={isProfileMenuOpen}
                    aria-label="Open profile menu"
                    onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
                  >
                    {currentUser.avatarUrl && brokenAvatarUrl !== currentUser.avatarUrl ? (
                      <img
                        src={currentUser.avatarUrl}
                        alt={`${getDisplayName(currentUser)} avatar`}
                        onError={() => setBrokenAvatarUrl(currentUser.avatarUrl || '')}
                      />
                    ) : (
                      <span className="profile-initials">{getUserInitials(getDisplayName(currentUser))}</span>
                    )}
                  </button>
                  {isProfileMenuOpen && (
                    <section className="profile-dropdown" role="menu" aria-label="Profile options">
                      <div className="profile-summary">
                        <span className="profile-summary-avatar" aria-hidden="true">
                          {currentUser.avatarUrl && brokenAvatarUrl !== currentUser.avatarUrl ? (
                            <img src={currentUser.avatarUrl} alt="" onError={() => setBrokenAvatarUrl(currentUser.avatarUrl || '')} />
                          ) : (
                            <span className="profile-initials">{getUserInitials(getDisplayName(currentUser))}</span>
                          )}
                        </span>
                        <div className="profile-summary-text">
                          <p className="profile-name">{getDisplayName(currentUser)}</p>
                        </div>
                      </div>
                      <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenTravelChecklist}>
                        <span className="profile-menu-icon-svg" aria-hidden="true">
                          <ChecklistIcon />
                        </span>
                        <span>Travel checklist</span>
                      </button>
                      <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenFavoritePlans}>
                        <span className="profile-menu-icon-svg" aria-hidden="true">
                          <FavoriteHeartIcon filled />
                        </span>
                        <span>Favorite Travel Plan</span>
                      </button>
                      <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenSettings}>
                        <img src={settingIcon} alt="" aria-hidden="true" />
                        <span>Setting &amp; privacy</span>
                      </button>
                      <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenReportProblem}>
                        <img src={problemIcon} alt="" aria-hidden="true" />
                        <span>Report a problem</span>
                      </button>
                      <button
                        type="button"
                        className="profile-menu-item profile-menu-logout"
                        role="menuitem"
                        onClick={openLogoutConfirm}
                      >
                        <img src={logoutIcon} alt="" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </section>
                  )}
                </>
              ) : (
                renderGuestProfileMenu()
              )}
            </div>
          </header>

          <section className="destination-hero">
            {destinationHeroImage?.imageUrl ? (
              <CachedImage
                image={destinationHeroImage}
                alt={destinationHeroImage.altText || `${selectedDestinationPlace} hero`}
                className="destination-hero-image"
              />
            ) : (
              <div className="destination-hero-placeholder" />
            )}
            <h1 className={destinationHeroTitleClass}>{destinationHeroTitle}</h1>
          </section>

          <section className="destination-section">
            {isDestinationLoading && !selectedDestinationContent && <p className="destination-status">Loading destination photos...</p>}
            {destinationError && <p className="destination-status error">{destinationError}</p>}

            {activeDestinationTab === 'home' ? (
              <>
                <header className="destination-section-head">
                  <h2>Popular Attractions</h2>
                  <button
                    type="button"
                    className="destination-back-btn"
                    onClick={() => {
                      setSelectedDestinationPlace('')
                      setIsProfileMenuOpen(false)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    Back to Home
                  </button>
                </header>

                <section className="destination-carousel-section">
                  <button
                    type="button"
                    className="destination-carousel-arrow left"
                    aria-label="Previous attractions"
                    onClick={() => cycleDestinationShowcase(setHomeAttractionsIndex, homeAttractionsImages.length, -1)}
                  >
                    &#8249;
                  </button>
                  <div
                    className="destination-showcase-track"
                    onPointerDown={(event) => handleShowcasePointerDown('attractions', event)}
                    onPointerUp={(event) =>
                      handleShowcasePointerEnd('attractions', homeAttractionsImages.length, setHomeAttractionsIndex, event)
                    }
                    onPointerCancel={() => handleShowcasePointerCancel('attractions')}
                    onPointerLeave={() => handleShowcasePointerCancel('attractions')}
                  >
                    {homeAttractionsShowcase.length > 0 ? (
                      homeAttractionsShowcase.map((item) => (
                        <article
                          key={`${selectedDestinationPlace}-attractions-${selectedDestinationRevision}-${item.key}`}
                          className={`destination-showcase-card offset-${item.offset}`}
                        >
                          <CachedImage
                            image={item}
                            alt={item.altText || `${selectedDestinationPlace} attraction`}
                            className="destination-showcase-image"
                            loading="eager"
                          />
                        </article>
                      ))
                    ) : (
                      <p className="destination-status">Preparing attraction photos...</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="destination-carousel-arrow right"
                    aria-label="Next attractions"
                    onClick={() => cycleDestinationShowcase(setHomeAttractionsIndex, homeAttractionsImages.length, 1)}
                  >
                    &#8250;
                  </button>
                </section>

                <header className="destination-section-head destination-subsection-head">
                  <h2>Food Detective</h2>
                </header>

                <section className="destination-carousel-section">
                  <button
                    type="button"
                    className="destination-carousel-arrow left"
                    aria-label="Previous food recommendations"
                    onClick={() => cycleDestinationShowcase(setHomeFoodIndex, homeFoodImages.length, -1)}
                  >
                    &#8249;
                  </button>
                  <div
                    className="destination-showcase-track"
                    onPointerDown={(event) => handleShowcasePointerDown('food', event)}
                    onPointerUp={(event) => handleShowcasePointerEnd('food', homeFoodImages.length, setHomeFoodIndex, event)}
                    onPointerCancel={() => handleShowcasePointerCancel('food')}
                    onPointerLeave={() => handleShowcasePointerCancel('food')}
                  >
                    {homeFoodShowcase.length > 0 ? (
                      homeFoodShowcase.map((item) => (
                        <article
                          key={`${selectedDestinationPlace}-food-${selectedDestinationRevision}-${item.key}`}
                          className={`destination-showcase-card offset-${item.offset}`}
                        >
                          <CachedImage
                            image={item}
                            alt={item.altText || `${selectedDestinationPlace} food`}
                            className="destination-showcase-image"
                            loading="eager"
                          />
                        </article>
                      ))
                    ) : (
                      <p className="destination-status">Preparing local food photos...</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="destination-carousel-arrow right"
                    aria-label="Next food recommendations"
                    onClick={() => cycleDestinationShowcase(setHomeFoodIndex, homeFoodImages.length, 1)}
                  >
                    &#8250;
                  </button>
                </section>
              </>
            ) : (
              <>
                {activeDestinationTab !== 'travel' && (
                  <header className="destination-section-head">
                    <h2>{activeDestinationMeta.title}</h2>
                    <button
                      type="button"
                      className="destination-back-btn"
                      onClick={() => {
                        setSelectedDestinationPlace('')
                        setIsProfileMenuOpen(false)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      Back to Home
                    </button>
                  </header>
                )}

                {activeDestinationTab === 'attractions' ? (
                  <div className="destination-attractions-grid">
                    {activeSectionImages.length > 0 ? (
                      activeSectionImages.map((item) => (
                        <article
                          key={`${selectedDestinationPlace}-${activeDestinationMeta.section}-${selectedDestinationRevision}-${item._id || `${item.section}-${item.pexelsPhotoId}`}`}
                          className="destination-attraction-card"
                        >
                          <CachedImage
                            image={item}
                            alt={item.altText || `${selectedDestinationPlace} attraction`}
                            className="destination-attraction-image"
                            loading="lazy"
                          />
                          <h3 className="destination-attraction-name">
                            {getDestinationImageTitle(item, `${selectedDestinationPlace} Attraction`)}
                          </h3>
                        </article>
                      ))
                    ) : (
                      <p className="destination-status">Preparing photos for this section...</p>
                    )}
                  </div>
                ) : activeDestinationTab === 'food' ? (
                  <>
                    <section className="food-top-section" aria-labelledby="food-top-title">
                      <div className="food-top-header">
                        <h3 id="food-top-title" className="food-top-title">
                          TOP 10 {selectedDestinationPlace} Must Eat Foods
                        </h3>
                        <div className="food-top-controls" aria-label="Top food carousel controls">
                          <button type="button" className="food-top-arrow" aria-label="Previous food cards" onClick={() => scrollFoodTopTrack(-1)}>
                            &#8249;
                          </button>
                          <button type="button" className="food-top-arrow" aria-label="Next food cards" onClick={() => scrollFoodTopTrack(1)}>
                            &#8250;
                          </button>
                        </div>
                      </div>

                      {topFoodRecommendations.length > 0 ? (
                        <div className="food-top-track" ref={foodTopTrackRef}>
                          {topFoodRecommendations.map((item, index) => (
                            <article
                              key={`${selectedDestinationPlace}-top-food-${selectedDestinationRevision}-${item._id || item.pexelsPhotoId || index}`}
                              className="food-top-card"
                            >
                              {item.localImageUrl || item.imageUrl || item.originalImageUrl ? (
                                <CachedImage
                                  image={item}
                                  alt={item.altText || `${selectedDestinationPlace} must eat food`}
                                  className="food-top-image"
                                  loading={index < 3 ? 'eager' : 'lazy'}
                                />
                              ) : (
                                <div className="food-top-image food-top-image-placeholder" aria-hidden="true" />
                              )}
                              <div className="food-top-card-body">
                                <span className="food-top-rank">#{index + 1}</span>
                                <h4 className="food-top-name">
                                  {item.displayName || getDestinationImageTitle(item, `${selectedDestinationPlace} Food`)}
                                </h4>
                                <p className="food-top-description">
                                  {item.description || `A popular local favorite in ${selectedDestinationPlace}.`}
                                </p>
                                <div className="food-top-meta">
                                  <div>
                                    <span className="food-top-meta-label">Recommended Level:</span>
                                    <span className="destination-food-stars" aria-label={`${item.recommendedStars || 4} star recommendation`}>
                                      {getRecommendedStarsText(item.recommendedStars || 4)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="food-top-meta-label">Price:</span>
                                    <span className="food-top-price">{item.priceRange || 'RM 8 - RM 18'}</span>
                                  </div>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="destination-status">Preparing top local food recommendations...</p>
                      )}
                    </section>

                    <div className="destination-food-grid">
                      {remainingFoodRecommendations.length > 0 ? (
                        remainingFoodRecommendations.map((item) => (
                          <article
                            key={`${selectedDestinationPlace}-${activeDestinationMeta.section}-${selectedDestinationRevision}-${item._id || `${item.section}-${item.pexelsPhotoId}`}`}
                            className="destination-food-card"
                          >
                            {item.localImageUrl || item.imageUrl || item.originalImageUrl ? (
                              <CachedImage
                                image={item}
                                alt={item.altText || `${selectedDestinationPlace} food`}
                                className="destination-food-image"
                                loading="lazy"
                              />
                            ) : (
                              <div className="destination-food-image destination-food-image-placeholder" aria-hidden="true" />
                            )}
                            <div className="destination-food-card-body">
                              <h3 className="destination-food-name">
                                {item.displayName || getDestinationImageTitle(item, `${selectedDestinationPlace} Food`)}
                              </h3>
                              <p className="destination-food-description">{item.description || `A popular local favorite in ${selectedDestinationPlace}.`}</p>
                              <div className="destination-food-meta">
                                <div className="destination-food-meta-block">
                                  <span className="destination-food-meta-label">Recommended Level:</span>
                                  <span className="destination-food-stars" aria-label={`${item.recommendedStars || 4} star recommendation`}>
                                    {getRecommendedStarsText(item.recommendedStars || 4)}
                                  </span>
                                </div>
                                <div className="destination-food-meta-block">
                                  <span className="destination-food-meta-label">Price:</span>
                                  <span className="destination-food-price">{item.priceRange || 'RM 8 - RM 18'}</span>
                                </div>
                              </div>
                            </div>
                          </article>
                        ))
                      ) : topFoodRecommendations.length > 0 ? null : (
                        <p className="destination-status">Preparing photos for this section...</p>
                      )}
                    </div>

                    {foodStreetRecommendations.length > 0 && (
                      <section className="food-street-section" aria-labelledby="food-street-title">
                        <h3 id="food-street-title" className="food-street-title">
                          Food Street Recommendations
                        </h3>
                        <div className="food-street-grid">
                          {foodStreetRecommendations.map((item) => (
                            <article
                              key={`${selectedDestinationPlace}-food-street-${selectedDestinationRevision}-${item._id || item.pexelsPhotoId || item.imageUrl}`}
                              className="food-street-card"
                            >
                              {item.localImageUrl || item.imageUrl || item.originalImageUrl ? (
                                <CachedImage
                                  image={item}
                                  alt={item.altText || `${item.displayName || selectedDestinationPlace} food street`}
                                  className="food-street-image"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="food-street-image food-street-image-placeholder" aria-hidden="true" />
                              )}
                              <div className="food-street-overlay" />
                              <div className="food-street-copy">
                                <h4 className="food-street-name">
                                  {item.displayName || getDestinationImageTitle(item, `${selectedDestinationPlace} Food Street`)}
                                </h4>
                                <p className="food-street-description">
                                  {item.description || `A recommended food street in ${selectedDestinationPlace}.`}
                                </p>
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                ) : activeDestinationTab === 'culture' && selectedCultureHistory ? (
                  <section className="culture-history-panel">
                    <div className="culture-history-block culture-history-timeline-block">
                      <h3 className="culture-history-title">Historical Timeline</h3>
                      <div
                        className={`culture-timeline-grid culture-timeline-count-${Math.min(
                          selectedCultureHistory.timeline.length,
                          6
                        )}`}
                      >
                        <div className="culture-timeline-line" aria-hidden="true" />
                        {selectedCultureHistory.timeline.map((item, index) => (
                          <article
                            key={`${selectedDestinationPlace}-${item.year}`}
                            className={`culture-timeline-card ${index % 2 === 0 ? 'timeline-top' : 'timeline-bottom'}`}
                            style={{ gridColumn: index + 1 }}
                          >
                            <h4>{item.year}</h4>
                            <p>{item.description}</p>
                          </article>
                        ))}
                        {selectedCultureHistory.timeline.map((item, index) => (
                          <span
                            key={`${selectedDestinationPlace}-${item.year}-marker`}
                            className={`culture-timeline-marker ${index % 2 === 0 ? 'timeline-top' : 'timeline-bottom'}`}
                            style={{ gridColumn: index + 1 }}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="culture-history-block culture-heritage-block">
                      <h3 className="culture-history-title">Cultural Heritage</h3>
                      <p className="culture-history-copy">{selectedCultureHistory.culture}</p>
                      {activeSectionImages.length > 0 ? (
                        <div className="culture-heritage-scroller">
                          <div
                            className="culture-heritage-grid"
                            onPointerDown={handleCultureHeritagePointerDown}
                            onPointerMove={handleCultureHeritagePointerMove}
                            onPointerUp={handleCultureHeritagePointerEnd}
                            onPointerCancel={handleCultureHeritagePointerCancel}
                            onPointerLeave={handleCultureHeritagePointerCancel}
                            onDragStart={(event) => event.preventDefault()}
                          >
                            {activeSectionImages.map((item) => (
                            <article
                              key={`${selectedDestinationPlace}-culture-${selectedDestinationRevision}-${item._id || item.pexelsPhotoId || item.subject}`}
                              className="culture-heritage-card"
                            >
                              {item.localImageUrl || item.imageUrl || item.originalImageUrl ? (
                                <CachedImage
                                  image={item}
                                  alt={item.altText || item.displayName || `${selectedDestinationPlace} cultural heritage`}
                                  className="culture-heritage-image"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="culture-heritage-image culture-heritage-image-placeholder" aria-hidden="true" />
                              )}
                              <div className="culture-heritage-card-body">
                                <h4 className="culture-heritage-name">
                                  {item.displayName || getDestinationImageTitle(item, `${selectedDestinationPlace} Heritage`)}
                                </h4>
                                <p className="culture-heritage-description">
                                  {item.description || `A notable cultural heritage site in ${selectedDestinationPlace}.`}
                                </p>
                                <span className="culture-heritage-category">
                                  {item.categoryLabel || '文化遗产'}
                                </span>
                              </div>
                            </article>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="culture-highlight-list">
                            {selectedCultureHistory.highlights.map((highlight) => (
                              <span key={`${selectedDestinationPlace}-${highlight}`} className="culture-highlight-pill">
                                {highlight}
                              </span>
                            ))}
                          </div>
                          <p className="destination-status">Preparing cultural heritage photos...</p>
                        </>
                      )}
                    </div>

                    <div className="culture-history-block culture-activities-block">
                      <header className="culture-activities-head">
                        <h3 className="culture-history-title culture-activities-title">Cultural Activities & Festivals</h3>
                        <p className="culture-activities-intro">{cultureActivitiesIntro}</p>
                      </header>
                      {cultureActivities.length > 0 ? (
                        <div className="culture-activities-grid">
                          {cultureActivities.map((item, index) => (
                            <article
                              key={`${selectedDestinationPlace}-culture-activity-${selectedDestinationRevision}-${item.category || index}-${item._id || item.pexelsPhotoId || item.subject}`}
                              className={`culture-activity-card ${index < 2 ? 'major' : 'minor'}`}
                            >
                              {item.localImageUrl || item.imageUrl || item.originalImageUrl ? (
                                <CachedImage
                                  image={item}
                                  alt={item.altText || item.displayName || `${selectedDestinationPlace} cultural activity`}
                                  className="culture-activity-image"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="culture-activity-image culture-activity-image-placeholder" aria-hidden="true" />
                              )}
                              <div className="culture-activity-overlay" />
                              <div className="culture-activity-copy">
                                <span className="culture-activity-category">{item.categoryLabel || 'Cultural Experience'}</span>
                                <h4 className="culture-activity-name">{item.displayName || item.subject}</h4>
                                <p className="culture-activity-description">{item.description}</p>
                              </div>
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="destination-status">Preparing cultural activities and festival highlights...</p>
                      )}
                    </div>

                  </section>
                ) : activeDestinationTab === 'transport' ? (
                  <section className="transport-estimates-panel" aria-label={`${selectedDestinationPlace} transport estimates`}>
                    <h3 className="transport-panel-title">Transport</h3>
                    {isTransportLoading ? (
                      <p className="destination-status">Loading transport estimates...</p>
                    ) : transportError ? (
                      <p className="destination-status error">{transportError}</p>
                    ) : transportEstimates ? (
                      <>
                        <p className="transport-panel-note">
                          Grab-style taxi estimates use live route distance and time data. Transit stops come from Transitland when available, otherwise from the OpenStreetMap Overpass API.
                        </p>
                        {transportEstimates.transitStopMessage ? (
                          <p className="transport-panel-subnote">{transportEstimates.transitStopMessage}</p>
                        ) : null}
                        {groupedTransportLocations.length ? (
                          <div className="transport-airport-controls">
                            <div className="transport-airport-field">
                              <label htmlFor="transport-origin-select">From</label>
                              <select
                                id="transport-origin-select"
                                value={transportOriginId || transportEstimates.selectedTransportOriginId || ''}
                                onChange={(event) => setTransportOriginId(event.target.value)}
                              >
                                {groupedTransportLocations.map((group) => (
                                  <optgroup key={`${selectedDestinationPlace}-origin-group-${group.category}`} label={group.category}>
                                    {group.options.map((location) => (
                                      <option key={`${selectedDestinationPlace}-origin-${location.id}`} value={location.id}>
                                        {location.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </div>
                            <div className="transport-airport-field">
                              <label htmlFor="transport-destination-select">To</label>
                              <select
                                id="transport-destination-select"
                                value={transportDestinationId || transportEstimates.selectedTransportDestinationId || ''}
                                onChange={(event) => setTransportDestinationId(event.target.value)}
                              >
                                {groupedTransportLocations.map((group) => (
                                  <optgroup key={`${selectedDestinationPlace}-destination-group-${group.category}`} label={group.category}>
                                    {group.options.map((location) => (
                                      <option key={`${selectedDestinationPlace}-destination-${location.id}`} value={location.id}>
                                        {location.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </div>
                          </div>
                        ) : null}
                        {isSameTransportSelection ? (
                          <p className="transport-panel-subnote">Choose different From and To locations to get a taxi estimate.</p>
                        ) : null}
                        {isShowingCachedTransportEstimates ? (
                          <p className="transport-panel-subnote">Showing the latest saved TaxiScrape quote because no new live quote is available right now.</p>
                        ) : null}
                        {!isSameTransportSelection && displayedTransportEstimates.length ? (
                        <div className="transport-card-grid">
                          {displayedTransportEstimates.map((route) => (
                            <article className="transport-route-card" key={`${selectedDestinationPlace}-transport-${route.id}`}>
                              <div className="transport-route-icon" aria-hidden="true">
                                🚗
                              </div>
                              <div className="transport-route-divider" aria-hidden="true" />
                              <h4>{route.title}</h4>
                              <p className="transport-route-mode">{route.grabServiceName || `Grab / ${route.mode}`}</p>

                              <div className="transport-route-path">
                                <span>{route.originName}</span>
                                <span aria-hidden="true">→</span>
                                <span>{route.destinationName}</span>
                              </div>

                              <div className="transport-route-stats">
                                <div>
                                  <span>Grab Estimate</span>
                                  <strong>{route.fareRange}</strong>
                                </div>
                                <div>
                                  <span>Distance</span>
                                  <strong>{route.distance}</strong>
                                </div>
                                <div>
                                  <span>Travel Time</span>
                                  <strong>{route.duration}</strong>
                                </div>
                              </div>

                              <p className="transport-route-source">{route.source}</p>
                            </article>
                          ))}
                        </div>
                        ) : !isSameTransportSelection ? (
                          <p className="destination-status">No TaxiScrape API quotes are available right now.</p>
                        ) : null}

                        <section className="transport-bus-panel" aria-labelledby="transport-bus-title">
                          <h4 id="transport-bus-title">Nearby LRT / MRT &amp; Bus Stops</h4>
                          {transportEstimates.busStops?.length ? (
                            <div className="transport-bus-grid">
                              {transportEstimates.busStops.map((stop) => (
                                <article className="transport-bus-card" key={`${selectedDestinationPlace}-bus-${stop.id}`}>
                                  <span className="transport-bus-icon" aria-hidden="true">
                                    {stop.mode?.toLowerCase().includes('bus') ? '🚌' : '🚆'}
                                  </span>
                                  <div>
                                    <h5>{stop.name}</h5>
                                    <p>{stop.mode || 'Transit Stop'} · {stop.operator}</p>
                                    {stop.distance && <strong>{stop.distance} from selected destination</strong>}
                                  </div>
                                </article>
                              ))}
                            </div>
                          ) : (
                            <p className="destination-status">No nearby transit stops found for this destination.</p>
                          )}
                        </section>

                        <section className="transport-hotels-panel" aria-labelledby="transport-hotels-title">
                          <h4 id="transport-hotels-title">Accommodation Recommendations</h4>
                          {transportEstimates.hotelDebug?.fallbackUsed ? (
                            <p className="transport-panel-subnote">
                              Hotel live data fallback was used.
                              {transportEstimates.hotelDebug.failureStage
                                ? ` Stage: ${transportEstimates.hotelDebug.failureStage}.`
                                : ''}
                              {transportEstimates.hotelDebug.failureMessage
                                ? ` ${transportEstimates.hotelDebug.failureMessage}`
                                : ''}
                            </p>
                          ) : null}
                          {transportEstimates.recommendedHotels?.length ? (
                            <div className="transport-hotels-list">
                              {transportEstimates.recommendedHotels.map((hotel, index) => (
                                <article
                                  className={`transport-hotel-card ${index % 2 === 1 ? 'reverse' : ''}`}
                                  key={`${selectedDestinationPlace}-hotel-${hotel.id || hotel.name || index}`}
                                >
                                  <div className="transport-hotel-media">
                                    {hotel.localImageUrl || hotel.imageUrl || hotel.originalImageUrl ? (
                                      <CachedImage
                                        image={hotel}
                                        alt={hotel.name || `${selectedDestinationPlace} hotel`}
                                        className="transport-hotel-image"
                                        loading={index < 2 ? 'eager' : 'lazy'}
                                      />
                                    ) : (
                                      <div className="transport-hotel-image transport-hotel-image-placeholder" aria-hidden="true" />
                                    )}
                                  </div>

                                  <div className="transport-hotel-content">
                                    <h5>{hotel.name}</h5>
                                    <p className="transport-hotel-rating">
                                      <span aria-hidden="true">★</span> {formatHotelRatingValue(hotel.rating)}
                                      {formatHotelReviewCount(hotel.reviewCount) ? ` · ${formatHotelReviewCount(hotel.reviewCount)}` : ''}
                                    </p>
                                    <p className="transport-hotel-location">
                                      Location: {hotel.address || selectedDestinationPlace}
                                    </p>

                                    <div className="transport-hotel-chips">
                                      {Array.isArray(hotel.amenities) && hotel.amenities.length
                                        ? hotel.amenities.map((amenity) => (
                                            <span key={`${hotel.id || hotel.name}-${amenity}`}>{amenity}</span>
                                          ))
                                        : (
                                            <>
                                              {hotel.vendor ? <span>{hotel.vendor}</span> : null}
                                              {hotel.telephone ? <span>{hotel.telephone}</span> : null}
                                              <span>{hotel.source || 'Curated recommendation'}</span>
                                            </>
                                          )}
                                    </div>

                                    <p className="transport-hotel-price">
                                      {hotel.price ? `From ${hotel.price}` : 'Price unavailable right now'}
                                    </p>
                                  </div>
                                </article>
                              ))}
                            </div>
                          ) : (
                            <p className="destination-status">No hotel recommendations are available right now.</p>
                          )}
                        </section>
                      </>
                    ) : (
                      <p className="destination-status">Loading transport estimates...</p>
                    )}
                  </section>
                ) : activeDestinationTab === 'travel' ? (
                  <section className="travel-guide-panel" aria-label={`${selectedDestinationPlace} travel guide planner`}>
                    <header className="travel-guide-controls-head">
                      <span className="travel-guide-controls-kicker">Smart Trip Builder</span>
                      <h3>{selectedDestinationPlace} Travel Planner</h3>
                      <p>Set your dates, choose your trip length, and let Gemini sketch a polished day-by-day route.</p>
                    </header>

                    <div className="travel-guide-topline">
                      <div className="travel-guide-route-group">
                        <label className="travel-guide-route-label" htmlFor="travel-start-date">
                          FROM:
                        </label>
                        <input
                          id="travel-start-date"
                          type="date"
                          className="travel-guide-date-input"
                          min={todayDateValue}
                          value={travelStartDate}
                          onChange={(event) => {
                            const nextValue = event.target.value
                            setTravelStartDate(nextValue)
                            setTravelPlan(null)
                            setTravelPlanError('')
                            setSelectedTravelPlanDayIndex(0)

                            const plannedDays = Number(tripLengthDays)

                            if (nextValue && Number.isInteger(plannedDays) && plannedDays > 0) {
                              setTravelEndDate(addDaysToDateInputValue(nextValue, Math.max(plannedDays - 1, 0)))
                              setTravelPlanPrompt('')
                            } else if (travelEndDate && nextValue && travelEndDate < nextValue) {
                              setTravelEndDate(nextValue)
                              setTravelPlanPrompt('')
                            } else if (!tripLengthDays) {
                              setTravelPlanPrompt('Enter how many days you want, then the TO date will update automatically.')
                            }
                          }}
                        />
                      </div>
                      <div className="travel-guide-route-group">
                        <label className="travel-guide-route-label" htmlFor="travel-end-date">
                          TO:
                        </label>
                        <input
                          id="travel-end-date"
                          type="date"
                          className="travel-guide-date-input"
                          min={travelEndMinDate}
                          value={travelEndDate}
                          onChange={(event) => {
                            const nextValue = event.target.value
                            setTravelEndDate(nextValue)
                            setTravelPlan(null)
                            setTravelPlanError('')
                            setTravelPlanPrompt('')
                            setSelectedTravelPlanDayIndex(0)

                            const nextTripLength = getTripLengthFromDates(travelStartDate, nextValue)

                            if (nextTripLength?.days) {
                              setTripLengthDays(String(nextTripLength.days))
                            }
                          }}
                        />
                      </div>
                    </div>

                    <div className="travel-guide-duration-row" aria-label="Trip length input">
                      <label className="travel-guide-duration-input-group" htmlFor="travel-trip-length-days">
                        <span className="travel-guide-duration-input-label">Trip Length</span>
                        <div className="travel-guide-duration-input-shell">
                          <input
                            id="travel-trip-length-days"
                            type="number"
                            min="1"
                            step="1"
                            inputMode="numeric"
                            className="travel-guide-duration-input"
                            placeholder="How many days?"
                            value={tripLengthDays}
                            onChange={(event) => handleTripLengthDaysChange(event.target.value)}
                          />
                          <span className="travel-guide-duration-input-unit">days</span>
                        </div>
                      </label>
                    </div>

                    <article className="travel-guide-day-frame">
                      <div className="travel-guide-cta-row">
                        <div className="travel-guide-meta-copy">
                          <span className="travel-guide-ai-badge">Gemini AI Itinerary</span>
                          <p>
                            {activeTravelDurationLabel
                              ? `${selectedDestinationPlace} - ${activeTravelDurationLabel}`
                              : `Choose your dates and let AI sketch a fun ${selectedDestinationPlace} escape.`}
                          </p>
                        </div>
                        <div className="travel-guide-action-buttons">
                          <button
                            type="button"
                            className="travel-guide-generate-button"
                            onClick={handleGenerateTravelPlan}
                            disabled={isTravelPlanLoading}
                          >
                            {isTravelPlanLoading ? 'Generating...' : 'Try AI Generate Plan'}
                          </button>
                          {travelPlan ? (
                            <button
                              type="button"
                              className={`travel-guide-favorite-button ${isCurrentTravelPlanFavorited ? 'is-saved' : ''}`}
                              onClick={handleSaveFavoriteTravelPlan}
                              disabled={isSavingFavoritePlan || isCurrentTravelPlanFavorited}
                              aria-label={isCurrentTravelPlanFavorited ? 'Travel plan saved to favorites' : 'Save travel plan to favorites'}
                            >
                              <FavoriteHeartIcon filled={isCurrentTravelPlanFavorited} />
                              <span>{isSavingFavoritePlan ? 'Saving...' : isCurrentTravelPlanFavorited ? 'Saved' : 'Favorite'}</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {favoritePlanActionMessage ? (
                        <p className="travel-guide-inline-message">{favoritePlanActionMessage}</p>
                      ) : null}

                      {travelPlanError ? <p className="travel-guide-inline-message error">{travelPlanError}</p> : null}
                      {!travelPlan && travelPlanPrompt ? (
                        <p className="travel-guide-inline-message">{travelPlanPrompt}</p>
                      ) : null}

                      {!travelPlan ? (
                        <div className="travel-guide-empty-state">
                          <h3>No day blocks yet</h3>
                          <p>
                            {selectedDestinationPlace
                              ? `Want a cheeky, useful ${selectedDestinationPlace} plan with hotel ideas, breakfast spots, sightseeing stops and night activities?`
                              : 'Pick a destination and dates to start your AI travel plan.'}
                          </p>
                          <p className="travel-guide-empty-state-subtle">
                            No more default Day 1 filler. Once you choose dates, tap the button and I will build a real itinerary for you.
                          </p>
                        </div>
                      ) : selectedTravelPlanDay ? (
                        <TravelPlanItineraryPanel
                          plan={travelPlan}
                          destinationLabel={selectedDestinationPlace}
                          selectedDayIndex={selectedTravelPlanDayIndex}
                          onDayChange={handleTravelPlanDayChange}
                          keyPrefix={`${selectedDestinationPlace}-travel-plan`}
                        />
                      ) : null}
                    </article>

                    <section className="travel-insights-panel" aria-label="Weather forecast and exchange rate">
                      <h3 className="travel-insights-title">Weather Forecast &amp; Exchange Rate</h3>

                      <article className="travel-weather-dashboard">
                        {isTravelInsightsLoading ? (
                          <p className="destination-status">Loading weather forecast...</p>
                        ) : travelInsightsError ? (
                          <p className="destination-status error">{travelInsightsError}</p>
                        ) : travelWeatherForecast.length && selectedTravelForecast ? (
                          <>
                            <div className="travel-weather-day-tabs" role="tablist" aria-label="Weather forecast days">
                              {travelWeatherForecast.map((entry, index) => (
                                <button
                                  key={`${selectedDestinationPlace}-weather-tab-${entry.date}`}
                                  type="button"
                                  role="tab"
                                  aria-selected={index === selectedTravelForecastIndex}
                                  className={`travel-weather-day-tab ${index === selectedTravelForecastIndex ? 'active' : ''}`}
                                  onClick={() => setSelectedTravelForecastIndex(index)}
                                >
                                  <span>{entry.displayDate}</span>
                                  <strong>{Number.isFinite(entry.temperatureC) ? `${entry.temperatureC}\u00b0` : '--'}</strong>
                                </button>
                              ))}
                            </div>

                            <div className="travel-weather-main-grid">
                              <div className="travel-weather-current-column">
                                <div className={`travel-weather-hero weather-theme-${selectedTravelForecastTheme}`}>
                                  {selectedTravelForecastVideo && (
                                    <video
                                      className="travel-weather-hero-video"
                                      autoPlay
                                      muted
                                      loop
                                      playsInline
                                      aria-hidden="true"
                                    >
                                      <source src={selectedTravelForecastVideo} type="video/mp4" />
                                    </video>
                                  )}
                                  <div className="travel-weather-hero-overlay" aria-hidden="true" />
                                  <div className="travel-weather-hero-copy">
                                    <div className="travel-weather-hero-meta">
                                      <span>{selectedTravelForecast.displayDate}</span>
                                      <span>{selectedTravelForecast.displayTime || 'Latest API update'}</span>
                                    </div>
                                    <p className="travel-weather-location">
                                      {getTravelWeatherLocationLabel(
                                        selectedTravelForecast.location,
                                        selectedDestinationPlace
                                      )}
                                    </p>
                                    <p className="travel-weather-hero-temp">
                                      {Number.isFinite(selectedTravelForecast.temperatureC)
                                        ? `${selectedTravelForecast.temperatureC}\u00b0`
                                        : '--'}
                                    </p>
                                    <p className="travel-weather-hero-summary">{selectedTravelForecast.summary}</p>
                                    <p className="travel-weather-hero-feels">
                                      Feels like{' '}
                                      {Number.isFinite(selectedTravelForecast.feelsLikeC)
                                        ? `${selectedTravelForecast.feelsLikeC}\u00b0`
                                        : 'N/A'}
                                    </p>
                                  </div>
                                </div>

                                <div className="travel-weather-metrics">
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Wind</span>
                                    <strong>
                                      {formatTravelWind(selectedTravelForecast.windSpeed, selectedTravelForecast.windDirection)}
                                    </strong>
                                  </div>
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Humidity</span>
                                    <strong>{formatTravelMetricValue(selectedTravelForecast.humidity, '%')}</strong>
                                  </div>
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Visibility</span>
                                    <strong>{formatTravelMetricValue(selectedTravelForecast.visibilityKm, 'km')}</strong>
                                  </div>
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Pressure</span>
                                    <strong>{formatTravelMetricValue(selectedTravelForecast.pressure, ' hPa')}</strong>
                                  </div>
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Clouds</span>
                                    <strong>{formatTravelMetricValue(selectedTravelForecast.cloudiness, '%')}</strong>
                                  </div>
                                  <div className="travel-weather-metric">
                                    <span className="travel-weather-metric-label">Rain</span>
                                    <strong>
                                      {Number.isFinite(selectedTravelForecast.precipitationMm)
                                        ? `${selectedTravelForecast.precipitationMm} mm`
                                        : 'N/A'}
                                    </strong>
                                  </div>
                                </div>
                              </div>

                              <div className="travel-weather-hourly-column">
                                <h4 className="travel-weather-hourly-title">{selectedTravelForecastTitle}</h4>
                                {selectedTravelForecastChart ? (
                                  <>
                                    <div className="travel-weather-chart-wrap">
                                      <svg
                                        className="travel-weather-chart"
                                        viewBox={`0 0 ${selectedTravelForecastChart.chartWidth} ${selectedTravelForecastChart.chartHeight}`}
                                        preserveAspectRatio="none"
                                        aria-hidden="true"
                                      >
                                        <polygon
                                          className="travel-weather-chart-area"
                                          points={selectedTravelForecastChart.areaPoints}
                                        />
                                        <polyline
                                          className="travel-weather-chart-line"
                                          points={selectedTravelForecastChart.polylinePoints}
                                        />
                                      </svg>
                                    </div>
                                    <div className="travel-weather-hourly-row">
                                      {(selectedTravelForecast.hourly || []).map((hourEntry) => (
                                        <div
                                          className="travel-weather-hour"
                                          key={`${selectedTravelForecast.date}-${hourEntry.time}`}
                                        >
                                          <span className="travel-weather-hour-time">{hourEntry.displayTime}</span>
                                          <span className="travel-weather-hour-icon" aria-hidden="true">
                                            {getOpenWeatherIconUrl(hourEntry.iconCode) ? (
                                              <img src={getOpenWeatherIconUrl(hourEntry.iconCode)} alt="" />
                                            ) : (
                                              getTravelWeatherIcon(hourEntry.summary)
                                            )}
                                          </span>
                                          <span className="travel-weather-hour-pop">{hourEntry.precipitationProbability}%</span>
                                          <strong className="travel-weather-hour-temp">
                                            {Number.isFinite(hourEntry.temperatureC) ? `${hourEntry.temperatureC}\u00b0` : '--'}
                                          </strong>
                                        </div>
                                      ))}
                                    </div>
                                  </>
                                ) : (
                                  <p className="destination-status">Hourly forecast is unavailable right now.</p>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="destination-status">Weather forecast is unavailable right now.</p>
                        )}
                      </article>

                      <article className="travel-info-card travel-exchange-card">
                        <div className="travel-info-card-body">
                          {isTravelInsightsLoading ? (
                            <p className="destination-status">Loading exchange rate...</p>
                          ) : travelInsightsError ? (
                            <p className="destination-status error">{travelInsightsError}</p>
                          ) : normalizedTravelExchangeRate ? (
                            <>
                              <p className="travel-exchange-source">
                                1 {normalizedTravelExchangeRate.baseLabel} equals
                              </p>
                              <p className="travel-exchange-value">{normalizedTravelExchangeRate.displayRate}</p>
                              <h4 className="travel-exchange-target">{normalizedTravelExchangeRate.targetLabel}</h4>
                              <p className="travel-exchange-updated">
                                {normalizedTravelExchangeRate.updatedAt || 'Latest exchange rate'}
                              </p>

                              <div className="travel-exchange-bars">
                                <div className="travel-exchange-bar">
                                  <span className="travel-exchange-bar-fill" aria-hidden="true" />
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    inputMode="decimal"
                                    className="travel-exchange-bar-input"
                                    value={travelBaseAmount}
                                    onChange={(event) => {
                                      const nextValue = event.target.value
                                      setTravelBaseAmount(nextValue)

                                      const rate = Number(normalizedTravelExchangeRate.rate)
                                      const parsedValue = Number(nextValue)

                                      if (!nextValue || !Number.isFinite(parsedValue) || !Number.isFinite(rate)) {
                                        setTravelTargetAmount('')
                                        return
                                      }

                                      setTravelTargetAmount(formatExchangeAmount(parsedValue * rate))
                                    }}
                                    onBlur={() => {
                                      if (!travelBaseAmount.trim() && Number.isFinite(travelExchangeRateValue) && travelExchangeRateValue > 0) {
                                        setTravelBaseAmount('1')
                                        setTravelTargetAmount(formatExchangeAmount(travelExchangeRateValue))
                                      }
                                    }}
                                  />
                                  <label className="travel-exchange-bar-select-shell">
                                    <span className="sr-only">Select source currency</span>
                                    <select
                                      className="travel-exchange-bar-select"
                                      value={effectiveTravelBaseCurrency}
                                      onChange={(event) => setTravelBaseCurrency(event.target.value)}
                                    >
                                      {travelExchangeCountryOptions.map((option) => (
                                        <option key={`base-${option.currencyCode}`} value={option.currencyCode}>
                                          {option.country} ({option.currencyCode})
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>
                                <div className="travel-exchange-bar">
                                  <span className="travel-exchange-bar-fill" aria-hidden="true" />
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    inputMode="decimal"
                                    className="travel-exchange-bar-input"
                                    value={travelTargetAmount}
                                    onChange={(event) => {
                                      const nextValue = event.target.value
                                      setTravelTargetAmount(nextValue)

                                      const rate = Number(normalizedTravelExchangeRate.rate)
                                      const parsedValue = Number(nextValue)

                                      if (!nextValue || !Number.isFinite(parsedValue) || !Number.isFinite(rate) || rate === 0) {
                                        setTravelBaseAmount('')
                                        return
                                      }

                                      setTravelBaseAmount(formatExchangeAmount(parsedValue / rate))
                                    }}
                                    onBlur={() => {
                                      if (!travelTargetAmount.trim() && Number.isFinite(travelExchangeRateValue) && travelExchangeRateValue > 0) {
                                        setTravelBaseAmount('1')
                                        setTravelTargetAmount(formatExchangeAmount(travelExchangeRateValue))
                                      }
                                    }}
                                  />
                                  <span className="travel-exchange-bar-label">{normalizedTravelExchangeRate.targetLabel}</span>
                                </div>
                              </div>
                            </>
                          ) : (
                            <p className="destination-status">Exchange rate is unavailable right now.</p>
                          )}
                        </div>
                      </article>
                    </section>

                    {practicalTravelTips && (
                      <>
                        <section className="travel-practical-panel" aria-label={`Practical travel tips for ${practicalTravelTips.placeLabel}`}>
                          <h3 className="travel-practical-title">Practical Travel Tips ({practicalTravelTips.placeLabel})</h3>

                          <div className="travel-practical-grid">
                            <article className="travel-practical-card">
                              <img className="travel-practical-card-icon" src={cardIcon} alt="" aria-hidden="true" />
                              <h4>Cashless Payment</h4>
                              <div className="travel-practical-card-divider" aria-hidden="true" />
                              <div className="travel-practical-items travel-practical-items-centered">
                                {practicalTravelTips.cashless.map((item) => (
                                  <div className="travel-practical-item" key={`${practicalTravelTips.placeLabel}-cashless-${item.method}`}>
                                    <p className="travel-practical-item-name">{item.method}</p>
                                    <p className="travel-practical-item-detail">{item.detail}</p>
                                  </div>
                                ))}
                              </div>
                              <p className="travel-practical-tip">
                                <em>Tip: {practicalTravelTips.cashTip}</em>
                              </p>
                            </article>

                            <article className="travel-practical-card">
                              <img className="travel-practical-card-icon" src={phoneIcon} alt="" aria-hidden="true" />
                              <h4>Useful Apps</h4>
                              <div className="travel-practical-card-divider" aria-hidden="true" />
                              <div className="travel-practical-items travel-practical-items-centered">
                                {practicalTravelTips.apps.map((app) => (
                                  <div className="travel-practical-item" key={`${practicalTravelTips.placeLabel}-app-${app.name}`}>
                                    <p className="travel-practical-item-name">{app.name}</p>
                                    <p className="travel-practical-item-detail">{app.detail}</p>
                                  </div>
                                ))}
                              </div>
                            </article>

                            <article className="travel-practical-card travel-practical-card-etiquette">
                              <img className="travel-practical-card-icon" src={cultureIcon} alt="" aria-hidden="true" />
                              <h4>Cultural Etiquette</h4>
                              <div className="travel-practical-card-divider" aria-hidden="true" />
                              <ul className="travel-practical-etiquette-list">
                                {practicalTravelTips.etiquette.map((rule) => (
                                  <li key={`${practicalTravelTips.placeLabel}-etiquette-${rule}`}>{rule}</li>
                                ))}
                              </ul>
                            </article>
                          </div>
                        </section>

                        {renderSiteFooter('destination-footer')}
                      </>
                    )}
                  </section>
                ) : activeDestinationTab === 'flight' ? (
                  <section className="flight-search-panel" aria-label={`${selectedDestinationPlace} flight search`}>
                    <div className="flight-search-card">
                      <div className="flight-search-copy">
                        <span className="flight-search-eyebrow">SerpApi Google Flights</span>
                        <h3>Find flights to {selectedDestinationPlace}</h3>
                        <p>
                          Choose your origin country, outbound date, and return date. The destination stays fixed to
                          this page, and results are split into outbound and return flights.
                        </p>
                      </div>

                      <form className="flight-search-form" onSubmit={handleFlightSearchSubmit}>
                        <label className="flight-search-field" htmlFor="flight-from-country">
                          <span>From</span>
                          <select
                            id="flight-from-country"
                            value={flightFromCountry}
                            onChange={(event) => setFlightFromCountry(event.target.value)}
                          >
                            {flightOriginCountryOptions.map((country) => (
                              <option key={country.value} value={country.value}>
                                {country.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flight-search-field" htmlFor="flight-to-destination">
                          <span>To</span>
                          <input id="flight-to-destination" type="text" value={selectedDestinationPlace} readOnly />
                        </label>

                        <label className="flight-search-field" htmlFor="flight-start-date">
                          <span>Outbound Date</span>
                          <input
                            id="flight-start-date"
                            type="date"
                            min={todayDateValue}
                            value={flightStartDate}
                            onChange={(event) => {
                              const nextValue = event.target.value
                              setFlightStartDate(nextValue)

                              if (flightEndDate && nextValue && flightEndDate < nextValue) {
                                setFlightEndDate(nextValue)
                              }
                            }}
                          />
                        </label>

                        <label className="flight-search-field" htmlFor="flight-end-date">
                          <span>Return Date</span>
                          <input
                            id="flight-end-date"
                            type="date"
                            min={flightEndMinDate}
                            value={flightEndDate}
                            onChange={(event) => setFlightEndDate(event.target.value)}
                          />
                        </label>

                        <button type="submit" className="flight-search-submit" disabled={isFlightLoading}>
                          {isFlightLoading ? 'Searching...' : 'Search Flights'}
                        </button>
                      </form>
                    </div>

                    {flightError && <p className="destination-status error">{flightError}</p>}

                    {flightSearchResults && (
                      <div className="flight-results-panel">
                        <div className="flight-results-head">
                          <div>
                            <span className="flight-results-route">
                              {flightSearchResults.originAirport?.iata} ⇄ {flightSearchResults.destinationAirport?.iata}
                            </span>
                            <h3>
                              {flightSearchResults.fromCountry} to {flightSearchResults.destination}
                            </h3>
                            <p>
                              Outbound {flightSearchResults.outboundDate} · Return {flightSearchResults.returnDate}
                            </p>
                          </div>
                          <span className="flight-results-count">
                            {(flightSearchResults.outbound?.flights?.length || 0) +
                              (flightSearchResults.return?.flights?.length || 0)}{' '}
                            flights
                          </span>
                        </div>

                        {flightSearchResults.priceNote && (
                          <p className="flight-results-note">{flightSearchResults.priceNote}</p>
                        )}
                        {flightSearchResults.apiNote && (
                          <p className="flight-results-note">{flightSearchResults.apiNote}</p>
                        )}
                        {[
                          flightSearchResults.outbound,
                          flightSearchResults.return
                        ]
                          .filter(Boolean)
                          .map((leg) => (
                            <section className="flight-leg-section" key={leg.label} aria-label={`${leg.label} flights`}>
                              <div className="flight-leg-head">
                                <div>
                                  <span className="flight-results-route">{leg.route}</span>
                                  <h4>{leg.label}</h4>
                                  <p>Travel date: {leg.date}</p>
                                </div>
                                <span className="flight-results-count">{leg.flights?.length || 0} flights</span>
                              </div>

                              {leg.flights?.length ? (
                                <div className="flight-results-grid">
                                  {leg.flights.map((flight, index) => (
                                    <article className="flight-result-card" key={`${leg.label}-${flight.id}-${index}`}>
                                      <div className="flight-result-topline">
                                        <span className="flight-airline">{flight.airline}</span>
                                        {flight.flightNumber && <span className="flight-number">{flight.flightNumber}</span>}
                                      </div>
                                      <div className="flight-result-main">
                                        <div>
                                          <span>Departure</span>
                                          <strong>{flight.departureTime || 'Time TBA'}</strong>
                                          <p>{flight.departureDate || 'Date TBA'}</p>
                                        </div>
                                        <div className="flight-result-arrow" aria-hidden="true">
                                          →
                                        </div>
                                        <div>
                                          <span>Arrival</span>
                                          <strong>{flight.arrivalTime || 'Time TBA'}</strong>
                                          <p>{flight.arrivalDate || flight.departureDate || 'Date TBA'}</p>
                                        </div>
                                      </div>
                                      <div className="flight-result-footer">
                                        <span>{flight.status}</span>
                                        <strong>{flight.priceRange}</strong>
                                      </div>
                                    </article>
                                  ))}
                                </div>
                              ) : (
                                <p className="destination-status">
                                  No SerpApi Google Flights results were found for this {leg.label.toLowerCase()} route.
                                </p>
                              )}
                            </section>
                          ))}
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="destination-gallery">
                    {activeSectionImages.length > 0 ? (
                      activeSectionImages.map((item) => (
                        <CachedImage
                          key={`${selectedDestinationPlace}-${activeDestinationMeta.section}-${selectedDestinationRevision}-${item._id || `${item.section}-${item.pexelsPhotoId}`}`}
                          image={item}
                          alt={item.altText || `${selectedDestinationPlace} ${activeDestinationMeta.title}`}
                          className="destination-gallery-item"
                          loading="lazy"
                        />
                      ))
                    ) : (
                      <p className="destination-status">Preparing photos for this section...</p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {(activeDestinationTab === 'attractions' ||
            activeDestinationTab === 'food' ||
            activeDestinationTab === 'culture' ||
            activeDestinationTab === 'transport' ||
            activeDestinationTab === 'flight') &&
            renderSiteFooter('destination-footer')}
        </section>
      ) : (
        <>
          <section className="first-page" style={{ opacity: firstPageOpacity }}>
            <div className="first-page-visual">
              <img className="first-page-homepage" src={homepage} alt="" />
              <img className="first-page-plane" src={aeroplane} alt="Aeroplane" />
            </div>
          </section>

          <section
            className="hero-panel"
            style={{
              opacity: secondPageOpacity,
              transform: `translateY(${secondPageLift.toFixed(2)}px)`
            }}
          >
            <header className="top-row">
              <nav className="auth-links" aria-label="Account actions">
                {currentUser ? (
                  <div className="profile-menu" ref={profileMenuRef}>
                    <button
                      type="button"
                      className="profile-trigger"
                      aria-haspopup="menu"
                      aria-expanded={isProfileMenuOpen}
                      aria-label="Open profile menu"
                      onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
                    >
                      {currentUser.avatarUrl && brokenAvatarUrl !== currentUser.avatarUrl ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={`${getDisplayName(currentUser)} avatar`}
                          onError={() => setBrokenAvatarUrl(currentUser.avatarUrl || '')}
                        />
                      ) : (
                        <span className="profile-initials">{getUserInitials(getDisplayName(currentUser))}</span>
                      )}
                    </button>

                    {isProfileMenuOpen && (
                      <section className="profile-dropdown" role="menu" aria-label="Profile options">
                        <div className="profile-summary">
                          <span className="profile-summary-avatar" aria-hidden="true">
                            {currentUser.avatarUrl && brokenAvatarUrl !== currentUser.avatarUrl ? (
                              <img src={currentUser.avatarUrl} alt="" onError={() => setBrokenAvatarUrl(currentUser.avatarUrl || '')} />
                            ) : (
                              <span className="profile-initials">{getUserInitials(getDisplayName(currentUser))}</span>
                            )}
                          </span>
                          <div className="profile-summary-text">
                            <p className="profile-name">{getDisplayName(currentUser)}</p>
                          </div>
                        </div>

                        <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenTravelChecklist}>
                        <span className="profile-menu-icon-svg" aria-hidden="true">
                          <ChecklistIcon />
                        </span>
                        <span>Travel checklist</span>
                      </button>
                      <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenFavoritePlans}>
                          <span className="profile-menu-icon-svg" aria-hidden="true">
                            <FavoriteHeartIcon filled />
                          </span>
                          <span>Favorite Travel Plan</span>
                        </button>
                        <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenSettings}>
                          <img src={settingIcon} alt="" aria-hidden="true" />
                          <span>Setting &amp; privacy</span>
                        </button>
                        <button type="button" className="profile-menu-item" role="menuitem" onClick={handleOpenReportProblem}>
                          <img src={problemIcon} alt="" aria-hidden="true" />
                          <span>Report a problem</span>
                        </button>
                        <button
                          type="button"
                          className="profile-menu-item profile-menu-logout"
                          role="menuitem"
                          onClick={openLogoutConfirm}
                        >
                          <img src={logoutIcon} alt="" aria-hidden="true" />
                          <span>Log out</span>
                        </button>
                      </section>
                    )}
                  </div>
                ) : (
                  <div className="profile-menu" ref={profileMenuRef}>
                    {renderGuestProfileMenu()}
                  </div>
                )}
              </nav>
            </header>

            <div className="hero-visual">
              <img className="hero-homepage" src={homepage} alt="" />
              <img className="hero-plane" src={aeroplane} alt="Aeroplane" />
            </div>

            <form className="search-panel" aria-label="Trip search">
              <label className="entry-item">
                <span className="entry-label">Country</span>
                <span className="country-select-group">
                  <select
                    value={selectedCountry}
                    className="entry-field country-field"
                    onChange={(event) => {
                      setSelectedCountry(event.target.value)
                      setSelectedState('')
                    }}
                  >
                    <option value="" disabled>
                      Select destination
                    </option>
                    <option value="malaysia">Malaysia</option>
                    <option value="singapore">Singapore</option>
                  </select>

                  {selectedCountry && (
                    <select
                      value={selectedState}
                      className="entry-field state-field"
                      onChange={(event) => setSelectedState(event.target.value)}
                    >
                      <option value="" disabled>
                        Select state
                      </option>
                      {stateOptions.map((stateOption) => (
                        <option key={stateOption} value={stateOption}>
                          {stateOption}
                        </option>
                      ))}
                    </select>
                  )}
                </span>
              </label>
            </form>

            {!selectedCountry && (
              <div className="destination-cards">
                <button
                  type="button"
                  className="destination-btn"
                  onClick={() => {
                    setSelectedCountry('malaysia')
                    setSelectedState('')
                  }}
                >
                  <img src={malaysiaimage} alt="Malaysia destination" />
                </button>
                <button
                  type="button"
                  className="destination-btn"
                  onClick={() => {
                    setSelectedCountry('singapore')
                    setSelectedState('')
                  }}
                >
                  <img src={singaporeimage} alt="Singapore destination" />
                </button>
              </div>
            )}

            <section className="recommendations-section" aria-labelledby="recommendations-title">
              <h2 id="recommendations-title" className="recommendations-title">
                {recommendationTitle}
              </h2>

              <div className="recommendation-list">
                {recommendationPlaces.map((featuredPlace) => (
                  <button
                    key={featuredPlace}
                    type="button"
                    className="recommendation-card"
                    aria-label={`View ${featuredPlace} recommendations`}
                    onClick={() => openDestinationPage(featuredPlace)}
                  >
                    <RecommendationGrid
                      place={featuredPlace}
                      images={featuredImagesByPlace[featuredPlace] || []}
                      key={`${featuredPlace}-${featuredImagesRevisionByPlace[featuredPlace] || 0}`}
                    />

                    <div className="recommendation-footer">
                      <span className="recommendation-place">{featuredPlace}</span>
                      <span className="recommendation-arrow" aria-hidden="true">
                        &rsaquo;
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {renderSiteFooter()}
          </section>
        </>
      )}

      {isAuthOpen && (
        <div
          className={`login-overlay ${isSignupOpen ? 'signup-overlay' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={isSignupOpen ? (signupStep === 'otp' ? 'signup-otp-title' : 'signup-title') : 'login-title'}
        >
          <button
            type="button"
            className="login-backdrop"
            aria-label={`Close ${isSignupOpen ? 'signup' : 'login'}`}
            onClick={() => setAuthMode(null)}
          />

          <section className={`login-frame ${isSignupOpen ? 'signup-frame' : ''}`}>
            <div className="login-art-panel">
              <img src={loginRegister} alt="" />
            </div>

            {isLoginOpen ? (
              <form className="login-form" onSubmit={handleLoginSubmit}>
                <h2 id="login-title">Login</h2>

                <label className="login-field-row">
                  <span>Username</span>
                  <input
                    type="text"
                    aria-label="Username"
                    placeholder="Enter your username"
                    value={loginUsername}
                    onChange={(event) => setLoginUsername(event.target.value)}
                  />
                </label>

                <label className="login-field-row">
                  <span>Password</span>
                  <span className="password-control">
                    <input
                      type={isPasswordVisible ? 'text' : 'password'}
                      aria-label="Password"
                      placeholder="Enter your password"
                      value={passwordValue}
                      onChange={(event) => setPasswordValue(event.target.value)}
                    />
                    {passwordValue && (
                      <button
                        type="button"
                        className={`password-eye ${isPasswordVisible ? 'is-visible' : ''}`}
                        aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
                        onClick={() => setIsPasswordVisible((isVisible) => !isVisible)}
                      >
                        <span aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </label>

                <button type="submit" className="login-submit" disabled={isAuthSubmitting}>
                  {isAuthSubmitting ? 'Logging in...' : 'Login'}
                </button>

                {authMessage && <p className={`auth-message ${authMessageType}`}>{authMessage}</p>}

                <button
                  type="button"
                  className="google-login"
                  disabled={isAuthSubmitting}
                  onClick={handleGoogleLoginClick}
                >
                  <img src="/google_icon.png" alt="" aria-hidden="true" />
                  {isAuthSubmitting ? 'Google Login...' : 'Google Login'}
                </button>

                <p className="login-register-note">
                  Not have account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup')
                      showAuthMessage('', '')
                      setSignupOtp('')
                      setSignupStep('details')
                    }}
                  >
                    Sign Up
                  </button>
                </p>
              </form>
            ) : signupStep === 'otp' ? (
              <form className="login-form signup-form signup-otp-form" onSubmit={handleSignupOtpSubmit}>
                <h2 id="signup-otp-title">Verify Email</h2>
                <p className="signup-otp-copy">
                  We sent a 6-digit OTP to <strong>{signupEmail}</strong>. Enter the code below to complete your sign
                  up.
                </p>

                <label className="login-field-row signup-field-row">
                  <span>Email OTP</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-label="Email OTP"
                    placeholder="Enter 6-digit OTP"
                    value={signupOtp}
                    onChange={(event) => setSignupOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </label>

                <button type="submit" className="login-submit signup-submit" disabled={isAuthSubmitting}>
                  {isAuthSubmitting ? 'Verifying...' : 'Verify OTP'}
                </button>

                {authMessage && <p className={`auth-message ${authMessageType}`}>{authMessage}</p>}

                <button
                  type="button"
                  className="signup-resend-link"
                  disabled={isAuthSubmitting}
                  onClick={handleSignupResendOtp}
                >
                  Resend OTP
                </button>

                <button
                  type="button"
                  className="signup-back-link"
                  onClick={() => {
                    setSignupStep('details')
                    showAuthMessage('', '')
                    setSignupOtp('')
                  }}
                >
                  Back To Sign Up
                </button>
              </form>
            ) : (
              <form className="login-form signup-form" onSubmit={handleSignupDetailsSubmit}>
                <h2 id="signup-title">Sign Up</h2>

                <label className="login-field-row signup-field-row">
                  <span>Username</span>
                  <input
                    type="text"
                    aria-label="Username"
                    placeholder="Enter your username"
                    value={signupUsername}
                    onChange={(event) => setSignupUsername(event.target.value)}
                  />
                </label>

                <label className="login-field-row signup-field-row">
                  <span>email</span>
                  <input
                    type="email"
                    aria-label="Email"
                    placeholder="Enter your email"
                    value={signupEmail}
                    onChange={(event) => setSignupEmail(event.target.value)}
                  />
                </label>

                <label className="login-field-row signup-field-row">
                  <span>Phone number</span>
                  <input
                    type="tel"
                    aria-label="Phone number"
                    placeholder="Enter your phone number"
                    value={signupPhoneNumber}
                    onChange={(event) => setSignupPhoneNumber(event.target.value)}
                  />
                </label>

                <label className="login-field-row signup-field-row">
                  <span>Password</span>
                  <span className="password-control">
                    <input
                      type={isSignupPasswordVisible ? 'text' : 'password'}
                      aria-label="Password"
                      placeholder="Enter your password"
                      value={signupPasswordValue}
                      onChange={(event) => setSignupPasswordValue(event.target.value)}
                    />
                    {signupPasswordValue && (
                      <button
                        type="button"
                        className={`password-eye ${isSignupPasswordVisible ? 'is-visible' : ''}`}
                        aria-label={isSignupPasswordVisible ? 'Hide password' : 'Show password'}
                        onClick={() => setIsSignupPasswordVisible((isVisible) => !isVisible)}
                      >
                        <span aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </label>

                <label className="login-field-row signup-field-row">
                  <span>Cofirm Password</span>
                  <span className="password-control">
                    <input
                      type={isSignupConfirmPasswordVisible ? 'text' : 'password'}
                      aria-label="Confirm Password"
                      placeholder="Confirm your password"
                      value={signupConfirmPasswordValue}
                      onChange={(event) => setSignupConfirmPasswordValue(event.target.value)}
                    />
                    {signupConfirmPasswordValue && (
                      <button
                        type="button"
                        className={`password-eye ${isSignupConfirmPasswordVisible ? 'is-visible' : ''}`}
                        aria-label={isSignupConfirmPasswordVisible ? 'Hide password' : 'Show password'}
                        onClick={() => setIsSignupConfirmPasswordVisible((isVisible) => !isVisible)}
                      >
                        <span aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </label>

                <button type="submit" className="login-submit signup-submit" disabled={isAuthSubmitting}>
                  {isAuthSubmitting ? 'Sending OTP...' : 'Sign Up'}
                </button>

                {authMessage && <p className={`auth-message ${authMessageType}`}>{authMessage}</p>}

                <button
                  type="button"
                  className="signup-back-link"
                  onClick={() => {
                    setAuthMode('login')
                    showAuthMessage('', '')
                    setSignupOtp('')
                    setSignupStep('details')
                  }}
                >
                  Back To Login
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {isAboutOpen && (
        <div className="about-overlay" role="dialog" aria-modal="true" aria-labelledby="about-title">
          <button
            type="button"
            className="about-backdrop"
            aria-label="Close About Us"
            onClick={() => setIsAboutOpen(false)}
          />
          <section className="about-frame">
            <button type="button" className="about-close" aria-label="Close About Us" onClick={() => setIsAboutOpen(false)}>
              &times;
            </button>

            <header className="about-top">
              <img className="about-logo" src={pnglogo} alt="Plan N Go" />
              <h2 id="about-title">About Us</h2>
            </header>

            <div className="about-content">
              <h3>Welcome to Plan N Go - your smart travel planning companion.</h3>

              <p>
                Plan N Go is a travel management platform designed to help users organize and plan their journeys more
                conveniently and efficiently. The system allows users to create travel plans, save destinations, manage
                personal travel notes, and explore useful travel information in one centralized platform.
              </p>

              <p>
                Our goal is to simplify the travel planning process by combining personalized travel management with
                real-time external information such as weather forecasts, nearby attractions, and location-based
                recommendations. Whether users are planning a short vacation, business trip, or long-distance journey,
                Plan N Go aims to provide a smoother and more organized travel experience.
              </p>

              <p>
                The platform is designed with a user-friendly interface to ensure accessibility for both desktop and
                mobile users. Users can easily manage their travel records, update itineraries, and retrieve useful
                information anytime and anywhere.
              </p>

              <p>
                In addition, Plan N Go emphasizes data privacy and security. User information is protected through secure
                authentication mechanisms, and sensitive data is handled responsibly to ensure a safe browsing
                experience.
              </p>

              <p>
                We continuously aim to improve the system by introducing new travel features, better recommendation
                services, and enhanced user experiences in future updates.
              </p>

              <h3>Version Information</h3>
              <p>Current Version: v1.0.0</p>

              <h3>Developer</h3>
              <p>Developed by the Plan N Go Development Team.</p>

              <h3>Disclaimer</h3>
              <p>
                Plan N Go integrates third-party services to provide travel-related information. While we strive to
                ensure that all information displayed is accurate and up to date, we do not guarantee the completeness,
                reliability, or availability of data provided by external APIs and services.
              </p>
            </div>
          </section>
        </div>
      )}

      {isFaqOpen && (
        <div className="faq-overlay" role="dialog" aria-modal="true" aria-labelledby="faq-title">
          <button type="button" className="faq-backdrop" aria-label="Close FAQ" onClick={() => setIsFaqOpen(false)} />
          <section className="faq-frame">
            <button type="button" className="faq-close" aria-label="Close FAQ" onClick={() => setIsFaqOpen(false)}>
              &times;
            </button>

            <header className="faq-top">
              <img className="faq-logo" src={pnglogo} alt="Plan N Go" />
              <h2 id="faq-title">Frequently Asked Questions (FAQ)</h2>
            </header>

            <div className="faq-content">
              <h3>1. What is Plan N Go?</h3>
              <p>
                Plan N Go is a smart travel planner website that helps users organize trips, manage travel records, and
                access real-time travel information.
              </p>

              <h3>2. Do I need an account to use the website?</h3>
              <p>Yes. Users are required to create an account and log in to save and manage their travel plans.</p>

              <h3>3. How does the weather feature work?</h3>
              <p>
                The website retrieves real-time weather data from third-party weather APIs to provide users with accurate
                weather forecasts for their selected destinations.
              </p>

              <h3>4. Can I edit or delete my travel plans?</h3>
              <p>Yes. Users can create, update, and delete their travel records at any time.</p>

              <h3>5. Is my personal information secure?</h3>
              <p>
                Yes. Passwords are encrypted and authentication is protected using JWT technology to ensure user data
                security.
              </p>

              <h3>6. What happens if the external API service is unavailable?</h3>
              <p>
                If third-party services are temporarily unavailable, the system will display an appropriate error
                message and users may try again later.
              </p>

              <h3>7. Is Plan N Go mobile-friendly?</h3>
              <p>Yes. The website is designed to be responsive and accessible across desktop and mobile devices.</p>
            </div>
          </section>
        </div>
      )}

      {isPrivacyOpen && (
        <div className="privacy-overlay" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
          <button
            type="button"
            className="privacy-backdrop"
            aria-label="Close Privacy Policy"
            onClick={() => setIsPrivacyOpen(false)}
          />
          <section className="privacy-frame">
            <button
              type="button"
              className="privacy-close"
              aria-label="Close Privacy Policy"
              onClick={() => setIsPrivacyOpen(false)}
            >
              &times;
            </button>

            <header className="privacy-top">
              <img className="privacy-logo" src={pnglogo} alt="Plan N Go" />
              <h2 id="privacy-title">Privacy Policy</h2>
            </header>

            <div className="privacy-content">
              <p>
                At Plan N Go, protecting user privacy and personal information is one of our top priorities. This
                Privacy Policy explains how information is collected, used, and protected when users access and use the
                platform.
              </p>

              <h3>Information We Collect</h3>
              <p>Plan N Go may collect personal information including:</p>
              <ul>
                <li>Username</li>
                <li>Email address</li>
                <li>Travel preferences</li>
                <li>Saved destinations</li>
                <li>Travel notes and itineraries</li>
              </ul>
              <p>
                The collected information is used solely to improve user experience and provide personalized travel
                planning services.
              </p>

              <h3>How We Use User Information</h3>
              <p>The information collected may be used for:</p>
              <ul>
                <li>Managing user accounts</li>
                <li>Saving and organizing travel plans</li>
                <li>Providing personalized travel recommendations</li>
                <li>Displaying location-based travel information</li>
                <li>Improving system functionality and performance</li>
              </ul>

              <h3>Third-Party Services</h3>
              <p>
                Plan N Go integrates external APIs and third-party services to provide features such as weather
                forecasts, maps, and nearby attraction recommendations. These services may process limited
                location-related data in order to function properly.
              </p>
              <p>
                We are not responsible for the privacy practices of third-party providers. Users are encouraged to
                review the respective privacy policies of external services when necessary.
              </p>

              <h3>Data Protection</h3>
              <p>
                User information is stored securely and protected against unauthorized access. Authentication mechanisms
                and security practices are implemented to help safeguard sensitive information.
              </p>

              <h3>User Rights</h3>
              <p>Users have the right to:</p>
              <ul>
                <li>Access their personal information</li>
                <li>Update account details</li>
                <li>Delete saved travel records</li>
                <li>Request account removal</li>
              </ul>

              <h3>Policy Updates</h3>
              <p>
                Plan N Go reserves the right to modify or update this Privacy Policy at any time. Changes will become
                effective immediately upon publication on the platform.
              </p>
              <p>By using Plan N Go, users agree to the terms stated in this Privacy Policy.</p>
            </div>
          </section>
        </div>
      )}

      {isTermsOpen && (
        <div className="terms-overlay" role="dialog" aria-modal="true" aria-labelledby="terms-title">
          <button
            type="button"
            className="terms-backdrop"
            aria-label="Close Terms and Conditions"
            onClick={() => setIsTermsOpen(false)}
          />
          <section className="terms-frame">
            <button
              type="button"
              className="terms-close"
              aria-label="Close Terms and Conditions"
              onClick={() => setIsTermsOpen(false)}
            >
              &times;
            </button>

            <header className="terms-top">
              <img className="terms-logo" src={pnglogo} alt="Plan N Go" />
              <h2 id="terms-title">Terms &amp; Conditions</h2>
            </header>

            <div className="terms-content">
              <p>
                Welcome to Plan N Go. By accessing and using this platform, users agree to comply with the following
                terms and conditions.
              </p>

              <h3>Acceptance of Terms</h3>
              <p>
                By using Plan N Go, users acknowledge that they have read, understood, and agreed to these Terms and
                Conditions.
              </p>

              <h3>User Responsibilities</h3>
              <p>Users are responsible for:</p>
              <ul>
                <li>Providing accurate account information</li>
                <li>Maintaining the confidentiality of login credentials</li>
                <li>Using the platform responsibly and legally</li>
                <li>Avoiding activities that may harm the system or other users</li>
              </ul>
              <p>
                Any unauthorized access attempts, misuse of APIs, or malicious activities are strictly prohibited.
              </p>

              <h3>External Services</h3>
              <p>
                Plan N Go may rely on third-party APIs and external services to provide certain functionalities such as
                weather information, maps, and location services. We do not guarantee uninterrupted availability or
                complete accuracy of external data sources.
              </p>
              <p>
                Temporary service interruptions may occur due to maintenance, network issues, or third-party API
                limitations.
              </p>

              <h3>Intellectual Property</h3>
              <p>
                All website content, including text, logos, layouts, and system features, belongs to Plan N Go unless
                otherwise stated. Unauthorized copying or redistribution of platform content is prohibited.
              </p>

              <h3>Limitation of Liability</h3>
              <p>Plan N Go shall not be held responsible for:</p>
              <ul>
                <li>Data inaccuracies from third-party services</li>
                <li>Temporary system downtime</li>
                <li>User-generated content</li>
                <li>Loss of travel data caused by external technical failures</li>
              </ul>
              <p>Users access and use the platform at their own risk.</p>

              <h3>Changes to Terms</h3>
              <p>
                Plan N Go reserves the right to modify or update these Terms and Conditions at any time without prior
                notice.
              </p>
              <p>
                Continued use of the platform after changes are made indicates acceptance of the updated terms.
              </p>

              <h3>Version Information</h3>
              <p>Current Version: v1.0.0</p>

              <h3>Last Updated</h3>
              <p>May 2026</p>
            </div>
          </section>
        </div>
      )}

      {isSettingsOpen && (
        <div className="settings-overlay" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <button type="button" className="settings-backdrop" aria-label="Close settings" onClick={handleCloseSettings} />
          <section className="settings-frame">
            <button type="button" className="settings-close" aria-label="Close settings" onClick={handleCloseSettings}>
              &times;
            </button>

            <header className="settings-top">
              <img className="settings-logo" src={pnglogo} alt="Plan N Go" />
              <h2 id="settings-title">Setting &amp; privacy</h2>
              <p>Update your account details below. After login, the system automatically gives you a JWT token (valid 1 hour) to access your travel data. Password changes require email OTP verification.</p>
            </header>

            <div className="settings-content">
              <section className="settings-section">
                <h3>Change Username</h3>
                <label className="settings-field">
                  <span>Username</span>
                  <input
                    type="text"
                    value={settingsUsername}
                    onChange={(event) => setSettingsUsername(event.target.value)}
                    placeholder="Enter your username"
                  />
                </label>
              </section>

              <section className="settings-section">
                <h3>Change Phone Number</h3>
                <label className="settings-field">
                  <span>Phone Number</span>
                  <input
                    type="tel"
                    value={settingsPhoneNumber}
                    onChange={(event) => setSettingsPhoneNumber(event.target.value)}
                    placeholder="Enter your phone number"
                  />
                </label>
                <button
                  type="button"
                  className="settings-save-button"
                  onClick={handleUpdateProfileSettings}
                  disabled={isSettingsSubmitting}
                >
                  {isSettingsSubmitting ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </section>

              <section className="settings-section">
                <h3>Change Password</h3>
                <label className="settings-field">
                  <span>New Password</span>
                  <input
                    type="password"
                    value={settingsNewPassword}
                    onChange={(event) => setSettingsNewPassword(event.target.value)}
                    placeholder="Enter new password"
                  />
                </label>
                <label className="settings-field">
                  <span>Confirm Password</span>
                  <input
                    type="password"
                    value={settingsConfirmPassword}
                    onChange={(event) => setSettingsConfirmPassword(event.target.value)}
                    placeholder="Confirm new password"
                  />
                </label>
                <div className="settings-password-actions">
                  <button
                    type="button"
                    className="settings-otp-button"
                    onClick={handleSendPasswordChangeOtp}
                    disabled={isSettingsSubmitting}
                  >
                    {isPasswordOtpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>
                  <label className="settings-field">
                    <span>OTP Code</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={settingsOtp}
                      onChange={(event) => setSettingsOtp(event.target.value)}
                      placeholder="Enter OTP from email"
                    />
                  </label>
                  <button
                    type="button"
                    className="settings-save-button"
                    onClick={handleChangePasswordSettings}
                    disabled={isSettingsSubmitting}
                  >
                    {isSettingsSubmitting ? 'Updating...' : 'Change Password'}
                  </button>
                </div>
              </section>

              {settingsMessage ? <p className={`settings-message ${settingsMessageType}`}>{settingsMessage}</p> : null}
            </div>
          </section>
        </div>
      )}

      {isLogoutConfirmOpen && (
        <div className="logout-confirm-overlay" role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title">
          <button
            type="button"
            className="logout-confirm-backdrop"
            aria-label="Close logout confirmation"
            onClick={closeLogoutConfirm}
          />
          <section className="logout-confirm-frame">
            <h2 id="logout-confirm-title">Are you sure you want to log out?</h2>
            <div className="logout-confirm-actions">
              <button type="button" className="logout-confirm-btn cancel" onClick={closeLogoutConfirm}>
                Cancel
              </button>
              <button type="button" className="logout-confirm-btn ok" onClick={handleLogout}>
                Yes
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
