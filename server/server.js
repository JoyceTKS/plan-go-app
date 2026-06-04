const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const nodemailer = require("nodemailer");
const {
  JWT_EXPIRES_IN,
  createAuthToken,
  verifyAuthToken,
  hashPasswordSecure,
  comparePasswordSecure,
  apiRateLimiter,
  authRateLimiter,
  validateBody,
  loginSchema,
  signupSendOtpSchema,
  signupVerifySchema,
  googleLoginSchema,
  profileUpdateSchema,
  passwordChangeSchema,
  reportProblemSchema,
} = require("./security");

const registerTravelChecklistRoutes = require("./travelChecklist");
const { registerPlaceRoutes } = require("./places");
const { AppError } = require("./errors");
const { notFoundHandler, errorHandler } = require("./errorHandler");

const app = express();
const JWT_SECRET = process.env.JWT_SECRET || "";

if (!JWT_SECRET) {
  console.warn("[Security] JWT_SECRET is not set in server/.env. Authentication tokens will fail until it is configured.");
}
const GOOGLE_CLIENT_ID = "603905655953-v8rok7hqa6cm1p7p4jp5dgfont27bacp.apps.googleusercontent.com";
const DB_NOT_CONNECTED_MESSAGE =
  "Database is not connected. Check MongoDB Atlas Network Access and add your current IP address.";
const PEXELS_API_URL = "https://api.pexels.com/v1/search";
const PEXELS_API_KEY = process.env.PEXELS_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
const OPENWEATHER_FORECAST_API_URL = "https://api.openweathermap.org/data/2.5/forecast";
const OPENWEATHER_CURRENT_API_URL = "https://api.openweathermap.org/data/2.5/weather";
const OPENWEATHER_PRO_HOURLY_API_URL = "https://pro.openweathermap.org/data/2.5/forecast/hourly";
const OPENWEATHER_ONE_CALL_API_URL = "https://api.openweathermap.org/data/3.0/onecall";
const EXCHANGE_RATE_API_KEY = process.env.EXCHANGE_RATE_API_KEY;
const EXCHANGE_RATE_API_URL = "https://v6.exchangerate-api.com/v6";
const TAXISCRAPE_API_KEY = process.env.TAXISCRAPE_API_KEY;
const TAXISCRAPE_API_URL = process.env.TAXISCRAPE_API_URL || "";
const TRANSITLAND_API_KEY = process.env.TRANSITLAND_API_KEY;
const TRANSITLAND_STOPS_API_URL = "https://transit.land/api/v2/rest/stops";
const OVERPASS_TRANSIT_API_URLS = [
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];
const OSRM_ROUTE_API_URL = "https://router.project-osrm.org/route/v1/driving";
const SERPAPI_API_KEY = process.env.SERPAPI_API_KEY;
const SERPAPI_SEARCH_API_URL = "https://serpapi.com/search.json";
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_APP_PASSWORD = process.env.SMTP_APP_PASSWORD || "";
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER;
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "projectall2.2024@gmail.com";
const REPORT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
const SIGNUP_OTP_EXPIRY_MINUTES = 10;
const SIGNUP_OTP_RESEND_SECONDS = 60;
const SIGNUP_OTP_MAX_ATTEMPTS = 5;
const IMAGE_CACHE_VERSION = "pexels-local-v1";
const IMAGE_PROVIDER = "pexels";
const FOOD_GUIDE_METADATA_VERSION = "gemini-food-guide-v1";
const FOOD_STREET_METADATA_VERSION = "gemini-food-street-v1";
const CULTURE_ACTIVITY_METADATA_VERSION = "gemini-culture-activities-v1";
const TRANSPORT_LOCATION_CACHE_FILE = path.join(__dirname, "data", "transport-location-cache.json");
const TRANSPORT_GEOCODING_API_URL = "https://nominatim.openstreetmap.org/search";
const TRANSPORT_GEOCODING_HEADERS = {
  "User-Agent": "PlanGoTransportGeocoder/1.0 (contact: local-dev)",
  Accept: "application/json",
};
const IMAGE_REQUEST_DELAY_MS = 60;
const IMAGE_ASSET_DIR = path.join(__dirname, "public", "cached-images");
const IMAGE_ASSET_ROUTE = "/cached-images";
const MIN_IMAGE_WIDTH = 800;
const MIN_IMAGE_HEIGHT = 450;
const MIN_IMAGE_BYTES = 18_000;
const BLOCKED_IMAGE_SOURCE_KEYWORDS = [
  "wikipedia",
  "wikimedia",
  "wikimedia commons",
  "reddit",
  "dreamstime",
  "shutterstock",
  "depositphotos",
  "istock",
  "gettyimages",
  "alamy",
  "123rf",
  "canstockphoto",
];
const BLOCKED_IMAGE_TEXT_KEYWORDS = [
  "collage",
  "montage",
  "mosaic",
  "grid",
  "multiple images",
  "photo collage",
  "image collage",
  "watermark",
  "watermarked",
  "logo",
  "screenshot",
  "screen shot",
  "stock image",
  "stock photo",
  "poster",
  "flyer",
  "brochure",
  "infographic",
  "banner",
  "advertisement",
  "promo",
  "promotion",
  "social media post",
  "instagram post",
  "travel guide",
  "day trip",
  "itinerary",
  "template",
];
const CULTURE_ACTIVITY_CATEGORIES = [
  { key: "cultural_activity", label: "Cultural Activity" },
  { key: "traditional_festival", label: "Traditional Festival" },
  { key: "art_performance", label: "Art Performance" },
  { key: "religious_festival", label: "Religious Festival" },
  { key: "handicraft_experience", label: "Handicraft Experience" },
];

let imageRequestQueue = Promise.resolve();
const imageRefreshTasks = new Map();
const geminiStatus = {
  configured: Boolean(GEMINI_API_KEY),
  model: GEMINI_MODEL,
  working: false,
  lastCheckedAt: null,
  lastError: GEMINI_API_KEY ? "not_checked" : "missing_api_key",
};
const heritageDescriptionCache = new Map();
const HERITAGE_GEMINI_COOLDOWN_MS = 60_000;
const sectionImageCooldowns = new Map();
const SECTION_IMAGE_COOLDOWN_MS = 5 * 60_000;
const TRAVEL_PLACE_CONFIG = {
  Johor: { weatherQuery: "Johor Bahru,MY", weatherLabel: "Johor Bahru", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Kedah: { weatherQuery: "Alor Setar,MY", weatherLabel: "Alor Setar", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Kelantan: { weatherQuery: "Kota Bharu,MY", weatherLabel: "Kota Bharu", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  "Kuala Lumpur": { weatherQuery: "Kuala Lumpur,MY", weatherLabel: "Kuala Lumpur", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Labuan: { weatherQuery: "Labuan,MY", weatherLabel: "Labuan", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Melaka: { weatherQuery: "Melaka,MY", weatherLabel: "Melaka", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  "Negeri Sembilan": { weatherQuery: "Seremban,MY", weatherLabel: "Seremban", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Pahang: { weatherQuery: "Kuantan,MY", weatherLabel: "Kuantan", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Penang: { weatherQuery: "George Town,MY", weatherLabel: "George Town", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Perak: { weatherQuery: "Ipoh,MY", weatherLabel: "Ipoh", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Perlis: { weatherQuery: "Kangar,MY", weatherLabel: "Kangar", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Putrajaya: { weatherQuery: "Putrajaya,MY", weatherLabel: "Putrajaya", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Sabah: { weatherQuery: "Kota Kinabalu,MY", weatherLabel: "Kota Kinabalu", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Sarawak: { weatherQuery: "Kuching,MY", weatherLabel: "Kuching", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Selangor: { weatherQuery: "Shah Alam,MY", weatherLabel: "Shah Alam", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  Terengganu: { weatherQuery: "Kuala Terengganu,MY", weatherLabel: "Kuala Terengganu", baseCurrency: "SGD", targetCurrency: "MYR", baseLabel: "Singapore Dollar", targetLabel: "Malaysian Ringgit" },
  "Central Singapore": { weatherQuery: "Singapore,SG", weatherLabel: "Singapore", baseCurrency: "MYR", targetCurrency: "SGD", baseLabel: "Malaysian Ringgit", targetLabel: "Singapore Dollar" },
  "East Singapore": { weatherQuery: "Singapore,SG", weatherLabel: "Singapore", baseCurrency: "MYR", targetCurrency: "SGD", baseLabel: "Malaysian Ringgit", targetLabel: "Singapore Dollar" },
  "North-East Singapore": { weatherQuery: "Singapore,SG", weatherLabel: "Singapore", baseCurrency: "MYR", targetCurrency: "SGD", baseLabel: "Malaysian Ringgit", targetLabel: "Singapore Dollar" },
  "North Singapore": { weatherQuery: "Singapore,SG", weatherLabel: "Singapore", baseCurrency: "MYR", targetCurrency: "SGD", baseLabel: "Malaysian Ringgit", targetLabel: "Singapore Dollar" },
  "West Singapore": { weatherQuery: "Singapore,SG", weatherLabel: "Singapore", baseCurrency: "MYR", targetCurrency: "SGD", baseLabel: "Malaysian Ringgit", targetLabel: "Singapore Dollar" },
};

const CURRENCY_LABELS = {
  AUD: "Australian Dollar",
  CNY: "Chinese Yuan",
  EUR: "Euro",
  GBP: "British Pound",
  IDR: "Indonesian Rupiah",
  JPY: "Japanese Yen",
  KRW: "South Korean Won",
  MYR: "Malaysian Ringgit",
  SGD: "Singapore Dollar",
  THB: "Thai Baht",
  USD: "United States Dollar",
  VND: "Vietnamese Dong",
};

const runImageRefreshOnce = (key, task) => {
  if (imageRefreshTasks.has(key)) {
    return imageRefreshTasks.get(key);
  }

  const refreshTask = task().finally(() => {
    imageRefreshTasks.delete(key);
  });
  imageRefreshTasks.set(key, refreshTask);
  return refreshTask;
};

const getSectionCooldownKey = (place = "", section = "") => `${place}::${section}`;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use("/api", apiRateLimiter);
app.use(
  IMAGE_ASSET_ROUTE,
  express.static(IMAGE_ASSET_DIR, {
    etag: false,
    lastModified: false,
    setHeaders: (res) => {
      res.setHeader("Cache-Control", "no-store");
    },
  })
);

mongoose
  .connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
  })
  .then(async () => {
    console.log("MongoDB connected");
    await purgeOldImageCache();
  })
  .catch((error) => console.log("MongoDB error:", error));

const requireDatabaseConnection = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return next(new AppError(DB_NOT_CONNECTED_MESSAGE, 503));
  }

  next();
};

const getTravelPlaceConfig = (place = "") =>
  TRAVEL_PLACE_CONFIG[place] || {
    weatherQuery: `${place},MY`,
    weatherLabel: place,
    baseCurrency: "SGD",
    targetCurrency: "MYR",
    baseLabel: "Singapore Dollar",
    targetLabel: "Malaysian Ringgit",
  };

const getCurrencyLabel = (currencyCode = "") => {
  const normalizedCurrencyCode = String(currencyCode || "").trim().toUpperCase();

  return CURRENCY_LABELS[normalizedCurrencyCode] || normalizedCurrencyCode;
};

const isIsoDateValue = (value = "") => /^\d{4}-\d{2}-\d{2}$/.test(String(value).trim());
const TRAVEL_FORECAST_MAX_DAYS = 5;

const buildTravelForecastDates = (startDate, endDate, maxDays = TRAVEL_FORECAST_MAX_DAYS) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const fallbackDates = Array.from({ length: maxDays }, (_, index) => {
    const nextDate = new Date(today);
    nextDate.setDate(today.getDate() + index);
    return nextDate.toISOString().slice(0, 10);
  });

  if (!isIsoDateValue(startDate)) {
    return fallbackDates;
  }

  const rangeStart = new Date(`${startDate}T00:00:00`);
  const rangeEnd = isIsoDateValue(endDate) ? new Date(`${endDate}T00:00:00`) : rangeStart;

  if (Number.isNaN(rangeStart.getTime()) || Number.isNaN(rangeEnd.getTime()) || rangeEnd < rangeStart) {
    return fallbackDates;
  }

  const firstDate = rangeStart < today ? today : rangeStart;
  const selectedDates = [];
  const cursor = new Date(firstDate);

  while (cursor <= rangeEnd && selectedDates.length < maxDays) {
    selectedDates.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }

  return selectedDates.length ? selectedDates : fallbackDates;
};

const formatTravelInsightDate = (dateValue = "") => {
  if (!isIsoDateValue(dateValue)) {
    return dateValue;
  }

  const date = new Date(`${dateValue}T00:00:00`);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const formatWeatherSummary = (entry = {}) => {
  const summary = String(entry?.weather?.[0]?.description || entry?.weather?.[0]?.main || "")
    .replace(/\s+/g, " ")
    .trim();

  if (!summary) {
    return "Forecast unavailable";
  }

  return summary.charAt(0).toUpperCase() + summary.slice(1);
};

const computeDewPointC = (tempC, humidity) => {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidity) || humidity <= 0) {
    return null;
  }

  const alpha = (17.27 * tempC) / (237.7 + tempC) + Math.log(humidity / 100);
  const dewPoint = (237.7 * alpha) / (17.27 - alpha);

  return Number.isFinite(dewPoint) ? Math.round(dewPoint) : null;
};

const formatWindDirection = (degrees) => {
  if (!Number.isFinite(degrees)) {
    return "";
  }

  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(degrees / 45) % 8];
};

const getWeatherLocalDate = (unixSeconds, timezoneOffsetSeconds = 0) => {
  if (!Number.isFinite(unixSeconds)) {
    return null;
  }

  return new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
};

const getWeatherLocalDateKey = (unixSeconds, timezoneOffsetSeconds = 0) => {
  const localDate = getWeatherLocalDate(unixSeconds, timezoneOffsetSeconds);

  return localDate ? localDate.toISOString().slice(0, 10) : "";
};

const getWeatherTodayDateKey = (timezoneOffsetSeconds = 0) =>
  getWeatherLocalDateKey(Math.floor(Date.now() / 1000), timezoneOffsetSeconds);

const formatWeatherHourLabel = (unixSeconds, timezoneOffsetSeconds = 0) => {
  const localDate = getWeatherLocalDate(unixSeconds, timezoneOffsetSeconds);

  if (!localDate) {
    return "";
  }

  const hourValue = localDate.getUTCHours();
  const period = hourValue >= 12 ? "p.m." : "a.m.";
  const hour12 = hourValue % 12 || 12;
  return `${hour12} ${period}`;
};

const formatWeatherClockLabel = (unixSeconds, timezoneOffsetSeconds = 0) => {
  const localDate = getWeatherLocalDate(unixSeconds, timezoneOffsetSeconds);

  if (!localDate) {
    return "";
  }

  const hourValue = localDate.getUTCHours();
  const minuteValue = localDate.getUTCMinutes();
  const period = hourValue >= 12 ? "PM" : "AM";
  const hour12 = hourValue % 12 || 12;
  const minutes = `:${String(minuteValue).padStart(2, "0")}`;

  return `${hour12}${minutes} ${period}`;
};

const buildWeatherDayShortLabel = (dateKey, todayKey) => {
  if (dateKey === todayKey) {
    return "Today";
  }

  const date = new Date(`${dateKey}T00:00:00`);
  return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);
};

const buildWeatherMetrics = (entry = {}) => ({
  temperatureC: Number.isFinite(entry?.main?.temp) ? Math.round(entry.main.temp) : null,
  feelsLikeC: Number.isFinite(entry?.main?.feels_like) ? Math.round(entry.main.feels_like) : null,
  humidity: Number.isFinite(entry?.main?.humidity) ? entry.main.humidity : null,
  pressure: Number.isFinite(entry?.main?.pressure) ? entry.main.pressure : null,
  visibilityKm: Number.isFinite(entry?.visibility) ? Number((entry.visibility / 1000).toFixed(1)) : null,
  windSpeed: Number.isFinite(entry?.wind?.speed) ? Number(entry.wind.speed.toFixed(1)) : null,
  windDirection: formatWindDirection(entry?.wind?.deg),
  cloudiness: Number.isFinite(entry?.clouds?.all) ? entry.clouds.all : null,
  precipitationMm: Number.isFinite(entry?.rain?.["1h"])
    ? Number(entry.rain["1h"].toFixed(2))
    : Number.isFinite(entry?.rain?.["3h"])
      ? Number(entry.rain["3h"].toFixed(2))
      : Number.isFinite(entry?.snow?.["1h"])
        ? Number(entry.snow["1h"].toFixed(2))
    : Number.isFinite(entry?.snow?.["3h"])
      ? Number(entry.snow["3h"].toFixed(2))
      : 0,
  dewPointC: computeDewPointC(entry?.main?.temp, entry?.main?.humidity),
});

const buildWeatherHourlyEntry = (entry = {}, timezoneOffsetSeconds = 0, isCurrent = false) => ({
  time: entry.dt_txt || "",
  unixTime: Number.isFinite(entry?.dt) ? entry.dt : null,
  localDateKey: getWeatherLocalDateKey(entry?.dt, timezoneOffsetSeconds),
  displayTime: formatWeatherHourLabel(entry?.dt, timezoneOffsetSeconds),
  detailedTime: formatWeatherClockLabel(entry?.dt, timezoneOffsetSeconds),
  temperatureC: Number.isFinite(entry?.main?.temp) ? Math.round(entry.main.temp) : null,
  summary: formatWeatherSummary(entry),
  iconCode: entry?.weather?.[0]?.icon || "",
  precipitationProbability: Number.isFinite(entry?.pop) ? Math.round(entry.pop * 100) : 0,
  isCurrent,
});

const pickRepresentativeWeatherEntryForOffset = (entries = [], timezoneOffsetSeconds = 0, targetHour = 12) => {
  if (!entries.length) {
    return null;
  }

  return entries.reduce((bestEntry, entry) => {
    const currentLocalDate = getWeatherLocalDate(entry?.dt, timezoneOffsetSeconds);
    const bestLocalDate = getWeatherLocalDate(bestEntry?.dt, timezoneOffsetSeconds);
    const currentHour = currentLocalDate ? currentLocalDate.getUTCHours() : NaN;
    const bestHour = bestLocalDate ? bestLocalDate.getUTCHours() : NaN;
    const currentDistance = Number.isFinite(currentHour) ? Math.abs(currentHour - targetHour) : 99;
    const bestDistance = Number.isFinite(bestHour) ? Math.abs(bestHour - targetHour) : 99;

    return currentDistance < bestDistance ? entry : bestEntry;
  }, entries[0]);
};

const normalizeOneCallHourlyEntry = (entry = {}) => ({
  dt: Number.isFinite(entry?.dt) ? entry.dt : null,
  dt_txt: Number.isFinite(entry?.dt) ? new Date(entry.dt * 1000).toISOString().slice(0, 19).replace("T", " ") : "",
  main: {
    temp: entry?.temp,
    feels_like: entry?.feels_like,
    humidity: entry?.humidity,
    pressure: entry?.pressure,
  },
  visibility: entry?.visibility,
  wind: {
    speed: entry?.wind_speed,
    deg: entry?.wind_deg,
  },
  clouds: {
    all: entry?.clouds,
  },
  weather: entry?.weather || [],
  pop: entry?.pop,
  rain: Number.isFinite(entry?.rain?.["1h"]) ? { "1h": entry.rain["1h"] } : undefined,
  snow: Number.isFinite(entry?.snow?.["1h"]) ? { "1h": entry.snow["1h"] } : undefined,
});

const fetchOpenWeatherHourlyForecast = async ({ lat, lon }) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  const proHourlyResponse = await fetch(
    `${OPENWEATHER_PRO_HOURLY_API_URL}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&units=metric&appid=${encodeURIComponent(OPENWEATHER_API_KEY)}`
  );

  if (proHourlyResponse.ok) {
    const proHourlyPayload = await proHourlyResponse.json();

    return {
      entries: Array.isArray(proHourlyPayload?.list) ? proHourlyPayload.list : [],
      timezoneOffsetSeconds: Number(proHourlyPayload?.city?.timezone) || 0,
      granularityHours: 1,
    };
  }

  const oneCallResponse = await fetch(
    `${OPENWEATHER_ONE_CALL_API_URL}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&exclude=minutely,daily,alerts&units=metric&appid=${encodeURIComponent(OPENWEATHER_API_KEY)}`
  );

  if (!oneCallResponse.ok) {
    return null;
  }

  const oneCallPayload = await oneCallResponse.json();

  return {
    entries: Array.isArray(oneCallPayload?.hourly) ? oneCallPayload.hourly.map(normalizeOneCallHourlyEntry) : [],
    timezoneOffsetSeconds: Number(oneCallPayload?.timezone_offset) || 0,
    granularityHours: 1,
  };
};

const fetchTravelWeatherForecast = async ({ place, startDate, endDate }) => {
  if (!OPENWEATHER_API_KEY) {
    return [];
  }

  const config = getTravelPlaceConfig(place);
  const [forecastResponse, currentResponse] = await Promise.all([
    fetch(
      `${OPENWEATHER_FORECAST_API_URL}?q=${encodeURIComponent(config.weatherQuery)}&appid=${encodeURIComponent(OPENWEATHER_API_KEY)}&units=metric`
    ),
    fetch(
      `${OPENWEATHER_CURRENT_API_URL}?q=${encodeURIComponent(config.weatherQuery)}&appid=${encodeURIComponent(OPENWEATHER_API_KEY)}&units=metric`
    ),
  ]);

  if (!forecastResponse.ok) {
    const message = await forecastResponse.text();
    throw new Error(`Weather API error: ${message || forecastResponse.statusText}`);
  }

  const forecastPayload = await forecastResponse.json();
  const currentPayload = currentResponse.ok ? await currentResponse.json() : null;
  const lat = Number(currentPayload?.coord?.lat ?? forecastPayload?.city?.coord?.lat);
  const lon = Number(currentPayload?.coord?.lon ?? forecastPayload?.city?.coord?.lon);
  const hourlyForecastPayload = await fetchOpenWeatherHourlyForecast({ lat, lon });
  const requestedDates = buildTravelForecastDates(startDate, endDate, TRAVEL_FORECAST_MAX_DAYS);
  const hourlyByDate = new Map();
  const timezoneOffsetSeconds =
    Number(hourlyForecastPayload?.timezoneOffsetSeconds) ||
    Number(forecastPayload?.city?.timezone) ||
    Number(currentPayload?.timezone) ||
    0;
  const todayKey = getWeatherTodayDateKey(timezoneOffsetSeconds);
  const currentWeatherDateKey = getWeatherLocalDateKey(currentPayload?.dt, timezoneOffsetSeconds);
  const currentWeatherMetrics = buildWeatherMetrics(currentPayload);
  const currentWeatherHourlyEntry =
    currentPayload && Number.isFinite(currentPayload?.dt)
      ? buildWeatherHourlyEntry(currentPayload, timezoneOffsetSeconds, true)
      : null;
  const hourlySourceEntries =
    Array.isArray(hourlyForecastPayload?.entries) && hourlyForecastPayload.entries.length
      ? hourlyForecastPayload.entries
      : Array.isArray(forecastPayload?.list)
        ? forecastPayload.list
        : [];
  const hourlyGranularityHours = Number(hourlyForecastPayload?.granularityHours) || 3;

  for (const entry of hourlySourceEntries) {
    const dateKey = getWeatherLocalDateKey(entry?.dt, timezoneOffsetSeconds);

    if (!dateKey) {
      continue;
    }

    const hourlyEntries = hourlyByDate.get(dateKey) || [];
    hourlyEntries.push(entry);
    hourlyByDate.set(dateKey, hourlyEntries);
  }

  const availableDates = Array.from(hourlyByDate.keys()).sort();
  const chosenDates = requestedDates.filter((dateKey) => hourlyByDate.has(dateKey));
  const remainingDates = availableDates.filter((dateKey) => !chosenDates.includes(dateKey));
  const finalDates = [...chosenDates, ...remainingDates].slice(0, TRAVEL_FORECAST_MAX_DAYS);

  return finalDates.map((dateKey) => {
    const hourlyEntries = (hourlyByDate.get(dateKey) || []).sort((left, right) => (left?.dt || 0) - (right?.dt || 0));
    const weatherTargetHour =
      dateKey === todayKey && currentPayload?.dt
        ? getWeatherLocalDate(currentPayload.dt, timezoneOffsetSeconds)?.getUTCHours() || 12
        : 12;
    const selected =
      dateKey === currentWeatherDateKey && currentPayload
        ? currentPayload
        : pickRepresentativeWeatherEntryForOffset(hourlyEntries, timezoneOffsetSeconds, weatherTargetHour);
    const metrics =
      dateKey === currentWeatherDateKey && currentPayload ? currentWeatherMetrics : buildWeatherMetrics(selected);
    const hourly =
      dateKey === currentWeatherDateKey && currentWeatherHourlyEntry
        ? [currentWeatherHourlyEntry, ...hourlyEntries.map((entry) => buildWeatherHourlyEntry(entry, timezoneOffsetSeconds))]
        : hourlyEntries.map((entry) => buildWeatherHourlyEntry(entry, timezoneOffsetSeconds));
    const sortedHourly = hourly
      .filter((entry) => Number.isFinite(entry?.unixTime))
      .sort((left, right) => left.unixTime - right.unixTime);

    return {
      date: dateKey,
      displayDate: formatTravelInsightDate(dateKey),
      shortLabel: buildWeatherDayShortLabel(dateKey, todayKey),
      displayTime: formatWeatherClockLabel(selected?.dt, timezoneOffsetSeconds),
      location: config.weatherLabel,
      summary: formatWeatherSummary(selected),
      iconCode: selected?.weather?.[0]?.icon || "",
      temperatureC: metrics.temperatureC,
      feelsLikeC: metrics.feelsLikeC,
      humidity: metrics.humidity,
      pressure: metrics.pressure,
      visibilityKm: metrics.visibilityKm,
      windSpeed: metrics.windSpeed,
      windDirection: metrics.windDirection,
      cloudiness: metrics.cloudiness,
      precipitationMm: metrics.precipitationMm,
      dewPointC: metrics.dewPointC,
      hourly: sortedHourly,
      hourlyGranularityHours,
    };
  });
};

const fetchTravelExchangeRate = async (place, preferredBaseCurrency, preferredTargetCurrency) => {
  const config = getTravelPlaceConfig(place);
  const baseCurrency = String(preferredBaseCurrency || config.baseCurrency || "").trim().toUpperCase();
  const targetCurrency = String(preferredTargetCurrency || config.targetCurrency || "").trim().toUpperCase();

  if (!EXCHANGE_RATE_API_KEY) {
    return null;
  }

  const response = await fetch(
    `${EXCHANGE_RATE_API_URL}/${encodeURIComponent(EXCHANGE_RATE_API_KEY)}/latest/${encodeURIComponent(baseCurrency)}`
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Exchange rate API error: ${message || response.statusText}`);
  }

  const payload = await response.json();
  const rate = Number(payload?.conversion_rates?.[targetCurrency]);

  if (!Number.isFinite(rate)) {
    throw new Error("Exchange rate API returned an invalid rate");
  }

  return {
    baseCurrency,
    baseLabel: getCurrencyLabel(baseCurrency),
    targetCurrency,
    targetLabel: getCurrencyLabel(targetCurrency),
    rate,
    displayRate: rate.toFixed(2),
    updatedAt: payload?.time_last_update_utc || "",
  };
};

const TRANSPORT_PLACE_POINTS = {
  Penang: { center: { lat: 5.4141, lng: 100.3288 }, airport: { lat: 5.2971, lng: 100.2772 }, landmark: "George Town", airportName: "Penang International Airport" },
  Johor: { center: { lat: 1.4927, lng: 103.7414 }, airport: { lat: 1.6413, lng: 103.6696 }, landmark: "Johor Bahru City Centre", airportName: "Senai International Airport" },
  Kedah: { center: { lat: 6.1248, lng: 100.3678 }, airport: { lat: 6.1897, lng: 100.3982 }, landmark: "Alor Setar", airportName: "Sultan Abdul Halim Airport" },
  Kelantan: { center: { lat: 6.1254, lng: 102.2381 }, airport: { lat: 6.1669, lng: 102.293 }, landmark: "Kota Bharu", airportName: "Sultan Ismail Petra Airport" },
  Melaka: { center: { lat: 2.1896, lng: 102.2501 }, airport: { lat: 2.2634, lng: 102.251 }, landmark: "Jonker Street", airportName: "Melaka International Airport" },
  "Negeri Sembilan": { center: { lat: 2.7258, lng: 101.9424 }, airport: { lat: 2.7456, lng: 101.7106 }, landmark: "Seremban", airportName: "Kuala Lumpur International Airport" },
  Pahang: { center: { lat: 3.8077, lng: 103.326 }, airport: { lat: 3.7754, lng: 103.2091 }, landmark: "Kuantan", airportName: "Sultan Ahmad Shah Airport" },
  Perak: { center: { lat: 4.5975, lng: 101.0901 }, airport: { lat: 4.5679, lng: 101.0922 }, landmark: "Ipoh Old Town", airportName: "Sultan Azlan Shah Airport" },
  Perlis: { center: { lat: 6.4414, lng: 100.1986 }, airport: { lat: 6.1897, lng: 100.3982 }, landmark: "Kangar", airportName: "Sultan Abdul Halim Airport" },
  Sabah: { center: { lat: 5.9804, lng: 116.0735 }, airport: { lat: 5.9372, lng: 116.0512 }, landmark: "Kota Kinabalu", airportName: "Kota Kinabalu International Airport" },
  Sarawak: { center: { lat: 1.5533, lng: 110.3592 }, airport: { lat: 1.4847, lng: 110.3469 }, landmark: "Kuching Waterfront", airportName: "Kuching International Airport" },
  Selangor: { center: { lat: 3.0738, lng: 101.5183 }, airport: { lat: 2.7456, lng: 101.7106 }, landmark: "Shah Alam", airportName: "Kuala Lumpur International Airport" },
  "Kuala Lumpur": { center: { lat: 3.1478, lng: 101.6953 }, airport: { lat: 2.7456, lng: 101.7106 }, landmark: "Bukit Bintang", airportName: "Kuala Lumpur International Airport" },
  Putrajaya: { center: { lat: 2.9264, lng: 101.6964 }, airport: { lat: 2.7456, lng: 101.7106 }, landmark: "Putrajaya Sentral", airportName: "Kuala Lumpur International Airport" },
  Labuan: { center: { lat: 5.2831, lng: 115.2308 }, airport: { lat: 5.3007, lng: 115.2502 }, landmark: "Labuan Town", airportName: "Labuan Airport" },
  Terengganu: { center: { lat: 5.3296, lng: 103.137 }, airport: { lat: 5.3826, lng: 103.1033 }, landmark: "Kuala Terengganu", airportName: "Sultan Mahmud Airport" },
  "Central Singapore": { center: { lat: 1.2839, lng: 103.8607 }, airport: { lat: 1.3644, lng: 103.9915 }, landmark: "Marina Bay", airportName: "Changi Airport" },
  "East Singapore": { center: { lat: 1.3521, lng: 103.9457 }, airport: { lat: 1.3644, lng: 103.9915 }, landmark: "East Coast Park", airportName: "Changi Airport" },
  "North-East Singapore": { center: { lat: 1.3984, lng: 103.9072 }, airport: { lat: 1.3644, lng: 103.9915 }, landmark: "Punggol Waterway", airportName: "Changi Airport" },
  "North Singapore": { center: { lat: 1.4382, lng: 103.789 }, airport: { lat: 1.3644, lng: 103.9915 }, landmark: "Singapore Zoo", airportName: "Changi Airport" },
  "West Singapore": { center: { lat: 1.3354, lng: 103.7069 }, airport: { lat: 1.3644, lng: 103.9915 }, landmark: "Jurong Lake Gardens", airportName: "Changi Airport" },
};

const HOTEL_SEARCH_QUERY_BY_PLACE = {
  Johor: "Johor Bahru hotels",
  Kedah: "Langkawi hotels",
  Kelantan: "Kota Bharu hotels",
  Melaka: "Melaka hotels",
  "Negeri Sembilan": "Port Dickson hotels",
  Pahang: "Kuantan hotels",
  Penang: "George Town Penang hotels",
  Perak: "Ipoh hotels",
  Perlis: "Kangar hotels",
  Sabah: "Kota Kinabalu hotels",
  Sarawak: "Kuching hotels",
  Selangor: "Petaling Jaya hotels",
  Terengganu: "Kuala Terengganu hotels",
  "Kuala Lumpur": "Kuala Lumpur hotels",
  Labuan: "Labuan hotels",
  Putrajaya: "Putrajaya hotels",
  "Central Singapore": "Singapore hotels",
  "East Singapore": "Singapore hotels",
  "North-East Singapore": "Singapore hotels",
  "North Singapore": "Singapore hotels",
  "West Singapore": "Singapore hotels",
};

const TRANSPORT_FAMOUS_PLACES_BY_REGION = {
  johor: {
    airport: ["Senai International Airport"],
    mall: ["Johor Bahru City Square", "KSL City Mall", "Paradigm Mall Johor Bahru", "Mid Valley Southkey"],
    hotel: ["DoubleTree by Hilton Johor Bahru", "Amari Johor Bahru", "Renaissance Johor Bahru Hotel"],
    tourist_attraction: ["LEGOLAND Malaysia", "Desaru Coast", "Johor Premium Outlets", "Sultan Abu Bakar State Mosque"],
    bus_terminal: ["Larkin Sentral", "Terminal Bas Batu Pahat", "Mersing Bus Terminal"],
    ferry_terminal: ["Puteri Harbour International Ferry Terminal", "Tanjung Belungkor Ferry Terminal", "Mersing Jetty"],
    rail_mrt_lrt: ["JB Sentral", "Kempas Baru Railway Station"],
    famous_food: ["Hiap Joo Bakery", "Restoran Hua Mui", "Kam Long Ah Zai Curry Fish Head"],
    area: ["Johor Bahru", "Desaru", "Mersing", "Batu Pahat", "Kulai"]
  },
  kedah: {
    airport: ["Langkawi International Airport", "Sultan Abdul Halim Airport"],
    mall: ["Aman Central", "Langkawi Fair Shopping Mall", "Cenang Mall"],
    hotel: ["The Datai Langkawi", "The Ritz-Carlton Langkawi", "Pelangi Beach Resort & Spa"],
    tourist_attraction: ["Langkawi Sky Bridge", "Pantai Cenang", "Kilim Geoforest Park", "Alor Setar Tower", "Zahir Mosque"],
    bus_terminal: ["Shahab Perdana Bus Terminal", "Kuala Kedah Bus Terminal"],
    ferry_terminal: ["Kuah Jetty", "Kuala Kedah Jetty", "Kuala Perlis Jetty"],
    rail_mrt_lrt: ["Alor Setar Railway Station", "Anak Bukit Railway Station"],
    famous_food: ["Nasi Lemak Royale Kedah", "Pekan Rabu", "Laksa Teluk Kechai"],
    area: ["Langkawi", "Alor Setar", "Kuala Kedah", "Sungai Petani", "Kulim"]
  },
  kelantan: {
    airport: ["Sultan Ismail Petra Airport"],
    mall: ["KB Mall", "AEON Mall Kota Bharu", "Billion Shopping Centre"],
    hotel: ["Perdana Kota Bharu", "Grand Riverview Hotel", "Ibis Styles Kota Bharu"],
    tourist_attraction: ["Siti Khadijah Market", "Istana Jahar", "Pantai Cahaya Bulan", "Wat Photivihan"],
    bus_terminal: ["Terminal Bas Kota Bharu", "Terminal Bas Lembah Sireh"],
    ferry_terminal: ["Kuala Besut Jetty"],
    rail_mrt_lrt: ["Wakaf Bharu Railway Station", "Tumpat Railway Station"],
    famous_food: ["Nasi Ulam Cikgu", "Kopitiam Kita", "Ayam Percik Yati"],
    area: ["Kota Bharu", "Tumpat", "Wakaf Bharu", "Pasir Mas", "Kuala Besut"]
  },
  melaka: {
    airport: ["Melaka International Airport"],
    mall: ["Dataran Pahlawan Melaka Megamall", "Mahkota Parade", "AEON Bandaraya Melaka"],
    hotel: ["Casa del Rio Melaka", "The Majestic Malacca", "Hatten Hotel Melaka"],
    tourist_attraction: ["Jonker Street", "A Famosa", "Stadthuys", "Melaka River Cruise", "Menara Taming Sari"],
    bus_terminal: ["Melaka Sentral"],
    ferry_terminal: ["Melaka International Ferry Terminal"],
    rail_mrt_lrt: ["Pulau Sebang/Tampin Railway Station"],
    famous_food: ["Capitol Satay Celup", "Jonker 88", "Nancy's Kitchen", "Klebang Coconut Shake"],
    area: ["Bandar Hilir", "Jonker Street", "Ayer Keroh", "Klebang", "Melaka Raya"]
  },
  negeri_sembilan: {
    airport: [],
    mall: ["Palm Mall Seremban", "AEON Mall Seremban 2", "Seremban Gateway"],
    hotel: ["Lexis Hibiscus Port Dickson", "Avillion Port Dickson", "Royale Chulan Seremban"],
    tourist_attraction: ["Port Dickson Beach", "Army Museum Port Dickson", "Seremban Lake Garden", "Sri Menanti Palace"],
    bus_terminal: ["Terminal One Seremban", "Port Dickson Bus Terminal"],
    ferry_terminal: [],
    rail_mrt_lrt: ["Seremban Railway Station", "Nilai Railway Station", "Bahau Railway Station"],
    famous_food: ["Haji Shariff Cendol", "Seremban Siew Pau", "Quinn Seremban Beef Noodles"],
    area: ["Seremban", "Port Dickson", "Nilai", "Bahau", "Kuala Pilah"]
  },
  pahang: {
    airport: ["Sultan Haji Ahmad Shah Airport"],
    mall: ["East Coast Mall", "Kuantan City Mall", "SkyAvenue Genting"],
    hotel: ["Resorts World Genting", "Hyatt Regency Kuantan Resort", "Cameron Highlands Resort"],
    tourist_attraction: ["Genting Highlands", "Cameron Highlands", "Taman Negara", "Teluk Cempedak", "Fraser's Hill"],
    bus_terminal: ["Terminal Sentral Kuantan", "Tanah Rata Bus Terminal", "Genting Awana Bus Terminal"],
    ferry_terminal: ["Mersing Jetty for Tioman access", "Tanjung Gemok Jetty"],
    rail_mrt_lrt: ["Kuala Lipis Railway Station", "Jerantut Railway Station", "Mentakab Railway Station"],
    famous_food: ["Restoran Hoi Yin Curry Mee", "Akob Patin House", "Cameron Highlands steamboat"],
    area: ["Kuantan", "Genting Highlands", "Cameron Highlands", "Temerloh", "Jerantut"]
  },
  penang: {
    airport: ["Penang International Airport"],
    mall: ["Queensbay Mall", "Gurney Plaza", "Gurney Paragon", "1st Avenue Mall", "Design Village Outlet Mall"],
    hotel: ["Eastern & Oriental Hotel", "Shangri-La Rasa Sayang", "The Prestige Hotel Penang", "G Hotel Gurney"],
    tourist_attraction: ["George Town UNESCO Area", "Penang Hill", "Kek Lok Si Temple", "Batu Ferringhi Beach", "Clan Jetties"],
    bus_terminal: ["Sungai Nibong Bus Terminal", "Komtar Bus Terminal", "Weld Quay Bus Terminal"],
    ferry_terminal: ["Pangkalan Raja Tun Uda Ferry Terminal", "Sultan Abdul Halim Ferry Terminal", "Swettenham Pier Cruise Terminal"],
    rail_mrt_lrt: ["Butterworth Railway Station", "Penang Sentral"],
    famous_food: ["Penang Road Famous Teochew Chendul", "Sister Curry Mee", "Gurney Drive Hawker Centre", "Air Itam Laksa"],
    area: ["George Town", "Bayan Lepas", "Batu Ferringhi", "Tanjung Bungah", "Butterworth"]
  },
  perak: {
    airport: ["Sultan Azlan Shah Airport"],
    mall: ["Ipoh Parade", "AEON Mall Kinta City", "AEON Mall Ipoh Station 18"],
    hotel: ["The Banjaran Hotsprings Retreat", "WEIL Hotel", "M Boutique Hotel Ipoh"],
    tourist_attraction: ["Lost World of Tambun", "Kellie's Castle", "Ipoh Old Town", "Pangkor Island", "Concubine Lane"],
    bus_terminal: ["Terminal Amanjaya", "Lumut Bus Terminal", "Taiping Bus Terminal"],
    ferry_terminal: ["Lumut Jetty", "Marina Island Jetty"],
    rail_mrt_lrt: ["Ipoh Railway Station", "Taiping Railway Station", "Batu Gajah Railway Station"],
    famous_food: ["Lou Wong Bean Sprout Chicken", "Nam Heong White Coffee", "Thean Chun Ipoh"],
    area: ["Ipoh", "Taiping", "Lumut", "Pangkor", "Kampar"]
  },
  perlis: {
    airport: [],
    mall: ["C-Mart Arau", "Kayangan Square"],
    hotel: ["Putra Palace Kangar", "Hotel Seri Malaysia Kangar"],
    tourist_attraction: ["Wang Kelian View Point", "Gua Kelam", "Arau Royal Palace", "Perlis State Park"],
    bus_terminal: ["Kangar Bus Terminal", "Arau Bus Terminal"],
    ferry_terminal: ["Kuala Perlis Jetty"],
    rail_mrt_lrt: ["Arau Railway Station", "Padang Besar Railway Station"],
    famous_food: ["Anjung Keli", "Kak Su Laksa", "Restoran Api Api Ikan Bakar"],
    area: ["Kangar", "Arau", "Kuala Perlis", "Padang Besar", "Wang Kelian"]
  },
  sabah: {
    airport: ["Kota Kinabalu International Airport", "Sandakan Airport", "Tawau Airport"],
    mall: ["Imago Shopping Mall", "Suria Sabah", "Centre Point Sabah", "1Borneo Hypermall"],
    hotel: ["Shangri-La Tanjung Aru", "Hyatt Centric Kota Kinabalu", "Le Meridien Kota Kinabalu"],
    tourist_attraction: ["Mount Kinabalu", "Tunku Abdul Rahman Marine Park", "Sepilok Orangutan Rehabilitation Centre", "Kundasang", "Sipadan Island"],
    bus_terminal: ["Inanam Bus Terminal", "North Bus Terminal Kota Kinabalu", "Tawau Bus Terminal", "Sandakan Bus Terminal"],
    ferry_terminal: ["Jesselton Point Ferry Terminal", "Semporna Jetty"],
    rail_mrt_lrt: ["Tanjung Aru Railway Station", "Beaufort Railway Station"],
    famous_food: ["Welcome Seafood Restaurant", "Yee Fung Laksa", "Tuaran Mee Restaurant"],
    area: ["Kota Kinabalu", "Kundasang", "Sandakan", "Semporna", "Tawau"]
  },
  sarawak: {
    airport: ["Kuching International Airport", "Miri Airport", "Sibu Airport", "Bintulu Airport"],
    mall: ["The Spring Kuching", "Vivacity Megamall", "Bintang Megamall Miri", "ParkCity Mall Bintulu"],
    hotel: ["Pullman Kuching", "The Waterfront Hotel Kuching", "Miri Marriott Resort & Spa"],
    tourist_attraction: ["Bako National Park", "Sarawak Cultural Village", "Kuching Waterfront", "Mulu National Park", "Niah Caves"],
    bus_terminal: ["Kuching Sentral", "Miri Bus Terminal", "Sibu Bus Terminal"],
    ferry_terminal: ["Sibu Express Boat Terminal", "Kuching Pending Ferry Terminal"],
    rail_mrt_lrt: [],
    famous_food: ["Chong Choon Cafe", "Top Spot Food Court", "Lepau Restaurant", "Siniawan Night Market"],
    area: ["Kuching", "Miri", "Sibu", "Bintulu", "Mulu"]
  },
  selangor: {
    airport: ["Sultan Abdul Aziz Shah Airport", "KLIA", "KLIA2"],
    mall: ["Sunway Pyramid", "1 Utama", "IOI City Mall", "Setia City Mall", "The Curve"],
    hotel: ["Sunway Resort Hotel", "One World Hotel", "M Resort & Hotel"],
    tourist_attraction: ["Batu Caves", "Sunway Lagoon", "i-City Shah Alam", "Kuala Selangor Fireflies", "Farm In The City"],
    bus_terminal: ["Terminal Bersepadu Selatan", "Shah Alam Bus Terminal", "Klang Sentral"],
    ferry_terminal: ["Pulau Ketam Jetty", "Kuala Selangor Jetty"],
    rail_mrt_lrt: ["Subang Jaya Station", "Kajang MRT Station", "Mutiara Damansara MRT Station", "Kelana Jaya LRT Station"],
    famous_food: ["Village Park Restaurant", "Lala Chong Seafood", "Klang Bak Kut Teh"],
    area: ["Petaling Jaya", "Shah Alam", "Subang Jaya", "Klang", "Kajang"]
  },
  terengganu: {
    airport: ["Sultan Mahmud Airport"],
    mall: ["KTCC Mall", "Mesra Mall", "Paya Bunga Square"],
    hotel: ["Tanjong Jara Resort", "The Taaras Beach & Spa Resort", "Primula Beach Hotel"],
    tourist_attraction: ["Redang Island", "Perhentian Islands", "Crystal Mosque", "Pasar Payang", "Kapas Island"],
    bus_terminal: ["Kuala Terengganu Bus Terminal", "Dungun Bus Terminal"],
    ferry_terminal: ["Shahbandar Jetty", "Merang Jetty", "Kuala Besut Jetty"],
    rail_mrt_lrt: [],
    famous_food: ["Warung Pok Nong", "Nasi Dagang Atas Tol", "Keropok Lekor Losong"],
    area: ["Kuala Terengganu", "Redang", "Perhentian", "Dungun", "Kuala Besut"]
  },
  kuala_lumpur: {
    airport: [],
    mall: ["Suria KLCC", "Pavilion Kuala Lumpur", "Mid Valley Megamall", "The Exchange TRX", "Berjaya Times Square"],
    hotel: ["Mandarin Oriental Kuala Lumpur", "Grand Hyatt Kuala Lumpur", "The RuMa Hotel", "EQ Kuala Lumpur"],
    tourist_attraction: ["Petronas Twin Towers", "KL Tower", "Merdeka Square", "Central Market", "Bukit Bintang"],
    bus_terminal: ["Terminal Bersepadu Selatan", "Pudu Sentral", "KL Sentral Bus Stop"],
    ferry_terminal: [],
    rail_mrt_lrt: ["KL Sentral", "Bukit Bintang MRT", "Pasar Seni MRT/LRT", "KLCC LRT", "Masjid Jamek LRT"],
    famous_food: ["Jalan Alor", "Nasi Kandar Pelita", "Village Park nearby PJ", "Madam Kwan's"],
    area: ["Bukit Bintang", "KLCC", "Chinatown", "Bangsar", "Mont Kiara"]
  },
  labuan: {
    airport: ["Labuan Airport"],
    mall: ["Financial Park Labuan", "Ujana Kewangan Shopping Complex"],
    hotel: ["Dorsett Grand Labuan", "Palm Beach Resort & Spa Labuan"],
    tourist_attraction: ["Labuan War Cemetery", "Surrender Point", "Labuan Marine Museum", "Papan Island"],
    bus_terminal: ["Labuan Bus Terminal"],
    ferry_terminal: ["Labuan International Ferry Terminal", "Menumbok Ferry Terminal"],
    rail_mrt_lrt: [],
    famous_food: ["Mawilla Yacht Club Restaurant", "Anjung Ketam", "Labuan seafood restaurants"],
    area: ["Victoria", "Financial Park", "Patau-Patau", "Papan Island"]
  },
  putrajaya: {
    airport: [],
    mall: ["IOI City Mall", "Alamanda Shopping Centre"],
    hotel: ["Putrajaya Marriott Hotel", "Pulse Grande Hotel", "DoubleTree by Hilton Putrajaya Lakeside"],
    tourist_attraction: ["Putra Mosque", "Putrajaya Lake", "Perdana Putra", "Putrajaya Botanical Garden", "Seri Wawasan Bridge"],
    bus_terminal: ["Putrajaya Sentral"],
    ferry_terminal: ["Putrajaya Lake Cruise Jetty"],
    rail_mrt_lrt: ["Putrajaya Sentral", "Putrajaya & Cyberjaya ERL Station"],
    famous_food: ["Umaii Restaurant", "Saba Restaurant Cyberjaya", "Putrajaya seafood restaurants"],
    area: ["Presint 1", "Presint 2", "Presint 3", "Putrajaya Sentral", "Cyberjaya"]
  },
  singapore: {
    airport: ["Changi Airport", "Jewel Changi Airport"],
    mall: ["ION Orchard", "VivoCity", "Marina Bay Sands Shoppes", "Bugis Junction"],
    hotel: ["Marina Bay Sands", "Raffles Singapore", "The Fullerton Hotel", "Mandarin Oriental Singapore"],
    tourist_attraction: ["Gardens by the Bay", "Marina Bay Sands", "Merlion Park", "Sentosa", "Singapore Botanic Gardens", "Singapore Zoo"],
    bus_terminal: ["Queen Street Bus Terminal", "Golden Mile Tower Bus Terminal", "HarbourFront Bus Interchange"],
    ferry_terminal: ["HarbourFront Ferry Terminal", "Tanah Merah Ferry Terminal", "Marina South Pier"],
    rail_mrt_lrt: ["Changi Airport MRT", "Bayfront MRT", "Orchard MRT", "Dhoby Ghaut MRT", "HarbourFront MRT", "City Hall MRT"],
    famous_food: ["Maxwell Food Centre", "Lau Pa Sat", "Old Airport Road Food Centre", "Newton Food Centre", "Chinatown Complex Food Centre"],
    area: ["Marina Bay", "Orchard", "Sentosa", "Chinatown", "Bugis", "Little India"]
  }
};

const TRANSPORT_CATEGORY_LABELS = {
  airport: "Airport",
  mall: "Mall",
  hotel: "Hotel",
  tourist_attraction: "Tourist attraction",
  bus_terminal: "Bus Terminal",
  ferry_terminal: "Ferry Terminal",
  rail_mrt_lrt: "LRT/MRT/Bus stop",
  famous_food: "Famous food places",
  area: "Area"
};

const TRANSPORT_LOCATION_COORDINATE_OVERRIDES = {
  penang: {
    "airport-penang-international-airport": { lat: 5.2971, lng: 100.2772 },
    "mall-queensbay-mall": { lat: 5.3327, lng: 100.3077 },
    "mall-gurney-plaza": { lat: 5.4370, lng: 100.3091 },
    "mall-gurney-paragon": { lat: 5.4382, lng: 100.3099 },
    "mall-1st-avenue-mall": { lat: 5.4117, lng: 100.3311 },
    "hotel-eastern-and-oriental-hotel": { lat: 5.4234, lng: 100.3357 },
    "hotel-shangri-la-rasa-sayang": { lat: 5.4706, lng: 100.2447 },
    "hotel-the-prestige-hotel-penang": { lat: 5.4216, lng: 100.3393 },
    "hotel-g-hotel-gurney": { lat: 5.4378, lng: 100.3098 },
    "tourist-attraction-george-town-unesco-area": { lat: 5.4145, lng: 100.3292 },
    "tourist-attraction-penang-hill": { lat: 5.4084, lng: 100.2766 },
    "tourist-attraction-kek-lok-si-temple": { lat: 5.4009, lng: 100.2736 },
    "tourist-attraction-batu-ferringhi-beach": { lat: 5.4750, lng: 100.2453 },
    "tourist-attraction-clan-jetties": { lat: 5.4148, lng: 100.3406 },
    "bus-terminal-sungai-nibong-bus-terminal": { lat: 5.3318, lng: 100.3078 },
    "bus-terminal-komtar-bus-terminal": { lat: 5.4140, lng: 100.3286 },
    "bus-terminal-weld-quay-bus-terminal": { lat: 5.4168, lng: 100.3425 },
    "ferry-terminal-swettenham-pier-cruise-terminal": { lat: 5.4224, lng: 100.3398 },
    "rail-mrt-lrt-butterworth-railway-station": { lat: 5.3997, lng: 100.3633 },
    "rail-mrt-lrt-penang-sentral": { lat: 5.4007, lng: 100.3627 },
    "famous-food-penang-road-famous-teochew-chendul": { lat: 5.4193, lng: 100.3301 },
    "famous-food-gurney-drive-hawker-centre": { lat: 5.4398, lng: 100.3084 },
    "famous-food-air-itam-laksa": { lat: 5.3935, lng: 100.2762 },
    "area-george-town": { lat: 5.4145, lng: 100.3292 },
    "area-bayan-lepas": { lat: 5.3213, lng: 100.2807 },
    "area-batu-ferringhi": { lat: 5.4708, lng: 100.2449 },
    "area-tanjung-bungah": { lat: 5.4569, lng: 100.2815 },
    "area-butterworth": { lat: 5.3997, lng: 100.3633 }
  },
  sabah: {
    "airport-kota-kinabalu-international-airport": { lat: 5.9372, lng: 116.0512 },
    "airport-sandakan-airport": { lat: 5.9009, lng: 118.0595 },
    "airport-tawau-airport": { lat: 4.3132, lng: 118.1219 },
    "bus-terminal-inanam-bus-terminal": { lat: 5.9784, lng: 116.1062 },
    "bus-terminal-north-bus-terminal-kota-kinabalu": { lat: 5.9780, lng: 116.0688 },
    "bus-terminal-tawau-bus-terminal": { lat: 4.2492, lng: 117.8872 },
    "bus-terminal-sandakan-bus-terminal": { lat: 5.8393, lng: 118.1170 },
    "rail-mrt-lrt-tanjung-aru-railway-station": { lat: 5.9456, lng: 116.0490 },
    "rail-mrt-lrt-beaufort-railway-station": { lat: 5.3454, lng: 115.7448 },
    "area-kota-kinabalu": { lat: 5.9804, lng: 116.0735 },
    "area-sandakan": { lat: 5.8393, lng: 118.1170 },
    "area-tawau": { lat: 4.2492, lng: 117.8872 }
  },
  sarawak: {
    "bus-terminal-kuching-sentral": { lat: 1.5395, lng: 110.3587 },
    "bus-terminal-miri-bus-terminal": { lat: 4.3995, lng: 113.9914 },
    "bus-terminal-sibu-bus-terminal": { lat: 2.2876, lng: 111.8303 }
  }
};

const TRANSPORT_PRECISE_PLACE_LOCATIONS = {
  penang: [
    { id: "airport-penang-international-airport", label: "Penang International Airport", category: "Airport", point: { lat: 5.2971, lng: 100.2772 } },
    { id: "mall-queensbay-mall", label: "Queensbay Mall", category: "Mall", point: { lat: 5.3327, lng: 100.3077 } },
    { id: "mall-gurney-plaza", label: "Gurney Plaza", category: "Mall", point: { lat: 5.4370, lng: 100.3091 } },
    { id: "mall-gurney-paragon", label: "Gurney Paragon", category: "Mall", point: { lat: 5.4382, lng: 100.3099 } },
    { id: "mall-1st-avenue-mall", label: "1st Avenue Mall", category: "Mall", point: { lat: 5.4117, lng: 100.3311 } },
    { id: "mall-design-village-outlet-mall", label: "Design Village Outlet Mall", category: "Mall", point: { lat: 5.2416, lng: 100.4467 } },
    { id: "hotel-eastern-and-oriental-hotel", label: "Eastern & Oriental Hotel", category: "Hotel", point: { lat: 5.4234, lng: 100.3357 } },
    { id: "hotel-shangri-la-rasa-sayang", label: "Shangri-La Rasa Sayang", category: "Hotel", point: { lat: 5.4706, lng: 100.2447 } },
    { id: "hotel-the-prestige-hotel-penang", label: "The Prestige Hotel Penang", category: "Hotel", point: { lat: 5.4216, lng: 100.3393 } },
    { id: "hotel-g-hotel-gurney", label: "G Hotel Gurney", category: "Hotel", point: { lat: 5.4378, lng: 100.3098 } },
    { id: "tourist-attraction-george-town-unesco-area", label: "George Town UNESCO Area", category: "Tourist attraction", point: { lat: 5.4145, lng: 100.3292 } },
    { id: "tourist-attraction-penang-hill", label: "Penang Hill", category: "Tourist attraction", point: { lat: 5.4084, lng: 100.2766 } },
    { id: "tourist-attraction-kek-lok-si-temple", label: "Kek Lok Si Temple", category: "Tourist attraction", point: { lat: 5.4009, lng: 100.2736 } },
    { id: "tourist-attraction-batu-ferringhi-beach", label: "Batu Ferringhi Beach", category: "Tourist attraction", point: { lat: 5.4750, lng: 100.2453 } },
    { id: "tourist-attraction-clan-jetties", label: "Clan Jetties", category: "Tourist attraction", point: { lat: 5.4148, lng: 100.3406 } },
    { id: "bus-terminal-sungai-nibong-bus-terminal", label: "Sungai Nibong Bus Terminal", category: "Bus Terminal", point: { lat: 5.3318, lng: 100.3078 } },
    { id: "bus-terminal-komtar-bus-terminal", label: "Komtar Bus Terminal", category: "Bus Terminal", point: { lat: 5.4140, lng: 100.3286 } },
    { id: "bus-terminal-weld-quay-bus-terminal", label: "Weld Quay Bus Terminal", category: "Bus Terminal", point: { lat: 5.4168, lng: 100.3425 } },
    { id: "ferry-terminal-pangkalan-raja-tun-uda-ferry-terminal", label: "Pangkalan Raja Tun Uda Ferry Terminal", category: "Ferry Terminal", point: { lat: 5.4161, lng: 100.3403 } },
    { id: "ferry-terminal-sultan-abdul-halim-ferry-terminal", label: "Sultan Abdul Halim Ferry Terminal", category: "Ferry Terminal", point: { lat: 5.3997, lng: 100.3633 } },
    { id: "ferry-terminal-swettenham-pier-cruise-terminal", label: "Swettenham Pier Cruise Terminal", category: "Ferry Terminal", point: { lat: 5.4224, lng: 100.3398 } },
    { id: "rail-mrt-lrt-butterworth-railway-station", label: "Butterworth Railway Station", category: "LRT/MRT/Bus stop", point: { lat: 5.3997, lng: 100.3633 } },
    { id: "rail-mrt-lrt-penang-sentral", label: "Penang Sentral", category: "LRT/MRT/Bus stop", point: { lat: 5.4007, lng: 100.3627 } },
    { id: "famous-food-penang-road-famous-teochew-chendul", label: "Penang Road Famous Teochew Chendul", category: "Famous food places", point: { lat: 5.4193, lng: 100.3301 } },
    { id: "famous-food-sister-curry-mee", label: "Sister Curry Mee", category: "Famous food places", point: { lat: 5.4170, lng: 100.3291 } },
    { id: "famous-food-gurney-drive-hawker-centre", label: "Gurney Drive Hawker Centre", category: "Famous food places", point: { lat: 5.4398, lng: 100.3084 } },
    { id: "famous-food-air-itam-laksa", label: "Air Itam Laksa", category: "Famous food places", point: { lat: 5.3935, lng: 100.2762 } },
    { id: "area-george-town", label: "George Town", category: "Area", point: { lat: 5.4145, lng: 100.3292 } },
    { id: "area-bayan-lepas", label: "Bayan Lepas", category: "Area", point: { lat: 5.3213, lng: 100.2807 } },
    { id: "area-batu-ferringhi", label: "Batu Ferringhi", category: "Area", point: { lat: 5.4708, lng: 100.2449 } },
    { id: "area-tanjung-bungah", label: "Tanjung Bungah", category: "Area", point: { lat: 5.4569, lng: 100.2815 } },
    { id: "area-butterworth", label: "Butterworth", category: "Area", point: { lat: 5.3997, lng: 100.3633 } }
  ],
  singapore: [
    { id: "airport-changi-airport", label: "Changi Airport", category: "Airport", point: { lat: 1.3644, lng: 103.9915 } },
    { id: "airport-jewel-changi-airport", label: "Jewel Changi Airport", category: "Airport", point: { lat: 1.3602, lng: 103.9890 } },
    { id: "mall-ion-orchard", label: "ION Orchard", category: "Mall", point: { lat: 1.3046, lng: 103.8318 } },
    { id: "mall-vivocity", label: "VivoCity", category: "Mall", point: { lat: 1.2644, lng: 103.8223 } },
    { id: "mall-marina-bay-sands-shoppes", label: "Marina Bay Sands Shoppes", category: "Mall", point: { lat: 1.2847, lng: 103.8590 } },
    { id: "mall-bugis-junction", label: "Bugis Junction", category: "Mall", point: { lat: 1.2991, lng: 103.8550 } },
    { id: "hotel-marina-bay-sands", label: "Marina Bay Sands", category: "Hotel", point: { lat: 1.2834, lng: 103.8607 } },
    { id: "hotel-raffles-singapore", label: "Raffles Singapore", category: "Hotel", point: { lat: 1.2949, lng: 103.8546 } },
    { id: "hotel-the-fullerton-hotel", label: "The Fullerton Hotel", category: "Hotel", point: { lat: 1.2862, lng: 103.8536 } },
    { id: "hotel-mandarin-oriental-singapore", label: "Mandarin Oriental Singapore", category: "Hotel", point: { lat: 1.2905, lng: 103.8575 } },
    { id: "tourist-attraction-gardens-by-the-bay", label: "Gardens by the Bay", category: "Tourist attraction", point: { lat: 1.2816, lng: 103.8636 } },
    { id: "tourist-attraction-marina-bay-sands", label: "Marina Bay Sands", category: "Tourist attraction", point: { lat: 1.2834, lng: 103.8607 } },
    { id: "tourist-attraction-merlion-park", label: "Merlion Park", category: "Tourist attraction", point: { lat: 1.2868, lng: 103.8545 } },
    { id: "tourist-attraction-sentosa", label: "Sentosa", category: "Tourist attraction", point: { lat: 1.2494, lng: 103.8303 } },
    { id: "tourist-attraction-singapore-botanic-gardens", label: "Singapore Botanic Gardens", category: "Tourist attraction", point: { lat: 1.3138, lng: 103.8159 } },
    { id: "tourist-attraction-singapore-zoo", label: "Singapore Zoo", category: "Tourist attraction", point: { lat: 1.4043, lng: 103.7930 } },
    { id: "bus-terminal-queen-street-bus-terminal", label: "Queen Street Bus Terminal", category: "Bus Terminal", point: { lat: 1.3004, lng: 103.8541 } },
    { id: "bus-terminal-golden-mile-tower-bus-terminal", label: "Golden Mile Tower Bus Terminal", category: "Bus Terminal", point: { lat: 1.3033, lng: 103.8636 } },
    { id: "bus-terminal-harbourfront-bus-interchange", label: "HarbourFront Bus Interchange", category: "Bus Terminal", point: { lat: 1.2653, lng: 103.8215 } },
    { id: "ferry-terminal-harbourfront-ferry-terminal", label: "HarbourFront Ferry Terminal", category: "Ferry Terminal", point: { lat: 1.2643, lng: 103.8207 } },
    { id: "ferry-terminal-tanah-merah-ferry-terminal", label: "Tanah Merah Ferry Terminal", category: "Ferry Terminal", point: { lat: 1.3149, lng: 104.0412 } },
    { id: "ferry-terminal-marina-south-pier", label: "Marina South Pier", category: "Ferry Terminal", point: { lat: 1.2711, lng: 103.8637 } },
    { id: "rail-mrt-lrt-changi-airport-mrt", label: "Changi Airport MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.3573, lng: 103.9882 } },
    { id: "rail-mrt-lrt-bayfront-mrt", label: "Bayfront MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.2819, lng: 103.8591 } },
    { id: "rail-mrt-lrt-orchard-mrt", label: "Orchard MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.3043, lng: 103.8325 } },
    { id: "rail-mrt-lrt-dhoby-ghaut-mrt", label: "Dhoby Ghaut MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.2991, lng: 103.8455 } },
    { id: "rail-mrt-lrt-harbourfront-mrt", label: "HarbourFront MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.2653, lng: 103.8214 } },
    { id: "rail-mrt-lrt-city-hall-mrt", label: "City Hall MRT", category: "LRT/MRT/Bus stop", point: { lat: 1.2931, lng: 103.8520 } },
    { id: "famous-food-maxwell-food-centre", label: "Maxwell Food Centre", category: "Famous food places", point: { lat: 1.2802, lng: 103.8443 } },
    { id: "famous-food-lau-pa-sat", label: "Lau Pa Sat", category: "Famous food places", point: { lat: 1.2809, lng: 103.8504 } },
    { id: "famous-food-old-airport-road-food-centre", label: "Old Airport Road Food Centre", category: "Famous food places", point: { lat: 1.3083, lng: 103.8850 } },
    { id: "famous-food-newton-food-centre", label: "Newton Food Centre", category: "Famous food places", point: { lat: 1.3127, lng: 103.8390 } },
    { id: "famous-food-chinatown-complex-food-centre", label: "Chinatown Complex Food Centre", category: "Famous food places", point: { lat: 1.2832, lng: 103.8428 } },
    { id: "area-marina-bay", label: "Marina Bay", category: "Area", point: { lat: 1.2820, lng: 103.8587 } },
    { id: "area-orchard", label: "Orchard", category: "Area", point: { lat: 1.3048, lng: 103.8318 } },
    { id: "area-sentosa", label: "Sentosa", category: "Area", point: { lat: 1.2494, lng: 103.8303 } },
    { id: "area-chinatown", label: "Chinatown", category: "Area", point: { lat: 1.2838, lng: 103.8448 } },
    { id: "area-bugis", label: "Bugis", category: "Area", point: { lat: 1.2998, lng: 103.8557 } },
    { id: "area-little-india", label: "Little India", category: "Area", point: { lat: 1.3068, lng: 103.8496 } }
  ]
};

const getTransportPlaceConfig = (place = "") => {
  const baseConfig = TRANSPORT_PLACE_POINTS[place] || {
    center: { lat: 3.1478, lng: 101.6953 },
    airport: { lat: 2.7456, lng: 101.7106 },
    landmark: place || "City Centre",
    airportName: "Main Airport",
  };
  const isSingapore = place.toLowerCase().includes("singapore");

  return {
    ...baseConfig,
    currency: isSingapore ? "SGD" : "RM",
    baseFare: isSingapore ? 4.8 : 6,
    perKm: isSingapore ? 1.35 : 2.2,
    perMinute: isSingapore ? 0.28 : 0.35,
  };
};

const slugifyTransportLocation = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const getTransportRegionKey = (place = "") => {
  const normalizedPlace = String(place).trim().toLowerCase();
  const explicitKeys = {
    "negeri sembilan": "negeri_sembilan",
    "kuala lumpur": "kuala_lumpur",
    "central singapore": "singapore",
    "east singapore": "singapore",
    "north-east singapore": "singapore",
    "north singapore": "singapore",
    "west singapore": "singapore"
  };

  return explicitKeys[normalizedPlace] || normalizedPlace.replace(/\s+/g, "_");
};

const getTransportLocationPoint = ({ config, categoryKey, index, totalItems, label }) => {
  if (categoryKey === "airport") {
    const offset = index * 0.012;
    return {
      lat: config.airport.lat + offset,
      lng: config.airport.lng + offset
    };
  }

  const categoryOffsets = {
    mall: { lat: -0.018, lng: 0.014 },
    hotel: { lat: 0.012, lng: 0.01 },
    tourist_attraction: { lat: 0.03, lng: -0.026 },
    bus_terminal: { lat: 0.008, lng: 0.021 },
    ferry_terminal: { lat: 0.015, lng: 0.034 },
    rail_mrt_lrt: { lat: 0.004, lng: 0.012 },
    famous_food: { lat: -0.006, lng: 0.004 },
    area: { lat: 0.022, lng: -0.01 }
  };
  const baseOffset = categoryOffsets[categoryKey] || { lat: 0.014, lng: 0.014 };
  const spread = index - (totalItems - 1) / 2;
  const labelBias = (label.length % 5) * 0.0025;

  return {
    lat: config.center.lat + baseOffset.lat + spread * 0.018 + labelBias,
    lng: config.center.lng + baseOffset.lng + spread * 0.02 - labelBias / 2
  };
};

const getTransportPlaceLocations = (place = "", config = getTransportPlaceConfig(place)) => {
  const regionKey = getTransportRegionKey(place);
  const preciseLocations = TRANSPORT_PRECISE_PLACE_LOCATIONS[regionKey];
  const presetRegion = TRANSPORT_FAMOUS_PLACES_BY_REGION[regionKey];
  const coordinateOverrides = TRANSPORT_LOCATION_COORDINATE_OVERRIDES[regionKey] || {};

  if (Array.isArray(preciseLocations) && preciseLocations.length) {
    return preciseLocations;
  }

  if (presetRegion) {
    const curatedLocations = Object.entries(TRANSPORT_CATEGORY_LABELS).flatMap(([categoryKey, categoryLabel]) => {
      const names = Array.isArray(presetRegion[categoryKey]) ? presetRegion[categoryKey] : [];

      return names.map((label, index) => {
        const id = slugifyTransportLocation(`${categoryKey}-${label}`);

        return {
          id,
          label,
          category: categoryLabel,
          point: coordinateOverrides[id] || getTransportLocationPoint({
            config,
            categoryKey,
            index,
            totalItems: names.length,
            label
          })
        };
      });
    });

    if (curatedLocations.length) {
      return curatedLocations;
    }
  }

  return [
    {
      id: "main-airport",
      label: config.airportName,
      category: "Airport",
      point: config.airport,
    },
    {
      id: "city-centre",
      label: config.landmark,
      category: "Area",
      point: config.center,
    },
  ];
};

let transportLocationCachePromise = null;

const readTransportLocationCache = async () => {
  try {
    const rawCache = await fs.readFile(TRANSPORT_LOCATION_CACHE_FILE, "utf8");
    const parsedCache = JSON.parse(rawCache);
    return parsedCache && typeof parsedCache === "object" ? parsedCache : {};
  } catch (error) {
    if (error.code === "ENOENT") {
      return {};
    }

    throw error;
  }
};

const getTransportLocationCache = async () => {
  if (!transportLocationCachePromise) {
    transportLocationCachePromise = readTransportLocationCache();
  }

  return transportLocationCachePromise;
};

const persistTransportLocationCache = async (cache) => {
  await fs.mkdir(path.dirname(TRANSPORT_LOCATION_CACHE_FILE), { recursive: true });
  await fs.writeFile(TRANSPORT_LOCATION_CACHE_FILE, JSON.stringify(cache, null, 2), "utf8");
};

const getTransportCountryName = (place = "") => (place.toLowerCase().includes("singapore") ? "Singapore" : "Malaysia");

const buildTransportGeocodingQuery = ({ place, location }) => {
  const parts = [location?.label, place, getTransportCountryName(place)].filter(Boolean);
  return parts.join(", ");
};

const geocodeTransportLocation = async ({ place, regionKey, location }) => {
  if (!location?.label) {
    return null;
  }

  const geocodingUrl = new URL(TRANSPORT_GEOCODING_API_URL);
  geocodingUrl.searchParams.set("format", "jsonv2");
  geocodingUrl.searchParams.set("limit", "1");
  geocodingUrl.searchParams.set("q", buildTransportGeocodingQuery({ place, location }));

  const response = await fetch(geocodingUrl, {
    headers: TRANSPORT_GEOCODING_HEADERS,
  });

  if (!response.ok) {
    return null;
  }

  const payload = await response.json();
  const bestMatch = Array.isArray(payload) ? payload[0] : null;
  const lat = Number(bestMatch?.lat);
  const lng = Number(bestMatch?.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const cache = await getTransportLocationCache();
  const nextCache = {
    ...cache,
    [regionKey]: {
      ...(cache[regionKey] || {}),
      [location.id]: {
        lat,
        lng,
        displayName: bestMatch?.display_name || "",
      },
    },
  };

  transportLocationCachePromise = Promise.resolve(nextCache);
  await persistTransportLocationCache(nextCache);

  return { lat, lng };
};

const resolveTransportLocationPoint = async ({ place, regionKey, location }) => {
  if (!location) {
    return null;
  }

  const preciseLocations = TRANSPORT_PRECISE_PLACE_LOCATIONS[regionKey];
  const preciseLocation = Array.isArray(preciseLocations)
    ? preciseLocations.find((entry) => entry.id === location.id)
    : null;

  if (preciseLocation?.point) {
    return preciseLocation.point;
  }

  const coordinateOverrides = TRANSPORT_LOCATION_COORDINATE_OVERRIDES[regionKey];

  if (coordinateOverrides?.[location.id]) {
    return coordinateOverrides[location.id];
  }

  const cache = await getTransportLocationCache();
  const cachedPoint = cache?.[regionKey]?.[location.id];

  if (cachedPoint && Number.isFinite(Number(cachedPoint.lat)) && Number.isFinite(Number(cachedPoint.lng))) {
    return { lat: Number(cachedPoint.lat), lng: Number(cachedPoint.lng) };
  }

  try {
    const geocodedPoint = await geocodeTransportLocation({ place, regionKey, location });

    if (geocodedPoint) {
      return geocodedPoint;
    }
  } catch {
    // Fall back to the generated point when geocoding is temporarily unavailable.
  }

  return location.point;
};

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const getRouteDistanceKm = (origin, destination) => {
  const earthRadiusKm = 6371;
  const latDistance = toRadians(destination.lat - origin.lat);
  const lngDistance = toRadians(destination.lng - origin.lng);
  const startLat = toRadians(origin.lat);
  const endLat = toRadians(destination.lat);
  const haversine =
    Math.sin(latDistance / 2) ** 2 +
    Math.cos(startLat) * Math.cos(endLat) * Math.sin(lngDistance / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine)) * 1.28;
};

const formatDistanceKm = (distanceKm) => `${distanceKm.toFixed(distanceKm >= 10 ? 0 : 1)} km`;

const formatDurationMinutes = (minutes) => {
  const roundedMinutes = Math.max(5, Math.round(minutes));
  const hours = Math.floor(roundedMinutes / 60);
  const remainder = roundedMinutes % 60;

  if (!hours) {
    return `${roundedMinutes} min`;
  }

  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
};

const getEstimatedFareRange = ({ distanceKm, durationMinutes, config }) => {
  const midpoint = config.baseFare + distanceKm * config.perKm + durationMinutes * config.perMinute;
  const low = Math.max(config.baseFare, midpoint * 0.85);
  const high = midpoint * 1.18;

  return `${config.currency} ${Math.round(low)} - ${config.currency} ${Math.round(high)}`;
};

const buildTransportRoutes = (place, originLocationId = "", destinationLocationId = "", resolvedPoints = {}) => {
  const config = getTransportPlaceConfig(place);
  const transportLocations = getTransportPlaceLocations(place, config);
  const defaultOriginLocation =
    transportLocations.find((location) => location.category === "Airport") ||
    transportLocations[0];
  const defaultDestinationLocation =
    transportLocations.find((location) => location.id !== defaultOriginLocation?.id) ||
    transportLocations[0];
  const selectedOriginLocation =
    transportLocations.find((location) => location.id === originLocationId) ||
    defaultOriginLocation;
  const selectedDestinationLocation =
    transportLocations.find((location) => location.id === destinationLocationId) ||
    defaultDestinationLocation;

  if (!selectedOriginLocation || !selectedDestinationLocation || selectedOriginLocation.id === selectedDestinationLocation.id) {
    return [];
  }

  return [
    {
      id: `${selectedOriginLocation.id}-${selectedDestinationLocation.id}`,
      title: `${selectedOriginLocation.label} to ${selectedDestinationLocation.label}`,
      mode: selectedOriginLocation.category === "Airport" || selectedDestinationLocation.category === "Airport" ? "Airport Transfer" : "Taxi / Ride-Hailing",
      originName: selectedOriginLocation.label,
      destinationName: selectedDestinationLocation.label,
      origin: resolvedPoints.origin || selectedOriginLocation.point,
      destination: resolvedPoints.destination || selectedDestinationLocation.point,
    },
  ];
};

const normalizeTaxiScrapeEstimate = (payload = {}, fallback = {}) => {
  if (typeof payload === "string") {
    const normalizedText = payload.replace(/\s+/g, " ").trim();
    const fareMatch = normalizedText.match(/(?:RM|SGD|\$|MYR)\s*\d+(?:\.\d+)?(?:\s*[-–]\s*(?:RM|SGD|\$|MYR)?\s*\d+(?:\.\d+)?)?/i);

    return {
      ...fallback,
      fareRange: fareMatch ? fareMatch[0].replace(/\s+/g, " ") : fallback.fareRange,
      source: normalizedText ? "TaxiScrape API" : fallback.source,
      hasTaxiScrapeFare: Boolean(fareMatch),
      taxiScrapeOutput: normalizedText,
    };
  }

  const candidate = Array.isArray(payload) ? payload[0] : payload;
  const grabServices = Array.isArray(candidate?.grab?.services) ? candidate.grab.services : [];
  const primaryGrabService =
    grabServices.find((service) => Number(service?.ranking) === 1) ||
    grabServices.find((service) => service?.fare?.display) ||
    null;
  const primaryGrabFare = primaryGrabService?.fare?.display;
  const distanceKm = Number(candidate?.distanceKm ?? candidate?.distance_km ?? candidate?.distance?.km);
  const durationMinutes = Number(candidate?.durationMinutes ?? candidate?.duration_minutes ?? candidate?.duration?.minutes);
  const fare =
    primaryGrabFare ||
    candidate?.fareRange ||
    candidate?.fare_range ||
    candidate?.priceRange ||
    candidate?.price_range ||
    candidate?.estimatedFare ||
    candidate?.estimated_fare;

  return {
    ...fallback,
    fareRange: fare ? String(fare) : fallback.fareRange,
    distance: Number.isFinite(distanceKm) ? formatDistanceKm(distanceKm) : fallback.distance,
    duration: Number.isFinite(durationMinutes) ? formatDurationMinutes(durationMinutes) : fallback.duration,
    source: fare || Number.isFinite(distanceKm) || Number.isFinite(durationMinutes) ? "TaxiScrape API" : fallback.source,
    grabServiceName: primaryGrabService?.name || "",
    hasTaxiScrapeFare: Boolean(fare),
    taxiScrapeOutput: candidate,
  };
};

const fetchTaxiScrapeEstimate = async (route, routeEstimate) => {
  if (!TAXISCRAPE_API_KEY || !TAXISCRAPE_API_URL) {
    return routeEstimate;
  }

  try {
    const url = new URL(TAXISCRAPE_API_URL);
    url.searchParams.set("from_lat", route.origin.lat);
    url.searchParams.set("from_lon", route.origin.lng);
    url.searchParams.set("to_lat", route.destination.lat);
    url.searchParams.set("to_lon", route.destination.lng);
    url.searchParams.set("format", url.searchParams.get("format") || "simple");
    url.searchParams.set("originLat", route.origin.lat);
    url.searchParams.set("originLng", route.origin.lng);
    url.searchParams.set("destinationLat", route.destination.lat);
    url.searchParams.set("destinationLng", route.destination.lng);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${TAXISCRAPE_API_KEY}`,
        "x-api-key": TAXISCRAPE_API_KEY,
      },
    });

    if (!response.ok) {
      return routeEstimate;
    }

    const responseText = await response.text();

    try {
      const payload = JSON.parse(responseText);
      const candidate = Array.isArray(payload) ? payload[0] : payload;
      const grabServices = Array.isArray(candidate?.grab?.services) ? candidate.grab.services : [];
      const primaryGrabService =
        grabServices.find((service) => Number(service?.ranking) === 1) ||
        grabServices.find((service) => service?.fare?.display) ||
        null;
      const primaryGrabFare = primaryGrabService?.fare?.display;

      if (primaryGrabFare) {
        return {
          ...routeEstimate,
          fareRange: String(primaryGrabFare),
          source: "TaxiScrape API",
          grabServiceName: primaryGrabService?.name || routeEstimate.grabServiceName || "",
          hasTaxiScrapeFare: true,
          taxiScrapeOutput: candidate,
        };
      }

      return normalizeTaxiScrapeEstimate(payload, routeEstimate);
    } catch {
      return normalizeTaxiScrapeEstimate(responseText, routeEstimate);
    }
  } catch {
    return routeEstimate;
  }
};

const fetchRouteMetrics = async (route) => {
  try {
    const coordinates = `${route.origin.lng},${route.origin.lat};${route.destination.lng},${route.destination.lat}`;
    const response = await fetch(`${OSRM_ROUTE_API_URL}/${coordinates}?overview=false&alternatives=false&steps=false`);

    if (!response.ok) {
      throw new Error(response.statusText);
    }

    const payload = await response.json();
    const routeResult = payload?.routes?.[0];
    const distanceKm = Number(routeResult?.distance) / 1000;
    const durationMinutes = Number(routeResult?.duration) / 60;

    if (!Number.isFinite(distanceKm) || !Number.isFinite(durationMinutes)) {
      throw new Error("Invalid routing response");
    }

    return {
      distanceKm,
      durationMinutes,
      source: "Live route data",
    };
  } catch {
    const distanceKm = getRouteDistanceKm(route.origin, route.destination);
    const isAirportTransfer = route.mode === "Airport Transfer";
    const durationMinutes = distanceKm * (isAirportTransfer ? 2.2 : 2.8) + (isAirportTransfer ? 12 : 8);

    return {
      distanceKm,
      durationMinutes,
      source: "Route estimate",
    };
  }
};

const buildRouteBasedTransportEstimate = async (route, config) => {
  const routeMetrics = await fetchRouteMetrics(route);

  return {
    ...route,
    provider: "Grab",
    fareRange: getEstimatedFareRange({
      distanceKm: routeMetrics.distanceKm,
      durationMinutes: routeMetrics.durationMinutes,
      config,
    }),
    distance: formatDistanceKm(routeMetrics.distanceKm),
    duration: formatDurationMinutes(routeMetrics.durationMinutes),
    source: routeMetrics.source,
    hasTaxiScrapeFare: false,
  };
};

const getStopCoordinate = (stop = {}) => {
  const geometryCoordinates = stop.geometry?.coordinates;
  const lon = Number(stop.lon ?? stop.longitude ?? geometryCoordinates?.[0]);
  const lat = Number(stop.lat ?? stop.latitude ?? geometryCoordinates?.[1]);

  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
};

const getTransitStopMode = (stop = {}) => {
  const properties = stop.properties || stop;
  const feedId = String(properties.feed_version?.feed?.onestop_id || properties.feed_onestop_id || "").toLowerCase();
  const stopId = String(properties.stop_id || properties.stop_code || "").toUpperCase();
  const name = String(properties.name || properties.stop_name || "").toLowerCase();
  const haystack = `${feedId} ${stopId} ${name}`;

  if (stopId.startsWith("KJ") || stopId.startsWith("AG") || stopId.startsWith("SP")) {
    return "LRT Station";
  }

  if (
    stopId.startsWith("NS") ||
    stopId.startsWith("EW") ||
    stopId.startsWith("CG") ||
    stopId.startsWith("NE") ||
    stopId.startsWith("CC") ||
    stopId.startsWith("CE") ||
    stopId.startsWith("DT") ||
    stopId.startsWith("TE") ||
    stopId.startsWith("KG") ||
    stopId.startsWith("PY") ||
    stopId.startsWith("SBK")
  ) {
    return "MRT Station";
  }

  if (
    stopId.startsWith("BP") ||
    stopId.startsWith("ST") ||
    stopId.startsWith("PT") ||
    stopId.startsWith("PE") ||
    stopId.startsWith("PW") ||
    stopId.startsWith("SE") ||
    stopId.startsWith("SW")
  ) {
    return "LRT Station";
  }

  if (stopId.startsWith("MR")) {
    return "Monorail Station";
  }

  if (haystack.includes("rail") || haystack.includes("lrt")) {
    return "LRT / Rail Station";
  }

  if (haystack.includes("mrt")) {
    return "MRT Station";
  }

  return "Bus Stop";
};

const fetchTransitlandStopsByRouteType = async ({
  place,
  routeType,
  limit = 8,
  radius = 5000,
  referencePoint = null,
}) => {
  if (!TRANSITLAND_API_KEY) {
    return [];
  }

  const config = getTransportPlaceConfig(place);
  const queryPoint = referencePoint || config.center;
  const url = new URL(TRANSITLAND_STOPS_API_URL);
  url.searchParams.set("lat", queryPoint.lat);
  url.searchParams.set("lon", queryPoint.lng);
  url.searchParams.set("radius", String(radius));
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("apikey", TRANSITLAND_API_KEY);

  if (routeType !== undefined) {
    url.searchParams.set("served_by_route_type", String(routeType));
  }

  try {
    const response = await fetch(url);

    if (!response.ok) {
      return [];
    }

    const payload = await response.json();
    const stops = Array.isArray(payload?.stops) ? payload.stops : Array.isArray(payload?.features) ? payload.features : [];

    return stops
      .map((stop) => {
        const properties = stop.properties || stop;
        const coordinate = getStopCoordinate(stop);

        return {
          id: properties.onestop_id || properties.id || properties.stop_id || properties.name,
          name: properties.name || properties.stop_name || "Nearby bus stop",
          mode: getTransitStopMode(stop),
          locality: properties.locality || properties.municipality || properties.timezone || "",
          operator: properties.operators?.[0]?.name || properties.operator_name || properties.agency_name || "Transitland",
          distance: coordinate
            ? formatDistanceKm(getRouteDistanceKm(queryPoint, { lat: coordinate.lat, lng: coordinate.lon }) / 1.28)
            : "",
        };
      })
      .filter((stop) => stop.id && stop.name)
      .slice(0, 6);
  } catch {
    return [];
  }
};

const dedupeTransitStops = (stops = []) => {
  const seenStops = new Set();

  return stops.filter((stop) => {
    const key = String(stop.id || stop.name || "").toLowerCase();

    if (!key || seenStops.has(key)) {
      return false;
    }

    seenStops.add(key);
    return true;
  });
};

const fetchTransitlandStops = async (place, referencePoint = null) => {
  const searchPlans = [
    { routeType: 3, limit: 12, radius: 8000 },
    { routeType: 2, limit: 8, radius: 15000 },
    { routeType: 1, limit: 8, radius: 15000 },
    { routeType: undefined, limit: 12, radius: 5000 },
  ];
  const results = await Promise.all(
    searchPlans.map((plan) =>
      fetchTransitlandStopsByRouteType({
        place,
        routeType: plan.routeType,
        limit: plan.limit,
        radius: plan.radius,
        referencePoint,
      })
    )
  );

  return dedupeTransitStops(results.flat()).slice(0, 12);
};

const getOsmTransitStopName = (tags = {}) => {
  const name = String(tags.name || tags["name:en"] || tags["name:ms"] || tags.ref || "").trim();

  if (name) {
    return name;
  }

  const locality = String(tags["addr:street"] || tags["addr:suburb"] || tags["addr:city"] || "").trim();

  if (locality) {
    return `Bus stop near ${locality}`;
  }

  if (tags.highway === "bus_stop" || tags.public_transport === "platform") {
    return "Mapped bus stop";
  }

  return "";
};

const fetchOverpassElements = async (query, timeoutMs = 20000) => {
  let lastError = null;

  for (const baseUrl of OVERPASS_TRANSIT_API_URLS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const url = new URL(baseUrl);
        url.searchParams.set("data", query);

        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            "User-Agent": "plan-go-app/1.0 (transport lookup)",
            Accept: "application/json",
          },
        });

        if (!response.ok) {
          lastError = new Error(`Overpass ${response.status} from ${baseUrl}`);
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
          continue;
        }

        const payload = await response.json();
        return {
          elements: Array.isArray(payload?.elements) ? payload.elements : [],
          lookupFailed: false,
        };
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      } finally {
        clearTimeout(timer);
      }
    }
  }

  console.warn("[OSM Overpass] Transit stop lookup failed:", lastError?.message || "unknown error");

  return {
    elements: [],
    lookupFailed: true,
  };
};

const getOsmTransitStopMode = (tags = {}) => {
  if (tags.railway === "station" || tags.railway === "halt") {
    return "Rail Station";
  }

  if (tags.railway === "tram_stop") {
    return "Tram Stop";
  }

  if (tags.bus === "yes" && tags.train === "yes") {
    return "Bus / Rail Stop";
  }

  return "Bus Stop";
};

const fetchOsmTransitStops = async (referencePoint, { radiusMeters = 30000, limit = 12 } = {}) => {
  if (!referencePoint || !Number.isFinite(referencePoint.lat) || !Number.isFinite(referencePoint.lng)) {
    return { stops: [], lookupFailed: false };
  }

  const { lat, lng } = referencePoint;
  const query = `[out:json][timeout:25];(node["highway"="bus_stop"](around:${radiusMeters},${lat},${lng});node["public_transport"="platform"]["bus"="yes"](around:${radiusMeters},${lat},${lng});node["railway"="station"](around:${radiusMeters},${lat},${lng});node["railway"="halt"](around:${radiusMeters},${lat},${lng}););out body ${limit * 5};`;
  const { elements, lookupFailed } = await fetchOverpassElements(query);
  const stops = elements
    .map((element) => {
      const tags = element.tags || {};
      const name = getOsmTransitStopName(tags);

      if (!name || !Number.isFinite(element.lat) || !Number.isFinite(element.lon)) {
        return null;
      }

      const distanceKm = getRouteDistanceKm(referencePoint, { lat: element.lat, lng: element.lon }) / 1.28;

      return {
        id: `osm-${element.id}`,
        name,
        mode: getOsmTransitStopMode(tags),
        locality: tags["addr:city"] || tags["addr:suburb"] || "",
        operator: tags.operator || tags.network || "OpenStreetMap",
        distance: formatDistanceKm(distanceKm),
        distanceKm,
      };
    })
    .filter(Boolean)
    .sort((leftStop, rightStop) => leftStop.distanceKm - rightStop.distanceKm)
    .slice(0, limit)
    .map(({ distanceKm, ...stop }) => stop);

  return { stops, lookupFailed };
};

const fetchNearbyTransitStops = async (place, referencePoint = null) => {
  const config = getTransportPlaceConfig(place);
  const queryPoint = referencePoint || config.center;
  const transitlandStops = await fetchTransitlandStops(place, referencePoint);

  if (transitlandStops.length) {
    return {
      busStops: transitlandStops,
      transitStopSource: "Transitland",
      transitStopMessage: "",
    };
  }

  const { stops: osmStops, lookupFailed: osmLookupFailed } = await fetchOsmTransitStops(queryPoint);

  if (osmStops.length) {
    return {
      busStops: osmStops,
      transitStopSource: "OpenStreetMap",
      transitStopMessage:
        "Transitland has no GTFS feed for this area (Sabah / East Malaysia is not yet in Transitland). Stops below come from the OpenStreetMap API.",
    };
  }

  if (osmLookupFailed) {
    return {
      busStops: [],
      transitStopSource: "Unavailable",
      transitStopMessage:
        "Transitland has no GTFS data for Sabah / East Malaysia. OpenStreetMap lookup is temporarily unavailable — please refresh in a moment to retry.",
    };
  }

  return {
    busStops: [],
    transitStopSource: "Unavailable",
    transitStopMessage:
      "Transitland has no GTFS data for Sabah / East Malaysia, and no mapped bus stops were found near your selected destination in OpenStreetMap. Malaysia's official BAS.MY GTFS API also does not yet publish Kota Kinabalu feeds.",
  };
};

const normalizeHotelKey = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const getHotelSearchQuery = (place = "") =>
  HOTEL_SEARCH_QUERY_BY_PLACE[place] || `${TRANSPORT_PLACE_POINTS[place]?.landmark || place} hotels`;

const buildHotelDateRange = () => {
  const checkInDate = new Date();
  checkInDate.setDate(checkInDate.getDate() + 14);
  const checkOutDate = new Date(checkInDate);
  checkOutDate.setDate(checkOutDate.getDate() + 1);
  const formatDate = (value) => value.toISOString().slice(0, 10);

  return {
    checkin: formatDate(checkInDate),
    checkout: formatDate(checkOutDate),
  };
};

const fetchJsonWithTimeout = async (url, options = {}, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error((payload && (payload.message || payload.error)) || response.statusText || "Request failed");
    }

    if (payload && typeof payload === "object" && payload.success === false) {
      throw new Error(payload.message || payload.error || "Request failed");
    }

    return payload;
  } finally {
    clearTimeout(timer);
  }
};


const buildUrlWithParams = (baseUrl, params = {}) => {
  const requestUrl = new URL(baseUrl);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && `${value}`.trim() !== "") {
      requestUrl.searchParams.set(key, String(value));
    }
  });
  return requestUrl;
};

const normalizeSerpApiHotels = (payload = {}, place = "") => {
  const hotelEntries = Array.isArray(payload?.properties) ? payload.properties : [];

  return hotelEntries
    .filter((hotel) => String(hotel?.type || "hotel").toLowerCase() === "hotel")
    .map((hotel, index) => {
      const latitude = Number(hotel?.gps_coordinates?.latitude ?? hotel?.latitude ?? hotel?.lat);
      const longitude = Number(hotel?.gps_coordinates?.longitude ?? hotel?.longitude ?? hotel?.lng);
      const imageEntry = Array.isArray(hotel?.images) ? hotel.images[0] : null;
      const extractedPrice = hotel?.rate_per_night?.lowest || hotel?.total_rate?.lowest || hotel?.price || "";
      const priceSource =
        hotel?.prices?.[0]?.source ||
        hotel?.source ||
        "";
      const hotelClass = hotel?.hotel_class || (Number.isFinite(Number(hotel?.extracted_hotel_class)) ? `${hotel.extracted_hotel_class}-star hotel` : "");
      const address =
        hotel?.nearby_places?.[0]?.name ||
        TRANSPORT_PLACE_POINTS[place]?.landmark ||
        place;

      return {
        id: String(hotel?.property_token || hotel?.name || `${place}-hotel-${index}`),
        name: String(hotel?.name || "").trim(),
        rawRank: index + 1,
        rating: Number(hotel?.overall_rating),
        reviewCount: Number(hotel?.reviews),
        telephone: "",
        address: String(address).trim(),
        price: String(extractedPrice || "").trim(),
        vendor: String(priceSource || hotelClass || "Google Hotels").trim(),
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
        originalImageUrl: String(imageEntry?.original_image || imageEntry?.thumbnail || hotel?.thumbnail || "").trim(),
        imageUrl: "",
        thumbnailUrl: "",
        amenities: Array.isArray(hotel?.amenities) ? hotel.amenities.slice(0, 4) : [],
        source: "SerpApi Google Hotels",
      };
    })
    .filter((hotel) => hotel.name && hotel.originalImageUrl);
};

const fetchSerpApiHotelsByPlace = async (place = "") => {
  if (!SERPAPI_API_KEY) {
    return [];
  }

  const { checkin, checkout } = buildHotelDateRange();
  const currency = place.toLowerCase().includes("singapore") ? "SGD" : "MYR";
  const searchQuery = getHotelSearchQuery(place);
  const requestUrl = buildUrlWithParams(SERPAPI_SEARCH_API_URL, {
    engine: "google_hotels",
    q: searchQuery,
    check_in_date: checkin,
    check_out_date: checkout,
    adults: 2,
    children: 0,
    currency,
    gl: place.toLowerCase().includes("singapore") ? "sg" : "my",
    hl: "en",
    api_key: SERPAPI_API_KEY,
  });
  const payload = await fetchJsonWithTimeout(requestUrl);
  const rawAds = Array.isArray(payload?.ads) ? payload.ads : [];
  const rawProperties = Array.isArray(payload?.properties) ? payload.properties : [];

  console.log(`[SerpApi Hotels] Search query for "${place}": ${searchQuery}`);
  console.log(
    `[SerpApi Hotels] Raw response counts for "${place}": ads=${rawAds.length}, properties=${rawProperties.length}`
  );
  console.log(
    `[SerpApi Hotels] Raw property hotel names for "${place}" (properties only):`,
    rawProperties
      .filter((hotel) => String(hotel?.type || "hotel").toLowerCase() === "hotel")
      .slice(0, 12)
      .map((hotel, index) => ({
        rawRank: index + 1,
        name: hotel?.name || "",
        type: hotel?.type || "hotel",
        rating: hotel?.overall_rating ?? null,
        reviews: hotel?.reviews ?? null,
        price:
          hotel?.rate_per_night?.lowest ||
          hotel?.total_rate?.lowest ||
          hotel?.price ||
          "",
      }))
  );

  return normalizeSerpApiHotels(payload, place);
};

const selectTopSerpApiHotels = (liveHotels = [], limit = 5) => {
  const selectedHotels = [];
  const selectedKeys = new Set();

  for (const hotel of liveHotels) {
    const normalizedKey = normalizeHotelKey(hotel?.name);

    if (!normalizedKey || selectedKeys.has(normalizedKey)) {
      continue;
    }

    selectedKeys.add(normalizedKey);
    selectedHotels.push(hotel);

    if (selectedHotels.length >= limit) {
      break;
    }
  }

  return selectedHotels;
};

const fetchTransportRecommendedHotels = async (place) => {
  const debug = {
    enabled: Boolean(SERPAPI_API_KEY),
    liveHotelCount: 0,
    fallbackUsed: false,
    failureStage: "",
    failureMessage: "",
  };

  try {
    const liveHotels = SERPAPI_API_KEY ? await fetchSerpApiHotelsByPlace(place) : [];
    debug.liveHotelCount = liveHotels.length;

    console.log(
      `[SerpApi Hotels] Normalized hotels for "${place}":`,
      liveHotels.slice(0, 12).map((hotel) => ({
        name: hotel.name,
        rawRank: hotel.rawRank,
        rating: hotel.rating,
        reviews: hotel.reviewCount,
        price: hotel.price,
        source: hotel.source,
      }))
    );

    if (!liveHotels.length) {
      debug.fallbackUsed = true;
      debug.failureStage = "search";
      debug.failureMessage = `SerpApi Google Hotels returned zero hotels for ${place}.`;
      console.warn(`[SerpApi Hotels] ${debug.failureMessage}`);
      return {
        hotels: [],
        debug,
      };
    }

    const selectedHotels = selectTopSerpApiHotels(liveHotels, 5);
    console.log(
      `[SerpApi Hotels] Selected hotels for "${place}" (top 5 by raw SerpApi order):`,
      selectedHotels.map((hotel) => ({
        name: hotel.name,
        rawRank: hotel.rawRank,
        rating: hotel.rating,
        reviews: hotel.reviewCount,
        price: hotel.price,
        source: hotel.source,
      }))
    );
    return {
      hotels: selectedHotels,
      debug,
    };
  } catch (error) {
    debug.fallbackUsed = true;
    debug.failureStage = "request";
    debug.failureMessage = error.message || "Unknown SerpApi hotel request failure";
    console.warn(`[SerpApi Hotels] Hotel request failed for "${place}":`, debug.failureMessage);
    return {
      hotels: [],
      debug,
    };
  }
};

const fetchTransportEstimates = async (place, originLocationId = "", destinationLocationId = "") => {
  const config = getTransportPlaceConfig(place);
  const regionKey = getTransportRegionKey(place);
  const transportLocations = getTransportPlaceLocations(place, config);
  const defaultOriginLocation =
    transportLocations.find((location) => location.category === "Airport") ||
    transportLocations[0];
  const defaultDestinationLocation =
    transportLocations.find((location) => location.id !== defaultOriginLocation?.id) ||
    transportLocations[0];
  const selectedOriginLocation =
    transportLocations.find((location) => location.id === originLocationId) ||
    defaultOriginLocation;
  const selectedDestinationLocation =
    transportLocations.find((location) => location.id === destinationLocationId) ||
    defaultDestinationLocation;
  const [resolvedOriginPoint, resolvedDestinationPoint] = await Promise.all([
    resolveTransportLocationPoint({ place, regionKey, location: selectedOriginLocation }),
    resolveTransportLocationPoint({ place, regionKey, location: selectedDestinationLocation }),
  ]);
  const routes = buildTransportRoutes(place, selectedOriginLocation?.id, selectedDestinationLocation?.id, {
    origin: resolvedOriginPoint,
    destination: resolvedDestinationPoint,
  });
  const routeBasedEstimates = await Promise.all(routes.map((route) => buildRouteBasedTransportEstimate(route, config)));
  const estimates = await Promise.all(
    routeBasedEstimates.map((estimate) => fetchTaxiScrapeEstimate(estimate, estimate))
  );
  const taxiScrapeEstimates = estimates.filter((estimate) => estimate?.hasTaxiScrapeFare);
  const [transitStopResult, hotelResult] = await Promise.all([
    fetchNearbyTransitStops(place, resolvedDestinationPoint || config.center),
    fetchTransportRecommendedHotels(place),
  ]);
  const { busStops, transitStopSource, transitStopMessage } = transitStopResult;

  return {
    place,
    currency: config.currency,
    apiConfigured: Boolean(TAXISCRAPE_API_KEY && TAXISCRAPE_API_URL),
    taxiScrape: {
      apiKeyConfigured: Boolean(TAXISCRAPE_API_KEY),
      endpointConfigured: Boolean(TAXISCRAPE_API_URL),
      called: Boolean(TAXISCRAPE_API_KEY && TAXISCRAPE_API_URL),
      output: TAXISCRAPE_API_URL
        ? "TaxiScrape endpoint configured; route calls attempted."
        : "TaxiScrape was not called because TAXISCRAPE_API_URL is not configured.",
    },
    transitlandConfigured: Boolean(TRANSITLAND_API_KEY),
    transitStopSource,
    transitStopMessage,
    transportLocations,
    selectedTransportOriginId: selectedOriginLocation?.id || "",
    selectedTransportDestinationId: selectedDestinationLocation?.id || "",
    estimates: taxiScrapeEstimates,
    busStops,
    recommendedHotels: hotelResult.hotels,
    hotelDebug: hotelResult.debug,
  };
};

const FLIGHT_ORIGIN_AIRPORTS = {
  thailand: { country: "Thailand", airport: "Bangkok Suvarnabhumi Airport", iata: "BKK", icao: "VTBS", lat: 13.69, lng: 100.7501 },
  singapore: { country: "Singapore", airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
  indonesia: { country: "Indonesia", airport: "Soekarno-Hatta International Airport", iata: "CGK", icao: "WIII", lat: -6.1256, lng: 106.6559 },
  vietnam: { country: "Vietnam", airport: "Tan Son Nhat International Airport", iata: "SGN", icao: "VVTS", lat: 10.8188, lng: 106.6519 },
  philippines: { country: "Philippines", airport: "Ninoy Aquino International Airport", iata: "MNL", icao: "RPLL", lat: 14.5086, lng: 121.0198 },
  china: { country: "China", airport: "Shanghai Pudong International Airport", iata: "PVG", icao: "ZSPD", lat: 31.1443, lng: 121.8083 },
  japan: { country: "Japan", airport: "Narita International Airport", iata: "NRT", icao: "RJAA", lat: 35.7719, lng: 140.3929 },
  korea: { country: "South Korea", airport: "Incheon International Airport", iata: "ICN", icao: "RKSI", lat: 37.4602, lng: 126.4407 },
  india: { country: "India", airport: "Indira Gandhi International Airport", iata: "DEL", icao: "VIDP", lat: 28.5562, lng: 77.1 },
  australia: { country: "Australia", airport: "Sydney Airport", iata: "SYD", icao: "YSSY", lat: -33.9399, lng: 151.1753 },
};

const DESTINATION_AIRPORTS = {
  Penang: { airport: "Penang International Airport", iata: "PEN", icao: "WMKP", lat: 5.2971, lng: 100.2772 },
  Johor: { airport: "Senai International Airport", iata: "JHB", icao: "WMKJ", lat: 1.6413, lng: 103.6696 },
  Kedah: { airport: "Sultan Abdul Halim Airport", iata: "AOR", icao: "WMKA", lat: 6.1897, lng: 100.3982 },
  Kelantan: { airport: "Sultan Ismail Petra Airport", iata: "KBR", icao: "WMKC", lat: 6.1669, lng: 102.293 },
  Melaka: { airport: "Melaka International Airport", iata: "MKZ", icao: "WMKM", lat: 2.2634, lng: 102.251 },
  "Negeri Sembilan": { airport: "Kuala Lumpur International Airport", iata: "KUL", icao: "WMKK", lat: 2.7456, lng: 101.7106 },
  Pahang: { airport: "Sultan Ahmad Shah Airport", iata: "KUA", icao: "WMKD", lat: 3.7754, lng: 103.2091 },
  Perak: { airport: "Sultan Azlan Shah Airport", iata: "IPH", icao: "WMKI", lat: 4.5679, lng: 101.0922 },
  Perlis: { airport: "Sultan Abdul Halim Airport", iata: "AOR", icao: "WMKA", lat: 6.1897, lng: 100.3982 },
  Sabah: { airport: "Kota Kinabalu International Airport", iata: "BKI", icao: "WBKK", lat: 5.9372, lng: 116.0512 },
  Sarawak: { airport: "Kuching International Airport", iata: "KCH", icao: "WBGG", lat: 1.4847, lng: 110.3469 },
  Selangor: { airport: "Kuala Lumpur International Airport", iata: "KUL", icao: "WMKK", lat: 2.7456, lng: 101.7106 },
  "Kuala Lumpur": { airport: "Kuala Lumpur International Airport", iata: "KUL", icao: "WMKK", lat: 2.7456, lng: 101.7106 },
  Putrajaya: { airport: "Kuala Lumpur International Airport", iata: "KUL", icao: "WMKK", lat: 2.7456, lng: 101.7106 },
  Labuan: { airport: "Labuan Airport", iata: "LBU", icao: "WBKL", lat: 5.3007, lng: 115.2502 },
  Terengganu: { airport: "Sultan Mahmud Airport", iata: "TGG", icao: "WMKN", lat: 5.3826, lng: 103.1033 },
  "Central Singapore": { airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
  "East Singapore": { airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
  "North-East Singapore": { airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
  "North Singapore": { airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
  "West Singapore": { airport: "Changi Airport", iata: "SIN", icao: "WSSS", lat: 1.3644, lng: 103.9915 },
};

const formatFlightDateFromLocalDate = (date) => {
  const hourValue = date.getHours();
  const minuteValue = date.getMinutes();
  const hour12 = hourValue % 12 || 12;
  const suffix = hourValue >= 12 ? "PM" : "AM";

  return {
    date: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date),
    time: `${hour12}:${`${minuteValue}`.padStart(2, "0")} ${suffix}`,
  };
};

const formatFlightDateTimeDisplay = (dateTimeValue = "") => {
  const normalizedValue = String(dateTimeValue || "").trim();
  const datePart = normalizedValue.slice(0, 10);
  const timePart = normalizedValue.slice(11, 16);

  if (!isIsoDateValue(datePart) || !/^\d{2}:\d{2}$/.test(timePart)) {
    return {
      date: "Date unavailable",
      time: "Time unavailable",
      sortKey: normalizedValue,
    };
  }

  const [hourValue, minuteValue] = timePart.split(":").map(Number);
  const hour12 = hourValue % 12 || 12;
  const suffix = hourValue >= 12 ? "PM" : "AM";

  return {
    date: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(
      new Date(`${datePart}T00:00:00`)
    ),
    time: `${hour12}:${`${minuteValue}`.padStart(2, "0")} ${suffix}`,
    sortKey: normalizedValue,
  };
};

const formatFlightDurationMinutes = (minutes) => {
  const totalMinutes = Number(minutes);

  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    return "";
  }

  const hourValue = Math.floor(totalMinutes / 60);
  const minuteValue = totalMinutes % 60;

  if (!hourValue) {
    return `${minuteValue} min`;
  }

  if (!minuteValue) {
    return `${hourValue} hr`;
  }

  return `${hourValue} hr ${minuteValue} min`;
};

const formatFlightPrice = (price, currency) => {
  const numericPrice = Number(price);

  if (!Number.isFinite(numericPrice)) {
    return "Price unavailable";
  }

  return `${currency} ${numericPrice.toLocaleString("en-MY")}`;
};

const buildFlightStopsLabel = (segmentCount) => {
  const stopsCount = Math.max(Number(segmentCount) - 1, 0);

  if (!stopsCount) {
    return "nonstop";
  }

  return `${stopsCount} stop${stopsCount === 1 ? "" : "s"}`;
};

const buildSerpApiFlightStatus = (flightOption = {}, categoryLabel = "other flight") => {
  const stopsLabel = buildFlightStopsLabel(Array.isArray(flightOption?.flights) ? flightOption.flights.length : 0);
  const extensions = Array.isArray(flightOption?.extensions) ? flightOption.extensions.filter(Boolean) : [];
  return [categoryLabel, stopsLabel, extensions[0]].filter(Boolean).join(" · ");
};

const getFlightSearchCurrency = (destinationAirport = {}) => (destinationAirport.iata === "SIN" ? "SGD" : "MYR");
const getFlightSearchGl = (destinationAirport = {}) => (destinationAirport.iata === "SIN" ? "sg" : "my");

const fetchSerpApiFlightOptions = async ({
  originAirport,
  destinationAirport,
  outboundDate,
}) => {
  const requestUrl = buildUrlWithParams(SERPAPI_SEARCH_API_URL, {
    engine: "google_flights",
    departure_id: originAirport.iata,
    arrival_id: destinationAirport.iata,
    outbound_date: outboundDate,
    type: 2,
    travel_class: 1,
    adults: 1,
    hl: "en",
    gl: getFlightSearchGl(destinationAirport),
    currency: getFlightSearchCurrency(destinationAirport),
    deep_search: true,
    api_key: SERPAPI_API_KEY,
  });
  const payload = await fetchJsonWithTimeout(requestUrl);
  const bestFlights = Array.isArray(payload?.best_flights) ? payload.best_flights : [];
  const otherFlights = Array.isArray(payload?.other_flights) ? payload.other_flights : [];

  console.log(
    `[SerpApi Flights] Search ${originAirport.iata} -> ${destinationAirport.iata} on ${outboundDate}: best=${bestFlights.length}, other=${otherFlights.length}`
  );

  return payload;
};

const normalizeSerpApiFlightOptions = ({
  payload = {},
  originAirport,
  destinationAirport,
  direction,
}) => {
  const currency = getFlightSearchCurrency(destinationAirport);
  const normalizeCollection = (items = [], categoryLabel = "other flight") =>
    items
      .map((flightOption, index) => {
        const segments = Array.isArray(flightOption?.flights) ? flightOption.flights : [];
        const firstSegment = segments[0];
        const lastSegment = segments[segments.length - 1];

        if (!firstSegment?.departure_airport?.time || !lastSegment?.arrival_airport?.time) {
          return null;
        }

        const departureDisplay = formatFlightDateTimeDisplay(firstSegment.departure_airport.time);
        const arrivalDisplay = formatFlightDateTimeDisplay(lastSegment.arrival_airport.time);
        const airlineNames = [...new Set(segments.map((segment) => String(segment?.airline || "").trim()).filter(Boolean))];
        const flightNumbers = segments
          .map((segment) => String(segment?.flight_number || "").trim())
          .filter(Boolean);

        return {
          id:
            String(flightOption?.departure_token || flightOption?.booking_token || "")
              .trim() || `${direction}-${categoryLabel}-${index}-${departureDisplay.sortKey}`,
          airline: airlineNames.length ? airlineNames.join(" + ") : "Airline unavailable",
          flightNumber: flightNumbers.length ? flightNumbers.join(" / ") : "",
          direction,
          status: buildSerpApiFlightStatus(flightOption, categoryLabel),
          priceRange: formatFlightPrice(flightOption?.price, currency),
          departureAirport: firstSegment?.departure_airport?.name || originAirport.airport,
          arrivalAirport: lastSegment?.arrival_airport?.name || destinationAirport.airport,
          departureDate: departureDisplay.date,
          departureTime: departureDisplay.time,
          arrivalDate: arrivalDisplay.date,
          arrivalTime: arrivalDisplay.time,
          duration: formatFlightDurationMinutes(flightOption?.total_duration),
          stopCount: Math.max(segments.length - 1, 0),
          category: categoryLabel,
          sortKey: departureDisplay.sortKey,
        };
      })
      .filter(Boolean);

  const bestFlights = normalizeCollection(payload?.best_flights || [], "best flight");
  const otherFlights = normalizeCollection(payload?.other_flights || [], "other flight");
  const dedupedFlights = [];
  const seenFlights = new Set();

  for (const flight of [...bestFlights, ...otherFlights]) {
    const dedupeKey = `${flight.departureTime}|${flight.arrivalTime}|${flight.airline}|${flight.priceRange}`;

    if (seenFlights.has(dedupeKey)) {
      continue;
    }

    seenFlights.add(dedupeKey);
    dedupedFlights.push(flight);
  }

  return dedupedFlights
    .sort((leftFlight, rightFlight) => leftFlight.sortKey.localeCompare(rightFlight.sortKey))
    .slice(0, 12)
    .map(({ sortKey, ...flight }) => flight);
};

const buildSerpApiFlightPriceNote = (payload = {}, currency = "") => {
  const priceInsights = payload?.price_insights;

  if (!priceInsights || !Number.isFinite(Number(priceInsights?.lowest_price))) {
    return "";
  }

  const lowestPrice = formatFlightPrice(priceInsights.lowest_price, currency);
  const priceLevel = String(priceInsights?.price_level || "").trim();
  const typicalRange = Array.isArray(priceInsights?.typical_price_range)
    ? priceInsights.typical_price_range.filter((value) => Number.isFinite(Number(value))).map(Number)
    : [];

  if (typicalRange.length === 2) {
    return `Lowest recent fare: ${lowestPrice}. Typical range: ${formatFlightPrice(
      typicalRange[0],
      currency
    )} - ${formatFlightPrice(typicalRange[1], currency)}${priceLevel ? ` (${priceLevel})` : ""}.`;
  }

  return `Lowest recent fare: ${lowestPrice}${priceLevel ? ` (${priceLevel})` : ""}.`;
};




const buildOpenSkyFlightCard = ({ flight = {}, direction = "outbound" }) => {
  const departureDisplay = formatFlightDateFromUnixTimestamp(Number(flight.firstSeen));
  const arrivalDisplay = formatFlightDateFromUnixTimestamp(Number(flight.lastSeen));
  const durationSeconds = Number(flight.lastSeen) - Number(flight.firstSeen);
  const callsign = String(flight.callsign || "").trim();
  const departureAirportIcao = flight.estDepartureAirport || "Unknown";
  const arrivalAirportIcao = flight.estArrivalAirport || "Unknown";

  return {
    id: `${direction}-${flight.icao24 || "unknown"}-${flight.firstSeen || "0"}-${arrivalAirportIcao}`,
    callsign: callsign || "Callsign unavailable",
    icao24: String(flight.icao24 || "").toUpperCase() || "N/A",
    direction,
    status: arrivalAirportIcao === "Unknown" ? "arrival estimate unavailable" : "historical observation",
    departureAirportIcao,
    arrivalAirportIcao,
    departureDate: departureDisplay.date || "Date unavailable",
    departureTime: departureDisplay.time || "Time unavailable",
    arrivalDate: arrivalDisplay.date || "Date unavailable",
    arrivalTime: arrivalDisplay.time || "Time unavailable",
    duration: formatFlightDuration(durationSeconds),
    details: [
      { label: "Observed route", value: `${departureAirportIcao} -> ${arrivalAirportIcao}` },
      { label: "First seen", value: `${departureDisplay.date || "N/A"} ${departureDisplay.time || ""}`.trim() || "N/A" },
      { label: "Last seen", value: `${arrivalDisplay.date || "N/A"} ${arrivalDisplay.time || ""}`.trim() || "N/A" },
      {
        label: "Departure match",
        value: `${formatFlightDistanceMeters(Number(flight.estDepartureAirportHorizDistance))} · ${formatCandidateCount(
          Number(flight.departureAirportCandidatesCount)
        )}`,
      },
      {
        label: "Arrival match",
        value: `${formatFlightDistanceMeters(Number(flight.estArrivalAirportHorizDistance))} · ${formatCandidateCount(
          Number(flight.arrivalAirportCandidatesCount)
        )}`,
      },
      { label: "Duration", value: formatFlightDuration(durationSeconds) },
    ],
  };
};

const buildFlightLeg = ({
  rawFlights,
  displayDate,
  originAirport,
  destinationAirport,
  direction,
}) => {
  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);
  const targetInstant = new Date(`${displayDate}T00:00:00`);

  return dedupeRouteFlights(rawFlights)
    .map((flight) => {
      const scheduleWindow = getFlightScheduleWindow(flight);
      const operatingFlight = getOperatingFlightInfo(flight);
      const displayTimes = buildFlightDisplayTimes(displayDate, scheduleWindow);
      const departureHour = Number(scheduleWindow.departureTime.slice(0, 2));

      return {
        id: `${direction}-${operatingFlight.flightNumber || operatingFlight.airline}-${scheduleWindow.departureTime}`,
        airline: operatingFlight.airline,
        flightNumber: String(operatingFlight.flightNumber || "").toUpperCase(),
        direction,
        status: targetInstant >= todayDate ? "scheduled" : flight?.flight_status || "scheduled",
        priceRange: getFlightPriceRange(originAirport, destinationAirport, {
          airlineName: operatingFlight.airline,
          departureHour,
          direction,
        }),
        departureAirport: flight?.departure?.airport || originAirport.airport,
        arrivalAirport: flight?.arrival?.airport || destinationAirport.airport,
        departureDate: displayTimes.departure.date,
        departureTime: displayTimes.departure.time,
        arrivalDate: displayTimes.arrival.date,
        arrivalTime: displayTimes.arrival.time,
      };
    })
    .sort((leftFlight, rightFlight) => leftFlight.departureTime.localeCompare(rightFlight.departureTime))
    .slice(0, 12);
};

const fetchFlightSearchResults = async ({ fromCountry, destination, startDate, endDate }) => {
  if (!SERPAPI_API_KEY) {
    throw new Error("SERPAPI_API_KEY is missing in server/.env");
  }

  const originAirport = FLIGHT_ORIGIN_AIRPORTS[String(fromCountry || "").toLowerCase()];
  const destinationAirport = DESTINATION_AIRPORTS[destination];
  const outboundDate = startDate;
  const returnDate = isIsoDateValue(endDate) ? endDate : startDate;

  if (!originAirport) {
    throw new Error("Unsupported origin country");
  }

  if (!destinationAirport) {
    throw new Error("Unsupported destination airport");
  }

  if (!isIsoDateValue(outboundDate)) {
    throw new Error("startDate must be in YYYY-MM-DD format");
  }

  const [outboundPayload, returnPayload] = await Promise.all([
    fetchSerpApiFlightOptions({
      originAirport,
      destinationAirport,
      outboundDate,
    }),
    fetchSerpApiFlightOptions({
      originAirport: destinationAirport,
      destinationAirport: originAirport,
      outboundDate: returnDate,
    }),
  ]);

  const outboundFlights = normalizeSerpApiFlightOptions({
    payload: outboundPayload,
    originAirport,
    destinationAirport,
    direction: "outbound",
  });
  const returnFlights = normalizeSerpApiFlightOptions({
    payload: returnPayload,
    originAirport: destinationAirport,
    destinationAirport: originAirport,
    direction: "return",
  });
  const outboundCurrency = getFlightSearchCurrency(destinationAirport);
  const returnCurrency = getFlightSearchCurrency(originAirport);
  const outboundPriceNote = buildSerpApiFlightPriceNote(outboundPayload, outboundCurrency);
  const returnPriceNote = buildSerpApiFlightPriceNote(returnPayload, returnCurrency);

  return {
    fromCountry: originAirport.country,
    destination,
    originAirport,
    destinationAirport,
    outboundDate,
    returnDate,
    apiNote:
      "Live fare results are powered by SerpApi Google Flights using one-way searches for each leg. Identical queries may be served from SerpApi cache for up to 1 hour.",
    priceNote: [outboundPriceNote, returnPriceNote ? `Return leg: ${returnPriceNote}` : ""].filter(Boolean).join(" "),
    outbound: {
      label: "Outbound",
      route: `${originAirport.iata} → ${destinationAirport.iata}`,
      date: outboundDate,
      route: `${originAirport.iata} -> ${destinationAirport.iata}`,
      flights: outboundFlights,
    },
    return: {
      label: "Return",
      route: `${destinationAirport.iata} → ${originAirport.iata}`,
      date: returnDate,
      route: `${destinationAirport.iata} -> ${originAirport.iata}`,
      flights: returnFlights,
    },
    flights: [...outboundFlights, ...returnFlights],
  };
};

const tripSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    destination: {
      type: String,
      required: true,
    },
    notes: {
      type: String,
    },
    preferences: {
      type: String,
    },
    visitedDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

const Trip = mongoose.model("Trip", tripSchema);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    displayName: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
    },
    googleId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    passwordHash: {
      type: String,
    },
    passwordSalt: {
      type: String,
    },
    passwordHashType: {
      type: String,
      enum: ["bcrypt", "pbkdf2"],
      default: "pbkdf2",
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

const favoriteTravelPlanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    place: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: String,
      required: true,
      trim: true,
    },
    endDate: {
      type: String,
      required: true,
      trim: true,
    },
    durationLabel: {
      type: String,
      trim: true,
      default: "",
    },
    plan: {
      place: String,
      durationLabel: String,
      overview: String,
      hotelSuggestion: {
        name: String,
        area: String,
        nightlyBudget: String,
        reason: String,
      },
      days: {
        type: [mongoose.Schema.Types.Mixed],
        default: [],
      },
    },
  },
  {
    timestamps: true,
  }
);

favoriteTravelPlanSchema.index({ userId: 1, place: 1, startDate: 1, endDate: 1 }, { unique: true });

const FavoriteTravelPlan = mongoose.model("FavoriteTravelPlan", favoriteTravelPlanSchema);

const signupOtpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    passwordSalt: {
      type: String,
      required: true,
    },
    passwordHashType: {
      type: String,
      enum: ["bcrypt", "pbkdf2"],
      default: "pbkdf2",
    },
    otpHash: {
      type: String,
      required: true,
    },
    otpSalt: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  }
);

const SignupOtp = mongoose.model("SignupOtp", signupOtpSchema);

const accountChangeOtpSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    otpSalt: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  }
);

const AccountChangeOtp = mongoose.model("AccountChangeOtp", accountChangeOtpSchema);

const recommendationImageSchema = new mongoose.Schema(
  {
    place: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      enum: ["attraction", "food"],
      required: true,
      index: true,
    },
    pexelsPhotoId: {
      type: Number,
      required: true,
    },
    imageUrl: {
      type: String,
      required: true,
    },
    photographer: {
      type: String,
    },
    pexelsUrl: {
      type: String,
    },
    altText: {
      type: String,
    },
    subject: {
      type: String,
      trim: true,
    },
    searchQuery: {
      type: String,
      trim: true,
    },
    cacheVersion: {
      type: String,
      trim: true,
    },
    provider: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

recommendationImageSchema.index({ place: 1, category: 1, pexelsPhotoId: 1 }, { unique: true });

const RecommendationImage = mongoose.model("RecommendationImage", recommendationImageSchema);

const destinationMediaSchema = new mongoose.Schema(
  {
    place: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    section: {
      type: String,
      enum: ["hero", "attractions", "food", "culture", "transport", "travel"],
      required: true,
      index: true,
    },
    pexelsPhotoId: {
      type: Number,
      required: true,
    },
    imageUrl: {
      type: String,
      required: true,
    },
    photographer: {
      type: String,
    },
    pexelsUrl: {
      type: String,
    },
    altText: {
      type: String,
    },
    subject: {
      type: String,
      trim: true,
    },
    searchQuery: {
      type: String,
      trim: true,
    },
    cacheVersion: {
      type: String,
      trim: true,
    },
    provider: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

destinationMediaSchema.index({ place: 1, section: 1, pexelsPhotoId: 1 }, { unique: true });

const DestinationMedia = mongoose.model("DestinationMedia", destinationMediaSchema);

const foodGuideItemSchema = new mongoose.Schema(
  {
    place: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    priceRange: {
      type: String,
      required: true,
      trim: true,
    },
    recommendedStars: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    recommendedLabel: {
      type: String,
      required: true,
      trim: true,
    },
    metadataSource: {
      type: String,
      required: true,
      trim: true,
    },
    metadataVersion: {
      type: String,
      required: true,
      trim: true,
    },
    displayOrder: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

foodGuideItemSchema.index({ place: 1, subject: 1 }, { unique: true });

const FoodGuideItem = mongoose.model("FoodGuideItem", foodGuideItemSchema);

const foodStreetRecommendationSchema = new mongoose.Schema(
  {
    place: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    metadataSource: {
      type: String,
      required: true,
      trim: true,
    },
    metadataVersion: {
      type: String,
      required: true,
      trim: true,
    },
    displayOrder: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

foodStreetRecommendationSchema.index({ place: 1, subject: 1 }, { unique: true });

const FoodStreetRecommendation = mongoose.model("FoodStreetRecommendation", foodStreetRecommendationSchema);

const cultureActivityItemSchema = new mongoose.Schema(
  {
    place: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      enum: CULTURE_ACTIVITY_CATEGORIES.map((item) => item.key),
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    metadataSource: {
      type: String,
      required: true,
      trim: true,
    },
    metadataVersion: {
      type: String,
      required: true,
      trim: true,
    },
    displayOrder: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

cultureActivityItemSchema.index({ place: 1, category: 1 }, { unique: true });

const CultureActivityItem = mongoose.model("CultureActivityItem", cultureActivityItemSchema);

const purgeOldImageCache = async () => {
  const [recommendationResult, destinationResult] = await Promise.all([
    RecommendationImage.deleteMany({}),
    DestinationMedia.deleteMany({}),
  ]);

  if (recommendationResult.deletedCount || destinationResult.deletedCount) {
    console.log(
      `Removed MongoDB image cache: ${recommendationResult.deletedCount} recommendations, ${destinationResult.deletedCount} destination media`
    );
  }
};

const sanitizeUser = (user) => ({
  id: user._id,
  username: user.username,
  displayName: user.displayName || user.username,
  email: user.email,
  phoneNumber: user.phoneNumber,
  authProvider: user.authProvider,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt,
});

const sanitizeFavoriteTravelPlan = (favorite) => ({
  id: favorite._id,
  userId: favorite.userId,
  place: favorite.place,
  startDate: favorite.startDate,
  endDate: favorite.endDate,
  durationLabel: favorite.durationLabel || favorite.plan?.durationLabel || "",
  plan: favorite.plan,
  createdAt: favorite.createdAt,
  updatedAt: favorite.updatedAt,
});

const resolveFavoriteTravelPlanUser = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(String(userId || ""))) {
    return null;
  }

  return User.findById(userId).select("_id");
};

const normalizeFavoriteTravelPlanPayload = (payload = {}, fallbackPlace = "") => {
  const place = normalizePlace(payload.place || payload.plan?.place || fallbackPlace);
  const startDate = String(payload.startDate || "").trim();
  const endDate = String(payload.endDate || "").trim();
  const durationLabel = String(payload.durationLabel || payload.plan?.durationLabel || "").trim();
  const plan = payload.plan && typeof payload.plan === "object" ? payload.plan : null;
  const days = Array.isArray(plan?.days) ? plan.days : [];

  if (!place || !startDate || !endDate || !plan || !days.length) {
    return null;
  }

  if (!isIsoDateValue(startDate) || !isIsoDateValue(endDate)) {
    return null;
  }

  return {
    place,
    startDate,
    endDate,
    durationLabel,
    plan: {
      place,
      durationLabel,
      overview: String(plan.overview || "").trim(),
      hotelSuggestion: {
        name: String(plan.hotelSuggestion?.name || "").trim(),
        area: String(plan.hotelSuggestion?.area || "").trim(),
        nightlyBudget: String(plan.hotelSuggestion?.nightlyBudget || "").trim(),
        reason: String(plan.hotelSuggestion?.reason || "").trim(),
      },
      days: days.slice(0, 10).map((day, index) => ({
        dayNumber: Number(day?.dayNumber) || index + 1,
        label: String(day?.label || `Day ${index + 1}`).trim(),
        title: String(day?.title || "").trim(),
        area: String(day?.area || place).trim(),
        theme: String(day?.theme || "").trim(),
        items: (Array.isArray(day?.items) ? day.items : []).slice(0, 8).map((item) => ({
          time: String(item?.time || "Flexible").trim(),
          title: String(item?.title || "Explore").trim(),
          description: String(item?.description || item?.notes || "").trim(),
        })),
      })),
    },
  };
};

const hashPasswordLegacy = (password, salt = crypto.randomBytes(16).toString("hex")) => {
  const passwordHash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return { passwordHash, passwordSalt: salt, passwordHashType: "pbkdf2" };
};

const isPasswordMatch = async (password, user) => {
  if (!user?.passwordHash) {
    return false;
  }

  const bcryptResult = await comparePasswordSecure(password, user);

  if (bcryptResult !== null) {
    return bcryptResult;
  }

  if (!user.passwordSalt) {
    return false;
  }

  const { passwordHash } = hashPasswordLegacy(password, user.passwordSalt);
  return crypto.timingSafeEqual(Buffer.from(passwordHash, "hex"), Buffer.from(user.passwordHash, "hex"));
};

const issueAuthResponse = (user, message) => ({
  message,
  user: sanitizeUser(user),
  token: createAuthToken(user),
  tokenExpiresIn: JWT_EXPIRES_IN,
});

const requireAuth = async (req, res, next) => {
  try {
    const authHeader = String(req.headers.authorization || "");
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!bearerToken) {
      return next(new AppError("Authentication required. Please log in again.", 401));
    }

    const payload = verifyAuthToken(bearerToken);

    if (!payload?.userId) {
      return next(new AppError("Invalid or expired token. Please log in again.", 401));
    }

    const user = await User.findById(payload.userId);

    if (!user) {
      return next(new AppError("User not found.", 401));
    }

    req.authUser = user;
    req.authMethod = "jwt";
    return next();
  } catch (error) {
    return next(new AppError(error.message || "Authentication failed.", 401));
  }
};

const normalizeEmail = (value = "") => String(value).trim().toLowerCase();

const generateSignupOtpCode = () => String(crypto.randomInt(100000, 1000000));

const hashSignupOtp = (otp, salt = crypto.randomBytes(16).toString("hex")) => {
  const otpHash = crypto.createHmac("sha256", salt).update(String(otp)).digest("hex");
  return { otpHash, otpSalt: salt };
};

const verifySignupOtp = (otp, record) => {
  if (!record?.otpHash || !record?.otpSalt) {
    return false;
  }

  const { otpHash } = hashSignupOtp(otp, record.otpSalt);
  return crypto.timingSafeEqual(Buffer.from(otpHash, "hex"), Buffer.from(record.otpHash, "hex"));
};

const getMailTransport = () => {
  if (!SMTP_USER || !SMTP_APP_PASSWORD) {
    throw new Error("SMTP credentials are missing in server/.env");
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_APP_PASSWORD,
    },
  });
};

const sendSignupOtpEmail = async ({ email, username, otpCode }) => {
  const transport = getMailTransport();

  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: "PlanNGo Sign Up OTP Verification",
    text: `Hi ${username},\n\nYour PlanNGo sign up OTP is ${otpCode}.\n\nThis code expires in ${SIGNUP_OTP_EXPIRY_MINUTES} minutes.\n\nIf you did not request this, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17263f;">
        <h2 style="margin-bottom: 8px;">PlanNGo Sign Up Verification</h2>
        <p>Hi ${username},</p>
        <p>Your OTP code is:</p>
        <p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #1d4f86;">${otpCode}</p>
        <p>This code expires in ${SIGNUP_OTP_EXPIRY_MINUTES} minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
};

const sendPasswordChangeOtpEmail = async ({ email, username, otpCode }) => {
  const transport = getMailTransport();

  await transport.sendMail({
    from: SMTP_FROM,
    to: email,
    subject: "PlanNGo Password Change OTP",
    text: `Hi ${username},\n\nYour PlanNGo password change OTP is ${otpCode}.\n\nThis code expires in ${SIGNUP_OTP_EXPIRY_MINUTES} minutes.\n\nIf you did not request this, please contact support immediately.`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17263f;">
        <h2 style="margin-bottom: 8px;">PlanNGo Password Change</h2>
        <p>Hi ${username},</p>
        <p>Your OTP code is:</p>
        <p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #1d4f86;">${otpCode}</p>
        <p>This code expires in ${SIGNUP_OTP_EXPIRY_MINUTES} minutes.</p>
        <p>If you did not request this, please contact support immediately.</p>
      </div>
    `,
  });
};

const sendProblemReportEmail = async ({
  category,
  otherCategory,
  description,
  contactEmail,
  attachment,
}) => {
  const transport = getMailTransport();
  const resolvedCategory = category === "Other" && otherCategory ? `Other: ${otherCategory}` : category;
  const mailOptions = {
    from: SMTP_FROM,
    to: SUPPORT_EMAIL,
    replyTo: contactEmail,
    subject: `PlanNGo Problem Report - ${resolvedCategory}`,
    text: [
      "A new problem report was submitted on Plan N Go.",
      "",
      `Category: ${resolvedCategory}`,
      `Contact Email: ${contactEmail}`,
      "",
      "Description:",
      description,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17263f;">
        <h2>Plan N Go Problem Report</h2>
        <p><strong>Category:</strong> ${resolvedCategory}</p>
        <p><strong>Contact Email:</strong> ${contactEmail}</p>
        <p><strong>Description:</strong></p>
        <p style="white-space: pre-wrap;">${description}</p>
      </div>
    `,
  };

  if (attachment?.contentBase64 && attachment?.filename) {
    mailOptions.attachments = [
      {
        filename: attachment.filename,
        content: Buffer.from(attachment.contentBase64, "base64"),
        contentType: attachment.mimeType || "application/octet-stream",
      },
    ];
  }

  await transport.sendMail(mailOptions);
};

const resolveProfileUser = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(String(userId || ""))) {
    return null;
  }

  return User.findById(userId);
};

const validateSignupPayload = async ({ username, email, phoneNumber, password }) => {
  const normalizedUsername = String(username || "").trim();
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhoneNumber = String(phoneNumber || "").trim();

  if (!normalizedUsername || !normalizedEmail || !password) {
    throw new Error("Username, email, and password are required");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Please enter a valid email address");
  }

  if (String(password).length < 6) {
    throw new Error("Password must be at least 6 characters");
  }

  const existingUser = await User.findOne({
    $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
  });

  if (existingUser) {
    throw new Error("Username or email already exists");
  }

  return {
    username: normalizedUsername,
    email: normalizedEmail,
    phoneNumber: normalizedPhoneNumber,
    password: String(password),
  };
};

const createUniqueUsername = async (name, email) => {
  const fallback = email.split("@")[0];
  const baseUsername = (name || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 18) || "user";

  let username = baseUsername;
  let count = 1;

  while (await User.findOne({ username })) {
    username = `${baseUsername}${count}`;
    count += 1;
  }

  return username;
};

const normalizePlace = (place = "") => place.trim();

const DESTINATION_PROFILES = {
  Penang: {
    hero: "George Town Penang heritage city",
    attractions: [
      "Penang Hill",
      "Kek Lok Si Temple Penang",
      "George Town Penang street art",
      "Chew Jetty Penang",
      "Fort Cornwallis Penang",
      "Batu Ferringhi Beach Penang",
    ],
    food: [
      "Penang Char Koay Teow",
      "Penang Assam Laksa",
      "Penang Hokkien Mee",
      "Penang Tomyam",
      "Penang Pasembur",
      "Penang Curry Mee",
    ],
  },
  Johor: {
    hero: "Johor Bahru city Malaysia",
    attractions: [
      "Legoland Malaysia Johor",
      "Sultan Abu Bakar State Mosque Johor",
      "Desaru Coast Johor",
      "Johor Bahru Old Chinese Temple",
      "Endau Rompin National Park Johor",
      "Puteri Harbour Johor",
    ],
    food: ["Johor Laksa", "Mee Rebus Johor", "Kacang Pool Johor", "Nasi Briyani Gam Johor", "Otak Otak Muar", "Mee Bandung Muar"],
  },
  Kedah: {
    hero: "Kedah paddy fields Malaysia",
    attractions: ["Langkawi Sky Bridge Kedah", "Dataran Lang Langkawi", "Gunung Jerai Kedah", "Zahir Mosque Kedah", "Kilim Geoforest Park Langkawi", "Paddy Museum Kedah"],
    food: ["Laksa Kedah", "Nasi Ulam Kedah", "Gulai Nangka Kedah", "Pek Nga Kedah", "Kuih Karas Kedah", "Pulut Sambal Kedah"],
  },
  Kelantan: {
    hero: "Kelantan Kota Bharu Malaysia",
    attractions: ["Siti Khadijah Market Kelantan", "Kampung Laut Mosque Kelantan", "Wat Phothivihan Kelantan", "Pantai Cahaya Bulan Kelantan", "Istana Jahar Kelantan", "Handicraft Village Kelantan"],
    food: ["Nasi Kerabu Kelantan", "Nasi Dagang Kelantan", "Ayam Percik Kelantan", "Laksam Kelantan", "Akok Kelantan", "Solok Lada Kelantan"],
  },
  Melaka: {
    hero: "Melaka heritage city Malaysia",
    attractions: ["A Famosa Melaka", "Jonker Street Melaka", "Stadthuys Melaka", "Melaka River", "Christ Church Melaka", "Baba Nyonya Heritage Museum Melaka"],
    food: ["Chicken Rice Ball Melaka", "Nyonya Laksa Melaka", "Satay Celup Melaka", "Cendol Melaka", "Nyonya Kuih Melaka", "Asam Pedas Melaka"],
  },
  "Negeri Sembilan": {
    hero: "Negeri Sembilan Minangkabau architecture",
    attractions: ["Seri Menanti Palace Negeri Sembilan", "Port Dickson Beach Negeri Sembilan", "Gunung Angsi Negeri Sembilan", "Centipede Temple Seremban", "Ulu Bendul Negeri Sembilan", "Army Museum Port Dickson"],
    food: ["Masak Lemak Cili Api Negeri Sembilan", "Rendang Minang Negeri Sembilan", "Sambal Tempoyak Negeri Sembilan", "Apam Johol Negeri Sembilan", "Kuih Sopang Negeri Sembilan", "Lemang Negeri Sembilan"],
  },
  Pahang: {
    hero: "Pahang rainforest Malaysia",
    attractions: ["Cameron Highlands Pahang", "Genting Highlands Pahang", "Taman Negara Pahang", "Fraser's Hill Pahang", "Cherating Beach Pahang", "Mossy Forest Cameron Highlands"],
    food: ["Ikan Patin Tempoyak Pahang", "Gulai Tempoyak Pahang", "Puding Diraja Pahang", "Nasi Kebuli Pahang", "Opor Daging Pahang", "Sambal Hitam Pahang"],
  },
  Perak: {
    hero: "Ipoh Perak limestone hills",
    attractions: [
      "Kellie's Castle Perak",
      "Concubine Lane Ipoh",
      "Sam Poh Tong Temple Ipoh",
      "Taiping Lake Gardens Perak",
      "Pangkor Island Perak",
      "Lost World of Tambun Ipoh",
      "Qing Xin Ling Leisure and Cultural Village",
      "Perak Cave Temple",
    ],
    food: ["Ipoh Hor Fun", "Nga Choy Kai Ipoh", "Ipoh Dim Sum", "Chee Cheong Fun Teluk Intan", "Tau Foo Fah", "Yong Tau Foo Ipoh"],
  },
  Perlis: {
    hero: "Perlis limestone hills Malaysia",
    attractions: ["Wang Kelian Viewpoint Perlis", "Gua Kelam Perlis", "Kota Kayang Museum Perlis", "Al Hussain Mosque Kuala Perlis", "Padang Besar Perlis", "Perlis State Park"],
    food: ["Laksa Perlis", "Pulut Ikan Kering Perlis", "Nasi Ulam Perlis", "Pek Nga Perlis", "Ikan Bakar Kuala Perlis", "Kuih Dangai Perlis"],
  },
  Sabah: {
    hero: "Sabah Mount Kinabalu Malaysia",
    attractions: ["Mount Kinabalu Sabah", "Tunku Abdul Rahman Marine Park Sabah", "Sepilok Orangutan Rehabilitation Centre Sabah", "Kundasang Sabah", "Sipadan Island Sabah", "Poring Hot Spring Sabah"],
    food: ["Hinava Sabah", "Tuaran Mee Sabah", "Ngiu Chap Sabah", "Ambuyat Sabah", "Sinalau Bakas Sabah", "UFO Tart Sabah"],
  },
  Sarawak: {
    hero: "Sarawak Kuching waterfront",
    attractions: ["Kuching Waterfront Sarawak", "Bako National Park Sarawak", "Mulu Caves Sarawak", "Sarawak Cultural Village", "Semenggoh Wildlife Centre Sarawak", "Cat Museum Kuching"],
    food: ["Sarawak Laksa", "Kolo Mee Sarawak", "Manok Pansoh Sarawak", "Midin Sarawak", "Umai Sarawak", "Kek Lapis Sarawak"],
  },
  Selangor: {
    hero: "Selangor Malaysia skyline",
    attractions: ["Batu Caves Selangor", "Sultan Salahuddin Abdul Aziz Mosque Shah Alam", "Kuala Selangor Fireflies", "Sunway Lagoon Selangor", "Sekinchan Paddy Fields Selangor", "Sky Mirror Kuala Selangor"],
    food: ["Satay Kajang Selangor", "Lontong Klang Selangor", "Bak Kut Teh Klang", "Nasi Ambeng Selangor", "Cendol Klang", "Mee Jawa Selangor"],
  },
  "Kuala Lumpur": {
    hero: "Kuala Lumpur skyline Malaysia",
    attractions: ["Petronas Twin Towers Kuala Lumpur", "KL Tower Kuala Lumpur", "Merdeka Square Kuala Lumpur", "Central Market Kuala Lumpur", "Thean Hou Temple Kuala Lumpur", "Perdana Botanical Gardens Kuala Lumpur"],
    food: ["Nasi Lemak Kuala Lumpur", "Hokkien Mee Kuala Lumpur", "Char Kuey Teow Kuala Lumpur", "Roti Canai Kuala Lumpur", "Banana Leaf Rice Kuala Lumpur", "Cendol Kuala Lumpur"],
  },
  Putrajaya: {
    hero: "Putrajaya mosque lake Malaysia",
    attractions: ["Putra Mosque Putrajaya", "Putrajaya Botanical Garden", "Seri Wawasan Bridge Putrajaya", "Putrajaya Lake", "Perdana Putra Putrajaya", "Moroccan Pavilion Putrajaya"],
    food: ["Nasi Lemak Putrajaya", "Satay Putrajaya", "Ayam Penyet Putrajaya", "Roti Canai Putrajaya", "Laksa Putrajaya", "Cendol Putrajaya"],
  },
  Labuan: {
    hero: "Labuan island Malaysia",
    attractions: ["Labuan War Cemetery", "Labuan Chimney Museum", "Papan Island Labuan", "Labuan Marine Museum", "Surrender Point Labuan", "Labuan Bird Park"],
    food: ["Ambuyat Labuan", "Ikan Bakar Labuan", "Soto Labuan", "Kelupis Labuan", "Kuih Cincin Labuan", "Lamban Labuan"],
  },
  Terengganu: {
    hero: "Terengganu beach Malaysia",
    attractions: ["Crystal Mosque Terengganu", "Redang Island Terengganu", "Perhentian Islands Terengganu", "Kapas Island Terengganu", "Terengganu State Museum", "Pasar Payang Terengganu"],
    food: ["Nasi Dagang Terengganu", "Keropok Lekor Terengganu", "Satar Terengganu", "Laksam Terengganu", "Otak Otak Terengganu", "Pulut Lepa Terengganu"],
  },
  "Central Singapore": {
    hero: "Marina Bay Singapore skyline",
    attractions: ["Marina Bay Sands Singapore", "Gardens by the Bay Singapore", "Merlion Park Singapore", "Singapore Flyer", "National Gallery Singapore", "Clarke Quay Singapore"],
    food: ["Hainanese Chicken Rice Singapore", "Chilli Crab Singapore", "Laksa Singapore", "Char Kway Teow Singapore", "Kaya Toast Singapore", "Hokkien Mee Singapore"],
  },
  "East Singapore": {
    hero: "East Coast Singapore",
    attractions: ["Jewel Changi Airport Singapore", "East Coast Park Singapore", "Changi Village Singapore", "Pulau Ubin Singapore", "Katong Joo Chiat Singapore", "Changi Beach Park Singapore"],
    food: ["Katong Laksa Singapore", "Nasi Lemak Changi Village", "Roti Prata Singapore", "Satay Singapore", "Bak Chor Mee Singapore", "Peranakan Kueh Singapore"],
  },
  "North-East Singapore": {
    hero: "Punggol Waterway Singapore",
    attractions: ["Punggol Waterway Park Singapore", "Coney Island Singapore", "Sengkang Riverside Park Singapore", "Hougang Heritage Singapore", "Serangoon Gardens Singapore", "The Oval Seletar Singapore"],
    food: ["Teochew Porridge Singapore", "Bak Kut Teh Singapore", "Carrot Cake Singapore", "Fishball Noodles Singapore", "Nasi Padang Singapore", "Ice Kachang Singapore"],
  },
  "North Singapore": {
    hero: "Woodlands waterfront Singapore",
    attractions: ["Singapore Zoo", "River Wonders Singapore", "Night Safari Singapore", "Woodlands Waterfront Park Singapore", "Sembawang Hot Spring Park Singapore", "Admiralty Park Singapore"],
    food: ["Singapore Zi Char", "Hokkien Mee Singapore", "Mee Rebus Singapore", "Nasi Briyani Singapore", "Popiah Singapore", "Rojak Singapore"],
  },
  "West Singapore": {
    hero: "Jurong Lake Gardens Singapore",
    attractions: ["Jurong Lake Gardens Singapore", "Chinese Garden Singapore", "Science Centre Singapore", "Haw Par Villa Singapore", "West Coast Park Singapore", "Raffles Marina Lighthouse Singapore"],
    food: ["Chilli Crab Singapore", "BBQ Stingray Singapore", "Fried Oyster Omelette Singapore", "Satay Bee Hoon Singapore", "Claypot Rice Singapore", "Tutu Kueh Singapore"],
  },
};

const FOOD_STREET_PROFILES = {
  Penang: ["Gurney Drive", "Macallum Street Night Market (Seven Streets)"],
  Johor: ["Jalan Dhoby Food Strip", "Meldrum Walk"],
  Kedah: ["Pekan Rabu Food Arcade", "Medan Selera Taman Jubli Emas"],
  Kelantan: ["Medan Selera Stadium Kota Bharu", "Wakaf Che Yeh Night Market"],
  Melaka: ["Jonker Street Night Market", "Portuguese Square Food Stalls"],
  "Negeri Sembilan": ["Seremban Kong Sai Food Court", "Port Dickson Waterfront Food Stalls"],
  Pahang: ["Tanjung Lumpur Seafood Street", "Medan Selera Taman Gelora"],
  Perak: ["Tong Sui Kai", "Concubine Lane Food Stretch"],
  Perlis: ["Kuala Perlis Seafood Stalls", "Medan Selera Kangar"],
  Sabah: ["Sinsuran Night Market", "Gaya Street Food Stretch"],
  Sarawak: ["Top Spot Food Court", "Carpenter Street Food Area"],
  Selangor: ["Kajang Satay Street", "Klang Pandamaran Food Court"],
  "Kuala Lumpur": ["Jalan Alor", "Petaling Street"],
  Putrajaya: ["Medan Selera Presint 9", "Putrajaya Food Truck Hotspot"],
  Labuan: ["Labuan Food Court", "Ujana Kewangan Night Market"],
  Terengganu: ["Pasar Payang Food Court", "Batu Buruk Food Stalls"],
  "Central Singapore": ["Lau Pa Sat", "Maxwell Food Centre"],
  "East Singapore": ["Changi Village Hawker Centre", "East Coast Lagoon Food Village"],
  "North-East Singapore": ["Chomp Chomp Food Centre", "Hougang Hainanese Village Centre"],
  "North Singapore": ["Marsiling Mall Hawker Centre", "Yishun Park Hawker Centre"],
  "West Singapore": ["Ayer Rajah Food Centre", "Taman Jurong Food Centre"],
};

const FOOD_GUIDE_EXTRA_SUBJECTS = {
  Penang: ["Penang Lor Bak", "Penang Oyster Omelette", "Penang Cendol", "Penang Rojak"],
  Johor: ["Asam Pedas Johor", "Lontong Johor", "Soto Johor", "Nasi Ambeng Johor"],
  Kedah: ["Mee Abu Kedah", "Nasi Kandar Kedah", "Ikan Pekasam Kedah", "Kuih Dangai Kedah"],
  Kelantan: ["Kuih Tahi Itik Kelantan", "Sambal Daging Kelantan", "Budu Kelantan", "Etok Kelantan"],
  Melaka: ["Kuih Keria Melaka", "Putu Piring Melaka", "Nasi Lemak Melaka", "Portuguese Grilled Fish Melaka"],
  "Negeri Sembilan": ["Sate Tulang Negeri Sembilan", "Rendang Cili Api Negeri Sembilan", "Air Jando Pulang Negeri Sembilan", "Kuih Kundas Negeri Sembilan"],
  Pahang: ["Mee Calong Pahang", "Gulai Asam Rong Pahang", "Pais Ikan Pahang", "Laksa Pahang"],
  Perak: ["White Coffee Ipoh", "Salted Chicken Ipoh", "Popiah Taiping", "Ipoh Prawn Mee"],
  Perlis: ["Laksa Kuala Perlis", "Nasi Kandar Perlis", "Emping Perlis", "Pulut Mempelam Perlis"],
  Sabah: ["Latok Sabah", "Beaufort Mee Sabah", "Kelupis Sabah", "Sang Nyuk Mee Sabah"],
  Sarawak: ["Sarawak Tomato Kueh Teow", "Terung Dayak Sarawak", "Dabai Sarawak", "Belacan Bee Hoon Sarawak"],
  Selangor: ["Nasi Lemak Selangor", "Ikan Bakar Selangor", "Rojak Klang", "Yong Tau Foo Ampang"],
  "Kuala Lumpur": ["Satay Kuala Lumpur", "Bak Kut Teh Kuala Lumpur", "Mee Rebus Kuala Lumpur", "Rojak Kuala Lumpur"],
  Putrajaya: ["Nasi Kerabu Putrajaya", "Mee Goreng Putrajaya", "Ikan Bakar Putrajaya", "Kuih Muih Putrajaya"],
  Labuan: ["Coconut Pudding Labuan", "Grilled Seafood Labuan", "Nasi Katok Labuan", "Kuih Penyaram Labuan"],
  Terengganu: ["Nasi Minyak Terengganu", "Ketupat Sotong Terengganu", "Kuih Akok Terengganu", "Budu Terengganu"],
  "Central Singapore": ["Bak Kut Teh Singapore", "Roti Prata Singapore", "Carrot Cake Singapore", "Satay Singapore"],
  "East Singapore": ["Hokkien Mee Singapore", "Chilli Crab Singapore", "Kaya Toast Singapore", "Fishball Noodles Singapore"],
  "North-East Singapore": ["Hokkien Mee Singapore", "Kaya Toast Singapore", "BBQ Stingray Singapore", "Popiah Singapore"],
  "North Singapore": ["Chicken Rice Singapore", "Laksa Singapore", "Carrot Cake Singapore", "Ice Kachang Singapore"],
  "West Singapore": ["Hainanese Chicken Rice Singapore", "Laksa Singapore", "Bak Kut Teh Singapore", "Rojak Singapore"],
};

const FOOD_GUIDE_MANUAL_DETAILS = {
  Penang: {
    "Penang Char Koay Teow": { priceRange: "RM 7 - RM 15", recommendedStars: 5 },
    "Penang Assam Laksa": { priceRange: "RM 6 - RM 12", recommendedStars: 5 },
    "Penang Hokkien Mee": { priceRange: "RM 6 - RM 12", recommendedStars: 4 },
    "Penang Tomyam": { priceRange: "RM 10 - RM 20", recommendedStars: 4 },
    "Penang Pasembur": { priceRange: "RM 6 - RM 12", recommendedStars: 4 },
    "Penang Curry Mee": { priceRange: "RM 8 - RM 15", recommendedStars: 4 },
    "Penang Cendol": { priceRange: "RM 4 - RM 8", recommendedStars: 5 },
    "Penang Rojak": { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
  },
  Johor: {
    "Johor Laksa": { priceRange: "RM 8 - RM 16", recommendedStars: 5 },
    "Mee Rebus Johor": { priceRange: "RM 7 - RM 13", recommendedStars: 4 },
    "Kacang Pool Johor": { priceRange: "RM 8 - RM 15", recommendedStars: 4 },
    "Nasi Briyani Gam Johor": { priceRange: "RM 10 - RM 18", recommendedStars: 5 },
    "Otak Otak Muar": { priceRange: "RM 6 - RM 12", recommendedStars: 5 },
    "Mee Bandung Muar": { priceRange: "RM 8 - RM 15", recommendedStars: 5 },
  },
  Kedah: {
    "Laksa Kedah": { priceRange: "RM 7 - RM 13", recommendedStars: 5 },
    "Nasi Ulam Kedah": { priceRange: "RM 8 - RM 14", recommendedStars: 4 },
    "Gulai Nangka Kedah": { priceRange: "RM 8 - RM 16", recommendedStars: 4 },
    "Pek Nga Kedah": { priceRange: "RM 4 - RM 8", recommendedStars: 5 },
    "Kuih Karas Kedah": { priceRange: "RM 4 - RM 7", recommendedStars: 4 },
    "Pulut Sambal Kedah": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
  },
  Kelantan: {
    "Nasi Kerabu Kelantan": { priceRange: "RM 8 - RM 15", recommendedStars: 5 },
    "Nasi Dagang Kelantan": { priceRange: "RM 7 - RM 14", recommendedStars: 5 },
    "Ayam Percik Kelantan": { priceRange: "RM 8 - RM 16", recommendedStars: 5 },
    Laksam: { priceRange: "RM 6 - RM 12", recommendedStars: 5 },
    Akok: { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
    "Solok Lada Kelantan": { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
  },
  Melaka: {
    "Chicken Rice Ball Melaka": { priceRange: "RM 8 - RM 15", recommendedStars: 5 },
    "Nyonya Laksa Melaka": { priceRange: "RM 8 - RM 14", recommendedStars: 4 },
    "Satay Celup Melaka": { priceRange: "RM 15 - RM 30", recommendedStars: 5 },
    "Cendol Melaka": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
    "Nyonya Kuih Melaka": { priceRange: "RM 4 - RM 9", recommendedStars: 4 },
    "Asam Pedas Melaka": { priceRange: "RM 12 - RM 22", recommendedStars: 5 },
  },
  "Negeri Sembilan": {
    "Masak Lemak Cili Api Negeri Sembilan": { priceRange: "RM 10 - RM 20", recommendedStars: 5 },
    "Rendang Minang Negeri Sembilan": { priceRange: "RM 10 - RM 20", recommendedStars: 4 },
    "Sambal Tempoyak Negeri Sembilan": { priceRange: "RM 8 - RM 18", recommendedStars: 4 },
    "Apam Johol Negeri Sembilan": { priceRange: "RM 4 - RM 8", recommendedStars: 5 },
    "Kuih Sopang Negeri Sembilan": { priceRange: "RM 4 - RM 7", recommendedStars: 4 },
    "Lemang Negeri Sembilan": { priceRange: "RM 10 - RM 20", recommendedStars: 4 },
  },
  Pahang: {
    "Ikan Patin Tempoyak Pahang": { priceRange: "RM 15 - RM 30", recommendedStars: 5 },
    "Gulai Tempoyak Pahang": { priceRange: "RM 10 - RM 22", recommendedStars: 4 },
    "Puding Diraja Pahang": { priceRange: "RM 6 - RM 12", recommendedStars: 4 },
    "Nasi Kebuli Pahang": { priceRange: "RM 9 - RM 16", recommendedStars: 4 },
    "Opor Daging Pahang": { priceRange: "RM 12 - RM 22", recommendedStars: 4 },
    "Sambal Hitam Pahang": { priceRange: "RM 8 - RM 15", recommendedStars: 4 },
  },
  Perak: {
    "Ipoh Hor Fun": { priceRange: "RM 7 - RM 13", recommendedStars: 5 },
    "Nga Choy Kai Ipoh": { priceRange: "RM 10 - RM 20", recommendedStars: 5 },
    "Ipoh Dim Sum": { priceRange: "RM 8 - RM 18", recommendedStars: 5 },
    "Chee Cheong Fun Teluk Intan": { priceRange: "RM 5 - RM 9", recommendedStars: 4 },
    "Tau Foo Fah": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
    "Yong Tau Foo Ipoh": { priceRange: "RM 8 - RM 16", recommendedStars: 4 },
    "Ipoh Prawn Mee": { priceRange: "RM 8 - RM 16", recommendedStars: 4 },
  },
  Perlis: {
    "Laksa Perlis": { priceRange: "RM 6 - RM 12", recommendedStars: 4 },
    "Pulut Ikan Kering Perlis": { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
    "Nasi Ulam Perlis": { priceRange: "RM 7 - RM 14", recommendedStars: 4 },
    "Pek Nga Perlis": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
    "Ikan Bakar Kuala Perlis": { priceRange: "RM 12 - RM 25", recommendedStars: 5 },
    "Kuih Dangai Perlis": { priceRange: "RM 4 - RM 7", recommendedStars: 3 },
  },
  Sabah: {
    "Hinava Sabah": { priceRange: "RM 12 - RM 22", recommendedStars: 5 },
    "Tuaran Mee Sabah": { priceRange: "RM 8 - RM 14", recommendedStars: 5 },
    "Ngiu Chap Sabah": { priceRange: "RM 10 - RM 18", recommendedStars: 4 },
    "Ambuyat Sabah": { priceRange: "RM 10 - RM 20", recommendedStars: 4 },
    "Sinalau Bakas Sabah": { priceRange: "RM 12 - RM 22", recommendedStars: 5 },
    "UFO Tart Sabah": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
  },
  Sarawak: {
    "Sarawak Laksa": { priceRange: "RM 8 - RM 15", recommendedStars: 5 },
    "Kolo Mee Sarawak": { priceRange: "RM 7 - RM 12", recommendedStars: 5 },
    "Manok Pansoh Sarawak": { priceRange: "RM 12 - RM 24", recommendedStars: 5 },
    "Midin Sarawak": { priceRange: "RM 8 - RM 16", recommendedStars: 4 },
    Umai: { priceRange: "RM 12 - RM 22", recommendedStars: 5 },
    "Kek Lapis Sarawak": { priceRange: "RM 10 - RM 25", recommendedStars: 4 },
  },
  Selangor: {
    "Satay Kajang Selangor": { priceRange: "RM 12 - RM 22", recommendedStars: 5 },
    "Lontong Klang Selangor": { priceRange: "RM 8 - RM 14", recommendedStars: 4 },
    "Bak Kut Teh Klang": { priceRange: "RM 12 - RM 25", recommendedStars: 5 },
    "Nasi Ambeng Selangor": { priceRange: "RM 10 - RM 18", recommendedStars: 4 },
    "Cendol Klang": { priceRange: "RM 4 - RM 8", recommendedStars: 4 },
    "Mee Jawa Selangor": { priceRange: "RM 7 - RM 13", recommendedStars: 4 },
  },
  "Kuala Lumpur": {
    "Nasi Lemak Kuala Lumpur": { priceRange: "RM 8 - RM 15", recommendedStars: 5 },
    "Hokkien Mee Kuala Lumpur": { priceRange: "RM 8 - RM 16", recommendedStars: 5 },
    "Char Kuey Teow Kuala Lumpur": { priceRange: "RM 8 - RM 15", recommendedStars: 4 },
    "Roti Canai Kuala Lumpur": { priceRange: "RM 3 - RM 8", recommendedStars: 5 },
    "Banana Leaf Rice Kuala Lumpur": { priceRange: "RM 10 - RM 20", recommendedStars: 5 },
    "Cendol Kuala Lumpur": { priceRange: "RM 4 - RM 9", recommendedStars: 4 },
  },
  Putrajaya: {
    "Nasi Lemak Putrajaya": { priceRange: "RM 8 - RM 14", recommendedStars: 4 },
    "Satay Putrajaya": { priceRange: "RM 12 - RM 20", recommendedStars: 4 },
    "Ayam Penyet Putrajaya": { priceRange: "RM 10 - RM 18", recommendedStars: 4 },
    "Roti Canai Putrajaya": { priceRange: "RM 3 - RM 8", recommendedStars: 4 },
    "Laksa Putrajaya": { priceRange: "RM 7 - RM 13", recommendedStars: 3 },
    "Cendol Putrajaya": { priceRange: "RM 4 - RM 8", recommendedStars: 3 },
  },
  Labuan: {
    "Ambuyat Labuan": { priceRange: "RM 10 - RM 20", recommendedStars: 4 },
    "Ikan Bakar Labuan": { priceRange: "RM 12 - RM 24", recommendedStars: 5 },
    "Soto Labuan": { priceRange: "RM 7 - RM 13", recommendedStars: 4 },
    Kelupis: { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
    "Kuih Cincin Labuan": { priceRange: "RM 4 - RM 7", recommendedStars: 3 },
    Lamban: { priceRange: "RM 8 - RM 15", recommendedStars: 3 },
  },
  Terengganu: {
    "Nasi Dagang Terengganu": { priceRange: "RM 7 - RM 14", recommendedStars: 5 },
    "Keropok Lekor Terengganu": { priceRange: "RM 5 - RM 10", recommendedStars: 5 },
    "Satar Terengganu": { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
    "Laksam Terengganu": { priceRange: "RM 6 - RM 12", recommendedStars: 5 },
    "Otak Otak Terengganu": { priceRange: "RM 5 - RM 10", recommendedStars: 4 },
    "Pulut Lepa Terengganu": { priceRange: "RM 5 - RM 9", recommendedStars: 4 },
  },
  "Central Singapore": {
    "Hainanese Chicken Rice Singapore": { priceRange: "SGD 4 - SGD 8", recommendedStars: 5 },
    "Chilli Crab Singapore": { priceRange: "SGD 35 - SGD 90", recommendedStars: 5 },
    "Laksa Singapore": { priceRange: "SGD 5 - SGD 9", recommendedStars: 4 },
    "Char Kway Teow Singapore": { priceRange: "SGD 4 - SGD 8", recommendedStars: 4 },
    "Kaya Toast Singapore": { priceRange: "SGD 3 - SGD 6", recommendedStars: 4 },
    "Hokkien Mee Singapore": { priceRange: "SGD 5 - SGD 8", recommendedStars: 4 },
  },
  "East Singapore": {
    "Katong Laksa Singapore": { priceRange: "SGD 5 - SGD 9", recommendedStars: 5 },
    "Nasi Lemak Changi Village": { priceRange: "SGD 4 - SGD 7", recommendedStars: 5 },
    "Roti Prata Singapore": { priceRange: "SGD 2 - SGD 6", recommendedStars: 4 },
    "Satay Singapore": { priceRange: "SGD 8 - SGD 18", recommendedStars: 5 },
    "Bak Chor Mee Singapore": { priceRange: "SGD 5 - SGD 8", recommendedStars: 4 },
    "Peranakan Kueh Singapore": { priceRange: "SGD 4 - SGD 8", recommendedStars: 4 },
  },
  "North-East Singapore": {
    "Teochew Porridge Singapore": { priceRange: "SGD 6 - SGD 12", recommendedStars: 4 },
    "Bak Kut Teh Singapore": { priceRange: "SGD 8 - SGD 15", recommendedStars: 5 },
    "Carrot Cake Singapore": { priceRange: "SGD 4 - SGD 7", recommendedStars: 4 },
    "Fishball Noodles Singapore": { priceRange: "SGD 4 - SGD 7", recommendedStars: 4 },
    "Nasi Padang Singapore": { priceRange: "SGD 7 - SGD 15", recommendedStars: 4 },
    "Ice Kachang Singapore": { priceRange: "SGD 3 - SGD 6", recommendedStars: 4 },
  },
  "North Singapore": {
    "Singapore Zi Char": { priceRange: "SGD 15 - SGD 35", recommendedStars: 4 },
    "Hokkien Mee Singapore": { priceRange: "SGD 5 - SGD 8", recommendedStars: 4 },
    "Mee Rebus Singapore": { priceRange: "SGD 4 - SGD 7", recommendedStars: 4 },
    "Nasi Briyani Singapore": { priceRange: "SGD 6 - SGD 12", recommendedStars: 4 },
    "Popiah Singapore": { priceRange: "SGD 3 - SGD 6", recommendedStars: 3 },
    "Rojak Singapore": { priceRange: "SGD 4 - SGD 8", recommendedStars: 3 },
  },
  "West Singapore": {
    "Chilli Crab Singapore": { priceRange: "SGD 35 - SGD 90", recommendedStars: 5 },
    "BBQ Stingray Singapore": { priceRange: "SGD 12 - SGD 25", recommendedStars: 5 },
    "Fried Oyster Omelette Singapore": { priceRange: "SGD 6 - SGD 12", recommendedStars: 4 },
    "Satay Bee Hoon Singapore": { priceRange: "SGD 6 - SGD 10", recommendedStars: 4 },
    "Claypot Rice Singapore": { priceRange: "SGD 8 - SGD 15", recommendedStars: 4 },
    "Tutu Kueh Singapore": { priceRange: "SGD 3 - SGD 6", recommendedStars: 4 },
  },
};

const FALLBACK_DESTINATION_PROFILE = (place) => ({
  hero: `${place} landmark`,
  attractions: [
    `${place} famous landmark`,
    `${place} heritage site`,
    `${place} museum`,
    `${place} temple`,
    `${place} beach`,
    `${place} park`,
  ],
  food: [
    `${place} local food`,
    `${place} street food`,
    `${place} traditional dish`,
    `${place} noodles`,
    `${place} dessert`,
    `${place} hawker food`,
  ],
});

const SHARED_SINGAPORE_HERITAGE_SITES = [
  {
    name: "National Museum of Singapore",
    categoryLabel: "博物馆",
    description: "Singapore’s oldest museum, presenting the island’s history through major national collections and restored colonial architecture.",
  },
  {
    name: "Sultan Mosque Singapore",
    categoryLabel: "宗教建筑",
    description: "A landmark mosque in Kampong Glam known for its golden dome and deep connection to Singapore’s Muslim heritage.",
  },
  {
    name: "Chinatown Singapore shophouses",
    categoryLabel: "老街区",
    description: "A preserved historic district of shophouses, temples and streets that reflects Singapore’s trading-port heritage.",
  },
];

const buildFallbackCultureHeritageSites = (place) => [
  {
    name: `${place} heritage museum`,
    categoryLabel: "Museum",
    description: `A museum-linked heritage stop in ${place} that helps visitors understand local history and cultural development.`,
  },
  {
    name: `${place} historic religious site`,
    categoryLabel: "Religious Site",
    description: `A religious landmark in ${place} connected to the area’s ceremonial life, architecture and community heritage.`,
  },
  {
    name: `${place} old quarter`,
    categoryLabel: "Old Quarter",
    description: `An older heritage district in ${place} where streets, buildings and local character reflect the place’s historical identity.`,
  },
  {
    name: `${place} heritage monument`,
    categoryLabel: "Monument",
    description: `A notable monument in ${place} that marks an important chapter in the area’s historical memory.`,
  },
];

const HERITAGE_SITE_PROFILES = {
  Penang: [
    {
      name: "George Town Penang heritage streets",
      categoryLabel: "老街区",
      description: "A UNESCO-listed urban quarter known for colonial-era shophouses, clan buildings, temples and layered multicultural heritage.",
    },
    {
      name: "Kek Lok Si Temple Penang",
      categoryLabel: "宗教建筑",
      description: "One of Southeast Asia’s best-known Buddhist temple complexes, combining ritual spaces, hill views and ornate architecture.",
    },
    {
      name: "Clan Jetties Penang",
      categoryLabel: "传统村落 / 长屋",
      description: "Historic waterfront wooden settlements built by Chinese clan communities along the George Town shoreline.",
    },
  ],
  Johor: [
    {
      name: "Istana Besar Johor",
      categoryLabel: "历史建筑物",
      description: "A grand 19th-century palace associated with Johor’s royal heritage and the legacy of Sultan Abu Bakar.",
    },
    {
      name: "Johor Bahru Old Chinese Temple",
      categoryLabel: "宗教建筑",
      description: "One of Johor Bahru’s oldest temples, closely tied to the Chinese community history of the city.",
    },
    {
      name: "Kota Tinggi Museum Johor",
      categoryLabel: "博物馆",
      description: "A local museum showcasing Johor’s royal, administrative and settlement history in the Kota Tinggi area.",
    },
  ],
  Kedah: [
    {
      name: "Bujang Valley Archaeological Museum Kedah",
      categoryLabel: "博物馆",
      description: "A major archaeological museum connected to one of Southeast Asia’s oldest early trading and temple-site regions.",
    },
    {
      name: "Bujang Valley archaeological sites Kedah",
      categoryLabel: "遗址",
      description: "Ancient remains that reflect Kedah’s long-standing role as an early trading centre in the Malay world.",
    },
    {
      name: "Zahir Mosque Kedah",
      categoryLabel: "宗教建筑",
      description: "An iconic state mosque admired for its domes and for its importance in Kedah’s religious and civic history.",
    },
  ],
  Kelantan: [
    {
      name: "Istana Jahar Kelantan",
      categoryLabel: "历史建筑物",
      description: "A former royal residence in Kota Bharu that reflects Kelantan’s palace architecture and court traditions.",
    },
    {
      name: "Bank Kerapu Royal Museum Kelantan",
      categoryLabel: "博物馆",
      description: "A museum dedicated to royal history, located in one of the oldest surviving colonial-era buildings in Kota Bharu.",
    },
    {
      name: "Kampung Laut Mosque Kelantan",
      categoryLabel: "宗教建筑",
      description: "A classic timber mosque often cited as one of the oldest traditional mosques in Malaysia.",
    },
  ],
  Melaka: [
    {
      name: "Dutch Square Melaka",
      categoryLabel: "老街区",
      description: "A historic city quarter of Dutch-era civic buildings that remains one of Melaka’s most recognizable heritage landscapes.",
    },
    {
      name: "A Famosa Melaka",
      categoryLabel: "遗址",
      description: "The surviving gate of a Portuguese fortress and one of the most famous colonial ruins in Malaysia.",
    },
    {
      name: "Baba Nyonya Heritage Museum Melaka",
      categoryLabel: "博物馆",
      description: "A museum housed in a Peranakan residence that preserves the material culture of the Baba-Nyonya community.",
    },
  ],
  "Negeri Sembilan": [
    {
      name: "Seri Menanti Palace Negeri Sembilan",
      categoryLabel: "历史建筑物",
      description: "A timber royal palace associated with the state’s Minangkabau-linked architectural identity and royal traditions.",
    },
    {
      name: "Negeri Sembilan State Museum",
      categoryLabel: "博物馆",
      description: "A museum preserving regional history, court culture and aspects of Negeri Sembilan’s distinctive adat heritage.",
    },
    {
      name: "Pengkalan Kempas historical complex Negeri Sembilan",
      categoryLabel: "遗址",
      description: "A historical site known for old tombstones and early inscriptions linked to the region’s premodern past.",
    },
  ],
  Pahang: [
    {
      name: "Abu Bakar Palace Pekan Pahang",
      categoryLabel: "历史建筑物",
      description: "A royal palace complex in Pekan that reflects Pahang’s court heritage and ceremonial history.",
    },
    {
      name: "Sultan Abu Bakar Museum Pekan",
      categoryLabel: "博物馆",
      description: "A museum in the royal town of Pekan that documents dynastic and state history.",
    },
    {
      name: "Sultan Ahmad Shah State Mosque Pahang",
      categoryLabel: "宗教建筑",
      description: "A major mosque in Kuantan that serves as an important religious landmark for the state.",
    },
  ],
  Perak: [
    {
      name: "Kellie's Castle Perak",
      categoryLabel: "历史建筑物",
      description: "An unfinished mansion from the colonial period that has become one of Perak’s most recognizable heritage landmarks.",
    },
    {
      name: "Perak Museum Taiping",
      categoryLabel: "博物馆",
      description: "Malaysia’s oldest museum, presenting natural history, ethnography and local historical collections.",
    },
    {
      name: "Ubudiah Mosque Perak",
      categoryLabel: "宗教建筑",
      description: "A celebrated royal mosque in Kuala Kangsar known for its domes and ceremonial significance.",
    },
  ],
  Perlis: [
    {
      name: "Kota Kayang Museum Perlis",
      categoryLabel: "博物馆",
      description: "A museum presenting the history of Perlis and the old Kota Kayang area.",
    },
    {
      name: "Kota Kayang heritage site Perlis",
      categoryLabel: "遗址",
      description: "A historical zone associated with older state administration and regional heritage remains.",
    },
    {
      name: "Al Hussain Mosque Kuala Perlis",
      categoryLabel: "宗教建筑",
      description: "A striking waterfront mosque and one of the state’s best-known religious landmarks.",
    },
  ],
  Sabah: [
    {
      name: "Atkinson Clock Tower Sabah",
      categoryLabel: "历史建筑物",
      description: "One of Kota Kinabalu’s oldest surviving colonial-era structures and a reminder of early urban history.",
    },
    {
      name: "Sabah State Museum",
      categoryLabel: "博物馆",
      description: "A leading state museum with collections on Sabah’s communities, natural heritage and local history.",
    },
    {
      name: "Mari Mari Cultural Village Sabah",
      categoryLabel: "传统村落 / 长屋",
      description: "A cultural site that interprets the traditional living heritage of several indigenous Sabah communities.",
    },
  ],
  Sarawak: [
    {
      name: "Fort Margherita Sarawak",
      categoryLabel: "历史建筑物",
      description: "A Brooke-era fort overlooking the Sarawak River and closely tied to Kuching’s colonial history.",
    },
    {
      name: "Sarawak Museum Kuching",
      categoryLabel: "博物馆",
      description: "A major museum long associated with the documentation of Sarawak’s indigenous cultures and history.",
    },
    {
      name: "Annah Rais Longhouse Sarawak",
      categoryLabel: "传统村落 / 长屋",
      description: "A well-known Bidayuh longhouse settlement that offers a living connection to longhouse traditions.",
    },
  ],
  Selangor: [
    {
      name: "Sultan Abdul Aziz Royal Gallery Selangor",
      categoryLabel: "博物馆",
      description: "A royal gallery in Klang that preserves the history of Selangor’s rulers and court institutions.",
    },
    {
      name: "Sultan Salahuddin Abdul Aziz Mosque Selangor",
      categoryLabel: "宗教建筑",
      description: "A major mosque and visual landmark in Shah Alam, widely associated with Selangor’s civic identity.",
    },
    {
      name: "Klang Old Town Selangor",
      categoryLabel: "老街区",
      description: "An older urban core where commercial streets and historic civic buildings reflect Klang’s river-port past.",
    },
  ],
  "Kuala Lumpur": [
    {
      name: "Sultan Abdul Samad Building Kuala Lumpur",
      categoryLabel: "历史建筑物",
      description: "An iconic late-19th-century civic building facing Merdeka Square and closely associated with the capital’s colonial-era skyline.",
    },
    {
      name: "National Museum Kuala Lumpur",
      categoryLabel: "博物馆",
      description: "The national museum presenting Malaysia’s history, material culture and major historical narratives.",
    },
    {
      name: "National Monument Kuala Lumpur",
      categoryLabel: "纪念碑",
      description: "A national memorial dedicated to those who died in Malaysia’s struggles, set in a prominent civic park.",
    },
  ],
  Putrajaya: [
    {
      name: "Perdana Putra Putrajaya",
      categoryLabel: "历史建筑物",
      description: "A landmark government complex representing Malaysia’s planned administrative capital and modern civic symbolism.",
    },
    {
      name: "Putra Mosque Putrajaya",
      categoryLabel: "宗教建筑",
      description: "A defining mosque of Putrajaya, notable for its pink dome and lakeside ceremonial presence.",
    },
    {
      name: "Millennium Monument Putrajaya",
      categoryLabel: "纪念碑",
      description: "A monument that marks milestones in Malaysia’s modern national development within the federal administrative centre.",
    },
  ],
  Labuan: [
    {
      name: "Labuan War Cemetery",
      categoryLabel: "纪念碑",
      description: "An important memorial landscape connected to the Second World War and Allied military history in Borneo.",
    },
    {
      name: "Labuan Chimney Museum",
      categoryLabel: "博物馆",
      description: "A museum focused on one of Labuan’s best-known industrial-era landmarks and the island’s earlier economic history.",
    },
    {
      name: "Surrender Point Labuan",
      categoryLabel: "纪念碑",
      description: "A historic memorial site marking the surrender of Japanese forces in northwestern Borneo in 1945.",
    },
  ],
  Terengganu: [
    {
      name: "Istana Maziah Terengganu",
      categoryLabel: "历史建筑物",
      description: "A royal palace in Kuala Terengganu associated with state ceremony and court heritage.",
    },
    {
      name: "Terengganu State Museum",
      categoryLabel: "博物馆",
      description: "A major museum complex presenting the state’s maritime, court and Islamic heritage.",
    },
    {
      name: "Tengku Tengah Zaharah Mosque Terengganu",
      categoryLabel: "宗教建筑",
      description: "A landmark mosque often called the Floating Mosque, known for its setting and architectural profile.",
    },
  ],
  "Central Singapore": SHARED_SINGAPORE_HERITAGE_SITES,
  "East Singapore": SHARED_SINGAPORE_HERITAGE_SITES,
  "North-East Singapore": SHARED_SINGAPORE_HERITAGE_SITES,
  "North Singapore": SHARED_SINGAPORE_HERITAGE_SITES,
  "West Singapore": SHARED_SINGAPORE_HERITAGE_SITES,
};

const escapeRegExp = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getFoodDisplayName = (subject = "", place = "") => {
  let displayName = subject.trim();

  if (place) {
    displayName = displayName.replace(new RegExp(`\\b${escapeRegExp(place)}\\b`, "ig"), " ");
  }

  displayName = displayName
    .replace(/\bmalaysia\b/gi, " ")
    .replace(/\bsingapore\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return displayName || subject.trim() || "Local Food";
};

const FOOD_PRICE_RULES = [
  { keywords: ["cendol", "ice kacang", "ice kachang", "kuih", "kueh", "akok", "dessert", "ufo tart", "kek lapis"], priceRange: "RM 5 - RM 10" },
  { keywords: ["satay", "otak", "otak otak", "rojak", "pulut", "snack", "satar", "keropok"], priceRange: "RM 5 - RM 12" },
  { keywords: ["laksa", "mee", "mee rebus", "mee bandung", "hor fun", "hokkien mee", "kolo mee", "laksam", "noodle"], priceRange: "RM 7 - RM 15" },
  { keywords: ["nasi", "rice", "nasi kandar", "nasi dagang", "nasi kerabu", "briyani", "biryani", "ambeng"], priceRange: "RM 8 - RM 18" },
  { keywords: ["ikan", "patin", "seafood", "bakar", "sambal tempoyak", "masak lemak", "manok pansoh", "rendang", "ambuyat", "hinava"], priceRange: "RM 12 - RM 25" },
];

const getFoodPriceRange = (subject = "") => {
  const lowered = subject.toLowerCase();
  const matchedRule = FOOD_PRICE_RULES.find((rule) => rule.keywords.some((keyword) => lowered.includes(keyword)));
  return matchedRule?.priceRange || "RM 8 - RM 18";
};

const getFoodGuideManualDetails = (place, subject) => FOOD_GUIDE_MANUAL_DETAILS[place]?.[subject] || null;

const getFoodDescription = (displayName, place) => {
  const lowered = displayName.toLowerCase();

  if (lowered.includes("laksa")) {
    return `A signature ${place} laksa that is rich, tangy, and one of the most talked-about bowls for visitors.`;
  }

  if (lowered.includes("mee") || lowered.includes("teow") || lowered.includes("hor fun") || lowered.includes("noodle")) {
    return `A well-known ${place} noodle favorite with bold local flavor that is easy for travelers to try.`;
  }

  if (lowered.includes("nasi") || lowered.includes("rice") || lowered.includes("briyani") || lowered.includes("biryani")) {
    return `A hearty ${place} rice dish known for its satisfying portions and strong local identity.`;
  }

  if (lowered.includes("cendol") || lowered.includes("kuih") || lowered.includes("kueh") || lowered.includes("akok") || lowered.includes("tart")) {
    return `A classic ${place} sweet treat that is popular for a quick stop between sightseeing spots.`;
  }

  if (lowered.includes("satay") || lowered.includes("rojak") || lowered.includes("otak") || lowered.includes("keropok")) {
    return `A famous ${place} street-food pick that is easy to share and commonly recommended to first-time visitors.`;
  }

  return `One of the better-known local specialties in ${place}, often recommended for travelers who want an authentic taste.`;
};

const getRecommendedLabel = (stars) => {
  if (stars >= 5) {
    return "Must try / Very popular";
  }

  if (stars >= 4) {
    return "Recommended / Popular";
  }

  if (stars >= 3) {
    return "Worth trying";
  }

  if (stars >= 2) {
    return "Average";
  }

  return "Not highly recommended";
};

const parseGeminiTextResponse = (result = {}) =>
  (result.candidates || [])
    .flatMap((candidate) => candidate.content?.parts || [])
    .map((part) => part.text || "")
    .join("")
    .trim();

const parseJsonObjectFromGeminiText = (responseText = "") => {
  if (!responseText) {
    return null;
  }

  try {
    const parsed = JSON.parse(responseText);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    const trimmed = responseText.trim();
    const startIndex = trimmed.indexOf("{");
    const endIndex = trimmed.lastIndexOf("}");

    if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
      return null;
    }

    try {
      const parsed = JSON.parse(trimmed.slice(startIndex, endIndex + 1));
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
};

const parseIsoDateOnly = (value = "") => {
  const trimmed = String(value || "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const date = new Date(`${trimmed}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getTripLengthFromDateRange = (startDate, endDate) => {
  const start = parseIsoDateOnly(startDate);
  const end = parseIsoDateOnly(endDate);

  if (!start || !end || end < start) {
    return null;
  }

  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  return {
    days: diffDays + 1,
    nights: diffDays,
    label: `${diffDays + 1}D${diffDays}N`,
  };
};

const buildFallbackTravelPlan = (place, tripLength) => {
  const totalDays = Math.max(1, Math.min(Number(tripLength?.days) || 3, 10));

  return {
    place,
    durationLabel: tripLength?.label || `${totalDays}D${Math.max(totalDays - 1, 0)}N`,
    overview: `A balanced ${totalDays}-day trip through ${place} with food stops, core sights and relaxed evenings.`,
    hotelSuggestion: {
      name: `${place} Central Stay`,
      area: `${place} city area`,
      nightlyBudget: place.toLowerCase().includes("singapore") ? "SGD 180 - SGD 320 per night" : "RM 220 - RM 420 per night",
      reason: `Good base for getting around ${place} efficiently while staying near food spots and evening activities.`,
    },
    days: Array.from({ length: totalDays }, (_, index) => ({
      dayNumber: index + 1,
      label: `Day ${index + 1}`,
      title: index === 0 ? `${place} Arrival & Easy Start` : `${place} Highlights`,
      area: index === 0 ? `${place} arrival zone` : `${place} city highlights`,
      theme: index === 0 ? "Settle in, eat well and ease into the trip." : "A mix of signature sights, food and local atmosphere.",
      items: [
        {
          time: index === 0 ? "8:00 AM" : "9:00 AM",
          title: "Breakfast nearby",
          description: `Start the day with a casual local breakfast before heading out to explore ${place}.`,
        },
        {
          time: index === 0 ? "10:00 AM" : "11:00 AM",
          title: "Signature attraction visit",
          description: `Spend the morning at one of ${place}'s best-known attractions and take time for photos and a short walk.`,
        },
        {
          time: "1:00 PM",
          title: "Lunch stop",
          description: `Try a popular local lunch spot with dishes that are easy for first-time visitors to enjoy.`,
        },
        {
          time: "3:30 PM",
          title: "Neighborhood wandering",
          description: `Explore a nearby cultural area, market street or scenic public space at a relaxed pace.`,
        },
        {
          time: "7:00 PM",
          title: "Dinner and evening vibes",
          description: `Wrap up with dinner, dessert and a light evening activity such as a riverside walk, cafe stop or skyline view.`,
        },
      ],
    })),
  };
};

const sanitizeTravelPlanPayload = (payload, place, tripLength) => {
  const fallback = buildFallbackTravelPlan(place, tripLength);
  const days = Array.isArray(payload?.days) ? payload.days : [];

  if (!days.length) {
    return fallback;
  }

  return {
    place,
    durationLabel: String(payload.durationLabel || tripLength?.label || fallback.durationLabel).trim(),
    overview: String(payload.overview || fallback.overview).trim(),
    hotelSuggestion: {
      name: String(payload.hotelSuggestion?.name || fallback.hotelSuggestion.name).trim(),
      area: String(payload.hotelSuggestion?.area || fallback.hotelSuggestion.area).trim(),
      nightlyBudget: String(payload.hotelSuggestion?.nightlyBudget || fallback.hotelSuggestion.nightlyBudget).trim(),
      reason: String(payload.hotelSuggestion?.reason || fallback.hotelSuggestion.reason).trim(),
    },
    days: days.slice(0, Math.max(1, Math.min(tripLength?.days || days.length, 10))).map((day, index) => ({
      dayNumber: index + 1,
      label: String(day?.label || `Day ${index + 1}`).trim(),
      title: String(day?.title || fallback.days[index]?.title || `${place} Highlights`).trim(),
      area: String(day?.area || fallback.days[index]?.area || place).trim(),
      theme: String(day?.theme || fallback.days[index]?.theme || "").trim(),
      items: (Array.isArray(day?.items) ? day.items : fallback.days[index]?.items || fallback.days[0].items)
        .slice(0, 8)
        .map((item, itemIndex) => ({
          time: String(item?.time || fallback.days[index]?.items?.[itemIndex]?.time || "Flexible").trim(),
          title: String(item?.title || fallback.days[index]?.items?.[itemIndex]?.title || "Explore").trim(),
          description: String(item?.description || item?.notes || fallback.days[index]?.items?.[itemIndex]?.description || "Enjoy the day.").trim(),
        })),
    })),
  };
};

const setGeminiStatus = ({ working, error = null }) => {
  geminiStatus.configured = Boolean(GEMINI_API_KEY);
  geminiStatus.model = GEMINI_MODEL;
  geminiStatus.working = working;
  geminiStatus.lastCheckedAt = new Date().toISOString();
  geminiStatus.lastError = working ? null : error || "unknown_error";
};

const buildDefaultFoodGuideItem = ({ place, subject, displayOrder }) => {
  const displayName = getFoodDisplayName(subject, place);
  const manualDetails = getFoodGuideManualDetails(place, subject);
  const recommendedStars = manualDetails?.recommendedStars || (displayOrder < 3 ? 5 : 4);

  return {
    place,
    subject,
    displayName,
    description: getFoodDescription(displayName, place),
    priceRange: manualDetails?.priceRange || getFoodPriceRange(displayName),
    recommendedStars,
    recommendedLabel: getRecommendedLabel(recommendedStars),
    metadataSource: manualDetails ? "manual_table" : "rule_fallback",
    metadataVersion: FOOD_GUIDE_METADATA_VERSION,
    displayOrder,
  };
};

const normalizeFoodGuideKey = (value = "", place = "") =>
  getFoodDisplayName(value, place)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const getFoodGuideCurrency = (place = "") => (place.toLowerCase().includes("singapore") ? "SGD" : "RM");

const fetchGeminiFoodGuideItems = async (place, subjects) => {
  if (!GEMINI_API_KEY) {
    setGeminiStatus({ working: false, error: "missing_api_key" });
    return null;
  }

  const currency = getFoodGuideCurrency(place);
  const prompt = [
    `You are writing food guide metadata for travelers visiting ${place}.`,
    `Return JSON only as an array with one object per food in the exact same order as the provided subjects.`,
    `Each object must include: subject, displayName, description, priceRange, recommendedStars, recommendedLabel.`,
    `description must be one sentence, natural for a travel guide, 14 to 24 words, and specific to the dish.`,
    `priceRange must be a realistic tourist-facing range using ${currency}, for example "${currency} 7 - ${currency} 15".`,
    `recommendedStars must be an integer from 3 to 5.`,
    `recommendedLabel must be one of: "Must try / Very popular", "Recommended / Popular", "Worth trying".`,
    `Do not mention uncertainty, do not use markdown, and do not include any text outside the JSON array.`,
    `Subjects: ${JSON.stringify(subjects)}`,
  ].join("\n");

  const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      generationConfig: {
        responseMimeType: "application/json",
      },
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = result?.error?.message || response.statusText;
    setGeminiStatus({ working: false, error: errorMessage });
    console.warn(`Gemini food guide generation failed for "${place}":`, errorMessage);
    return null;
  }

  const responseText = parseGeminiTextResponse(result);

  if (!responseText) {
    setGeminiStatus({ working: false, error: "empty_response" });
    return null;
  }

  try {
    const parsed = JSON.parse(responseText);

    if (!Array.isArray(parsed)) {
      setGeminiStatus({ working: false, error: "invalid_json_shape" });
      return null;
    }

    setGeminiStatus({ working: true });
    return parsed;
  } catch (error) {
    setGeminiStatus({ working: false, error: `json_parse_failed: ${error.message}` });
    console.warn(`Gemini food guide JSON parse failed for "${place}":`, error.message);
    return null;
  }
};

const buildGeminiFoodGuideItem = ({ place, subject, displayOrder, generated }) => {
  const fallback = buildDefaultFoodGuideItem({ place, subject, displayOrder });
  const recommendedStars = Math.min(5, Math.max(3, Number(generated?.recommendedStars) || fallback.recommendedStars));
  const recommendedLabel = getRecommendedLabel(recommendedStars);

  return {
    place,
    subject,
    displayName: String(generated?.displayName || fallback.displayName).trim(),
    description: String(generated?.description || fallback.description).trim(),
    priceRange: String(generated?.priceRange || fallback.priceRange).trim(),
    recommendedStars,
    recommendedLabel,
    metadataSource: "gemini",
    metadataVersion: FOOD_GUIDE_METADATA_VERSION,
    displayOrder,
  };
};

const ensureFoodGuideEntries = async (place) => {
  const subjects = getPrimaryFoodSubjects(place);
  const existingItems = await FoodGuideItem.find({ place, subject: { $in: subjects } }).sort({ displayOrder: 1, createdAt: 1 }).lean();
  const expectedSource = GEMINI_API_KEY ? "gemini" : null;
  const needsRefresh =
    existingItems.length < subjects.length ||
    (expectedSource
      ? existingItems.some((item) => item.metadataSource !== expectedSource || item.metadataVersion !== FOOD_GUIDE_METADATA_VERSION)
      : false);

  if (needsRefresh) {
    let generatedItems = null;

    if (GEMINI_API_KEY) {
      generatedItems = await fetchGeminiFoodGuideItems(place, subjects);
    }

    const generatedMap = new Map(
      Array.isArray(generatedItems)
        ? generatedItems
            .filter((item) => item && typeof item === "object")
            .map((item) => [normalizeFoodGuideKey(item.subject || item.displayName || "", place), item])
        : []
    );

    for (const [index, subject] of subjects.entries()) {
      const generated = generatedMap.get(normalizeFoodGuideKey(subject, place));
      const nextItem = generated
        ? buildGeminiFoodGuideItem({ place, subject, displayOrder: index, generated })
        : buildDefaultFoodGuideItem({ place, subject, displayOrder: index });

      await FoodGuideItem.updateOne({ place, subject }, { $set: nextItem }, { upsert: true });
    }
  }

  const items = await FoodGuideItem.find({ place, subject: { $in: subjects } }).sort({ displayOrder: 1, createdAt: 1 }).lean();
  const itemMap = new Map(items.map((item) => [item.subject, item]));

  return subjects.map((subject, index) => itemMap.get(subject) || buildDefaultFoodGuideItem({ place, subject, displayOrder: index }));
};

const buildDefaultFoodStreetRecommendation = ({ place, subject, displayOrder }) => ({
  place,
  subject,
  displayName: subject,
  description: `${subject} is a lively local food stop in ${place}, known for crowd-pleasing hawker favorites and a distinctly local evening atmosphere.`,
  metadataSource: "rule_fallback",
  metadataVersion: FOOD_STREET_METADATA_VERSION,
  displayOrder,
});

const normalizeFoodStreetKey = (value = "") =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const normalizeCultureHeritageKey = (value = "") =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const buildNormalizedSubjectMap = (items = []) => {
  const normalizedMap = new Map();

  for (const item of items) {
    const normalizedKey = normalizeCultureHeritageKey(item?.subject || "");

    if (normalizedKey && !normalizedMap.has(normalizedKey)) {
      normalizedMap.set(normalizedKey, item);
    }
  }

  return normalizedMap;
};

const tokenizeSubjectKey = (value = "") =>
  normalizeCultureHeritageKey(value)
    .split(" ")
    .filter((token) => token.length >= 2);

const findLooseSubjectMatch = (items = [], subject = "") => {
  const normalizedSubject = normalizeCultureHeritageKey(subject);

  if (!normalizedSubject) {
    return null;
  }

  const exactMatch = items.find((item) => normalizeCultureHeritageKey(item?.subject || "") === normalizedSubject);
  if (exactMatch) {
    return exactMatch;
  }

  const subjectTokens = tokenizeSubjectKey(subject);
  const significantSubjectTokens = subjectTokens.filter((token) => token.length >= 4);
  let bestMatch = null;
  let bestScore = 0;

  for (const item of items) {
    const candidateSubject = item?.subject || "";
    const normalizedCandidate = normalizeCultureHeritageKey(candidateSubject);

    if (!normalizedCandidate) {
      continue;
    }

    if (normalizedCandidate.includes(normalizedSubject) || normalizedSubject.includes(normalizedCandidate)) {
      return item;
    }

    const candidateTokens = tokenizeSubjectKey(candidateSubject);
    const significantCandidateTokens = candidateTokens.filter((token) => token.length >= 4);
    const overlapCount = significantSubjectTokens.filter((token) => significantCandidateTokens.includes(token)).length;

    let score = 0;

    if (overlapCount >= 2) {
      score = overlapCount + 20;
    } else if (overlapCount >= 1 && (significantSubjectTokens.length <= 2 || significantCandidateTokens.length <= 2)) {
      score = overlapCount + 10;
    } else {
      const compactSubject = normalizedSubject.replace(/\s+/g, "");
      const compactCandidate = normalizedCandidate.replace(/\s+/g, "");

      if (compactSubject.includes(compactCandidate) || compactCandidate.includes(compactSubject)) {
        score = 8;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  return bestScore >= 10 ? bestMatch : null;
};

const getEnglishHeritageCategoryLabel = (label = "") => {
  const normalized = String(label).toLowerCase();

  if (
    normalized.includes("博物") ||
    normalized.includes("museum") ||
    normalized.includes("ç‰©é¦†")
  ) {
    return "Museum";
  }

  if (
    normalized.includes("宗教") ||
    normalized.includes("relig") ||
    normalized.includes("mosque") ||
    normalized.includes("temple") ||
    normalized.includes("church") ||
    normalized.includes("å®—")
  ) {
    return "Religious Site";
  }

  if (
    normalized.includes("历史") ||
    normalized.includes("historic building") ||
    normalized.includes("å»º") ||
    normalized.includes("åŽ†")
  ) {
    return "Historic Building";
  }

  if (
    normalized.includes("传统") ||
    normalized.includes("longhouse") ||
    normalized.includes("village") ||
    normalized.includes("æ‘") ||
    normalized.includes("é•¿")
  ) {
    return "Traditional Village / Longhouse";
  }

  if (
    normalized.includes("纪念") ||
    normalized.includes("monument") ||
    normalized.includes("memorial") ||
    normalized.includes("çºª")
  ) {
    return "Monument";
  }

  if (
    normalized.includes("老街") ||
    normalized.includes("old quarter") ||
    normalized.includes("shophouses") ||
    normalized.includes("è¡—")
  ) {
    return "Old Quarter";
  }

  if (
    normalized.includes("遗址") ||
    normalized.includes("archaeological") ||
    normalized.includes("ruins") ||
    normalized.includes("é—")
  ) {
    return "Archaeological Site";
  }

  return "Heritage Site";
};

const parseGeminiRetryDelayMs = (errorMessage = "") => {
  const text = String(errorMessage);
  const secondsMatch = text.match(/Please retry in\s+([\d.]+)s/i);
  if (secondsMatch) {
    return Math.max(HERITAGE_GEMINI_COOLDOWN_MS, Math.ceil(Number(secondsMatch[1]) * 1000));
  }

  const msMatch = text.match(/Please retry in\s+([\d.]+)ms/i);
  if (msMatch) {
    return Math.max(HERITAGE_GEMINI_COOLDOWN_MS, Math.ceil(Number(msMatch[1])));
  }

  return HERITAGE_GEMINI_COOLDOWN_MS;
};

const parseJsonArrayFromGeminiText = (responseText = "") => {
  const raw = String(responseText || "").trim();

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    const arrayStart = raw.indexOf("[");
    const arrayEnd = raw.lastIndexOf("]");

    if (arrayStart === -1 || arrayEnd === -1 || arrayEnd <= arrayStart) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw.slice(arrayStart, arrayEnd + 1));
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
};

const fetchGeminiFoodStreetRecommendations = async (place, subjects) => {
  if (!GEMINI_API_KEY) {
    setGeminiStatus({ working: false, error: "missing_api_key" });
    return null;
  }

  const prompt = [
    `You are writing food street recommendations for travelers visiting ${place}.`,
    `Return JSON only as an array with one object per location in the exact same order as the provided subjects.`,
    `Each object must include: subject, displayName, description.`,
    `description must be one sentence, 16 to 28 words, mention the atmosphere or signature local eating experience, and sound like a travel guide.`,
    `displayName should be concise and match the real-world place name naturally.`,
    `Do not use markdown and do not include any text outside the JSON array.`,
    `Subjects: ${JSON.stringify(subjects)}`,
  ].join("\n");

  console.log(`[Gemini] Generating food street descriptions for "${place}"...`);
  const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      generationConfig: {
        responseMimeType: "application/json",
      },
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = result?.error?.message || response.statusText;
    setGeminiStatus({ working: false, error: errorMessage });
    console.warn(`[Gemini] Food street generation failed for "${place}":`, errorMessage);
    return null;
  }

  const responseText = parseGeminiTextResponse(result);

  if (!responseText) {
    setGeminiStatus({ working: false, error: "empty_response" });
    console.warn(`[Gemini] Food street generation returned empty response for "${place}".`);
    return null;
  }

  try {
    const parsed = JSON.parse(responseText);

    if (!Array.isArray(parsed)) {
      setGeminiStatus({ working: false, error: "invalid_json_shape" });
      console.warn(`[Gemini] Food street generation returned invalid JSON shape for "${place}".`);
      return null;
    }

    setGeminiStatus({ working: true });
    console.log(`[Gemini] Food street descriptions ready for "${place}".`);
    return parsed;
  } catch (error) {
    setGeminiStatus({ working: false, error: `json_parse_failed: ${error.message}` });
    console.warn(`[Gemini] Food street JSON parse failed for "${place}":`, error.message);
    return null;
  }
};

const fetchGeminiCultureActivityItems = async (place, categories) => {
  if (!GEMINI_API_KEY || !Array.isArray(categories) || !categories.length) {
    setGeminiStatus({ working: false, error: GEMINI_API_KEY ? "no_culture_activity_categories" : "missing_api_key" });
    return null;
  }

  const prompt = [
    `You are writing a travel-guide style culture and festival section for ${place}.`,
    `Return JSON only as an array with one object per category in the exact same order as the provided categories.`,
    `Each object must include: category, subject, displayName, description.`,
    `Use real or strongly recognizable local examples from ${place} where possible.`,
    `The categories must stay exactly as provided: cultural_activity, traditional_festival, art_performance, religious_festival, handicraft_experience.`,
    `subject should be a concise real-world search-friendly event, performance, celebration, market, workshop or craft experience name.`,
    `displayName should be short, polished and suitable for a card title.`,
    `description must be one sentence, 16 to 30 words, specific, factual in tone, and appealing to travelers.`,
    `Do not use markdown and do not include any text outside the JSON array.`,
    `Categories: ${JSON.stringify(categories)}`,
  ].join("\n");

  console.log(`[Gemini] Generating culture activity cards for "${place}"...`);
  const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      generationConfig: {
        responseMimeType: "application/json",
      },
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = result?.error?.message || response.statusText;
    setGeminiStatus({ working: false, error: errorMessage });
    console.warn(`[Gemini] Culture activity generation failed for "${place}":`, errorMessage);
    return null;
  }

  const responseText = parseGeminiTextResponse(result);

  if (!responseText) {
    setGeminiStatus({ working: false, error: "empty_response" });
    console.warn(`[Gemini] Culture activity generation returned empty response for "${place}".`);
    return null;
  }

  const parsed = parseJsonArrayFromGeminiText(responseText);

  if (!parsed) {
    setGeminiStatus({ working: false, error: "invalid_json_shape" });
    console.warn(`[Gemini] Culture activity JSON parse failed for "${place}".`);
    return null;
  }

  setGeminiStatus({ working: true });
  return parsed;
};

const fetchGeminiCultureHeritageDescriptions = async (place, sites) => {
  if (!GEMINI_API_KEY || !Array.isArray(sites) || !sites.length) {
    setGeminiStatus({ working: false, error: GEMINI_API_KEY ? "no_sites" : "missing_api_key" });
    return null;
  }

  const cacheKey = `${place}::${sites.map((site) => normalizeCultureHeritageKey(site.name)).join("|")}`;
  const now = Date.now();
  const cachedEntry = heritageDescriptionCache.get(cacheKey);

  if (cachedEntry?.descriptions) {
    return cachedEntry.descriptions;
  }

  if (cachedEntry?.pendingPromise) {
    return cachedEntry.pendingPromise;
  }

  if (cachedEntry?.cooldownUntil && cachedEntry.cooldownUntil > now) {
    return null;
  }

  const prompt = [
    `You are writing concise cultural heritage card descriptions for travelers visiting ${place}.`,
    `Return JSON only as an array with one object per site in the exact same order as the provided sites.`,
    `Each object must include: name, description.`,
    `description must be one sentence, natural for a travel guide, 12 to 22 words, factual, and specific to the place's heritage value.`,
    `Do not use markdown. Do not include bullet points. Do not include any text outside the JSON array.`,
    `Sites: ${JSON.stringify(sites.map((site) => ({ name: site.name, categoryLabel: getEnglishHeritageCategoryLabel(site.categoryLabel) })))}`
  ].join("\n");

  const pendingPromise = (async () => {
    console.log(`[Gemini] Generating cultural heritage descriptions for "${place}"...`);
    const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        generationConfig: {
          responseMimeType: "application/json",
        },
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
      }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = result?.error?.message || response.statusText;
      const retryDelay = parseGeminiRetryDelayMs(errorMessage);
      heritageDescriptionCache.set(cacheKey, {
        cooldownUntil: Date.now() + retryDelay,
      });
      setGeminiStatus({ working: false, error: errorMessage });
      console.warn(`[Gemini] Cultural heritage generation failed for "${place}":`, errorMessage);
      return null;
    }

    const responseText = parseGeminiTextResponse(result);

    if (!responseText) {
      heritageDescriptionCache.set(cacheKey, {
        cooldownUntil: Date.now() + HERITAGE_GEMINI_COOLDOWN_MS,
      });
      setGeminiStatus({ working: false, error: "empty_response" });
      console.warn(`[Gemini] Cultural heritage generation returned empty response for "${place}".`);
      return null;
    }

    const parsed = parseJsonArrayFromGeminiText(responseText);

    if (!parsed) {
      heritageDescriptionCache.set(cacheKey, {
        cooldownUntil: Date.now() + HERITAGE_GEMINI_COOLDOWN_MS,
      });
      setGeminiStatus({ working: false, error: "invalid_json_shape" });
      console.warn(`[Gemini] Cultural heritage JSON parse failed for "${place}".`);
      return null;
    }

    heritageDescriptionCache.set(cacheKey, {
      descriptions: parsed,
      cooldownUntil: null,
    });
    setGeminiStatus({ working: true });
    return parsed;
  })().finally(() => {
    const latestEntry = heritageDescriptionCache.get(cacheKey);
    if (latestEntry?.pendingPromise) {
      heritageDescriptionCache.set(cacheKey, {
        ...latestEntry,
        pendingPromise: null,
      });
    }
  });

  heritageDescriptionCache.set(cacheKey, {
    ...cachedEntry,
    pendingPromise,
    cooldownUntil: cachedEntry?.cooldownUntil || null,
    descriptions: cachedEntry?.descriptions || null,
  });

  return pendingPromise;
};

const ensureFoodStreetRecommendations = async (place) => {
  const subjects = getFoodStreetSubjects(place);
  const existingItems = await FoodStreetRecommendation.find({ place, subject: { $in: subjects } })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();
  const expectedSource = GEMINI_API_KEY ? "gemini" : null;
  const needsRefresh =
    existingItems.length < subjects.length ||
    (expectedSource
      ? existingItems.some((item) => item.metadataSource !== expectedSource || item.metadataVersion !== FOOD_STREET_METADATA_VERSION)
      : false);

  if (needsRefresh) {
    const generatedItems = GEMINI_API_KEY ? await fetchGeminiFoodStreetRecommendations(place, subjects) : null;
    const generatedMap = new Map(
      Array.isArray(generatedItems)
        ? generatedItems
            .filter((item) => item && typeof item === "object")
            .map((item) => [normalizeFoodStreetKey(item.subject || item.displayName || ""), item])
        : []
    );

    for (const [index, subject] of subjects.entries()) {
      const generated = generatedMap.get(normalizeFoodStreetKey(subject));
      const nextItem = generated
        ? {
            place,
            subject,
            displayName: String(generated?.displayName || subject).trim(),
            description: String(generated?.description || buildDefaultFoodStreetRecommendation({ place, subject, displayOrder: index }).description).trim(),
            metadataSource: "gemini",
            metadataVersion: FOOD_STREET_METADATA_VERSION,
            displayOrder: index,
          }
        : buildDefaultFoodStreetRecommendation({ place, subject, displayOrder: index });

      await FoodStreetRecommendation.updateOne({ place, subject }, { $set: nextItem }, { upsert: true });
    }
  }

  const items = await FoodStreetRecommendation.find({ place, subject: { $in: subjects } }).sort({ displayOrder: 1, createdAt: 1 }).lean();
  const itemMap = new Map(items.map((item) => [item.subject, item]));
  return subjects.map((subject, index) => itemMap.get(subject) || buildDefaultFoodStreetRecommendation({ place, subject, displayOrder: index }));
};

const ensureCultureActivityEntries = async (place) => {
  const categories = getCultureActivityCategories();
  const categoryKeys = categories.map((item) => item.key);
  const existingItems = await CultureActivityItem.find({ place, category: { $in: categoryKeys } })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();
  const expectedSource = GEMINI_API_KEY ? "gemini" : null;
  const needsRefresh =
    existingItems.length < categoryKeys.length ||
    (expectedSource
      ? existingItems.some((item) => item.metadataSource !== expectedSource || item.metadataVersion !== CULTURE_ACTIVITY_METADATA_VERSION)
      : false);

  if (needsRefresh) {
    const generatedItems = GEMINI_API_KEY ? await fetchGeminiCultureActivityItems(place, categories) : null;
    const generatedMap = new Map(
      Array.isArray(generatedItems)
        ? generatedItems
            .filter((item) => item && typeof item === "object")
            .map((item) => [String(item.category || "").trim(), item])
        : []
    );

    for (const [index, category] of categories.entries()) {
      const fallback = buildDefaultCultureActivityItem({ place, category: category.key, displayOrder: index });
      const generated = generatedMap.get(category.key);
      const nextItem = generated
        ? {
            place,
            category: category.key,
            subject: String(generated?.subject || fallback.subject).trim(),
            displayName: String(generated?.displayName || fallback.displayName).trim(),
            description: String(generated?.description || fallback.description).trim(),
            metadataSource: "gemini",
            metadataVersion: CULTURE_ACTIVITY_METADATA_VERSION,
            displayOrder: index,
          }
        : fallback;

      await CultureActivityItem.updateOne({ place, category: category.key }, { $set: nextItem }, { upsert: true });
    }
  }

  const items = await CultureActivityItem.find({ place, category: { $in: categoryKeys } }).sort({ displayOrder: 1, createdAt: 1 }).lean();
  const itemMap = new Map(items.map((item) => [item.category, item]));

  return categories.map((category, index) => itemMap.get(category.key) || buildDefaultCultureActivityItem({ place, category: category.key, displayOrder: index }));
};

const buildCultureActivityImageQueries = (place, item) => {
  const display = item?.displayName || item?.subject || `${place} cultural activity`;
  const subject = item?.subject || display;

  switch (item?.category) {
    case "traditional_festival":
      return [`${subject} ${place} festival`, `${display} ${place} traditional festival`, `${place} traditional festival celebration`];
    case "art_performance":
      return [`${subject} ${place} performance`, `${display} ${place} traditional dance`, `${place} cultural performance stage`];
    case "religious_festival":
      return [`${subject} ${place}`, `${display} ${place} religious festival`, `${place} religious celebration procession`];
    case "handicraft_experience":
      return [`${subject} ${place}`, `${display} ${place} handicraft workshop`, `${place} traditional craft demonstration`];
    case "cultural_activity":
    default:
      return [`${subject} ${place}`, `${display} ${place} cultural event`, `${place} cultural heritage activity`];
  }
};

const isRelevantCultureActivityImageResult = (candidate = {}, place = "", item = {}) => {
  const haystack = [candidate.title, candidate.alt, candidate.source, candidate.link].filter(Boolean).join(" ").toLowerCase();
  const text = `${candidate.title || ""} ${candidate.alt || ""}`.toLowerCase();
  const subjectTokens = normalizeCultureHeritageKey(item.subject || item.displayName || "")
    .split(" ")
    .filter((token) => token.length > 2);
  const placeTokens = normalizeCultureHeritageKey(place)
    .split(" ")
    .filter((token) => token.length > 2);
  const categoryTokens = normalizeCultureHeritageKey(item.category || "")
    .split(" ")
    .filter((token) => token.length > 2);
  const subjectMatches = subjectTokens.filter((token) => haystack.includes(token)).length;
  const placeMatches = placeTokens.filter((token) => haystack.includes(token)).length;
  const categoryMatches = categoryTokens.filter((token) => haystack.includes(token)).length;

  if (!candidate.original || isBlockedImageResult(candidate)) {
    return false;
  }

  if (text.includes("poster") || text.includes("banner") || text.includes("logo") || text.includes("map")) {
    return false;
  }

  return subjectMatches >= 1 || (placeMatches >= 1 && categoryMatches >= 1);
};

const fetchCultureActivityImage = async ({ place, item, usedPhotoIds = [] }) => {
  const usedPhotoIdSet = new Set(usedPhotoIds.map(String));
  const queryCandidates = buildCultureActivityImageQueries(place, item);

  for (const selectedQuery of queryCandidates) {
    const results = await fetchPexelsSearchCandidates(selectedQuery);
    const imageCandidates = results
      .filter((candidate) => {
        const imageId = getImageResultId(candidate);
        return !usedPhotoIdSet.has(String(imageId)) && isRelevantCultureActivityImageResult(candidate, place, item);
      })
      .sort((a, b) => getImageQualityScore(b) - getImageQualityScore(a));
    console.log(
      `[Pexels] culture activity "${item.displayName || item.subject}" query "${selectedQuery}" kept ${imageCandidates.length}/${results.length} candidates after filtering.`
    );

    for (const selectedImage of imageCandidates) {
      const imageId = getImageResultId(selectedImage);
      const localImageUrl = await downloadImageAsset({
        imageUrl: selectedImage.original,
        place,
        group: "culture-activities",
        subject: item.subject || item.displayName || `${place} cultural activity`,
        imageId,
      });

      if (!localImageUrl) {
        continue;
      }

      return {
        place,
        subject: item.subject || item.displayName,
        category: item.category,
        pexelsPhotoId: imageId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: selectedImage.original,
        thumbnailUrl: selectedImage.thumbnail || localImageUrl,
        photographer: selectedImage.photographer || "Pexels",
        pexelsUrl: selectedImage.link || selectedImage.original || localImageUrl,
        altText: selectedImage.title || item.displayName || item.subject,
        searchQuery: selectedQuery,
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: IMAGE_PROVIDER,
      };
    }

    if (imageCandidates.length > 0) {
      console.log(
        `[Pexels] culture activity "${item.displayName || item.subject}" query "${selectedQuery}" passed filtering but no image could be downloaded.`
      );
    }
  }

  return null;
};

const readCachedCultureActivityImages = async (place) => {
  const directory = path.join(IMAGE_ASSET_DIR, slugifyPathSegment(place), "culture-activities");
  const fileEntries = (await readDirectoryEntries(directory)).filter((entry) => entry.isFile()).sort((a, b) => a.name.localeCompare(b.name));

  return fileEntries
    .map((entry) => {
      const parsed = parseCachedImageFile(entry.name);

      if (!parsed) {
        return null;
      }

      const relativePath = path.join(slugifyPathSegment(place), "culture-activities", entry.name);
      const localImageUrl = `${IMAGE_ASSET_ROUTE}/${relativePath.replace(/\\/g, "/")}`;
      const subject = toTitleCase(parsed.subjectSlug);

      return {
        place,
        subject,
        pexelsPhotoId: parsed.photoId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: localImageUrl,
        thumbnailUrl: localImageUrl,
        photographer: "Local cache",
        pexelsUrl: localImageUrl,
        altText: subject,
        searchQuery: "local filesystem cache",
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: "filesystem_cache",
      };
    })
    .filter(Boolean);
};

const buildCultureActivitiesSection = (place, items, images = []) => {
  const imagesBySubject = new Map(images.map((image) => [normalizeCultureHeritageKey(image.subject), image]));
  const unusedImages = [...images];
  const usedImageKeys = new Set();
  const categoryLabelMap = new Map(getCultureActivityCategories().map((item) => [item.key, item.label]));

  const consumeImage = (matchedImage) => {
    if (!matchedImage) {
      return null;
    }

    const imageKey = matchedImage.localImageUrl || matchedImage.imageUrl || matchedImage.originalImageUrl || matchedImage.subject;

    if (!imageKey || usedImageKeys.has(imageKey)) {
      return null;
    }

    const imageIndex = unusedImages.findIndex((candidate) => {
      const candidateKey = candidate.localImageUrl || candidate.imageUrl || candidate.originalImageUrl || candidate.subject;
      return candidateKey === imageKey;
    });

    if (imageIndex >= 0) {
      unusedImages.splice(imageIndex, 1);
    }

    usedImageKeys.add(imageKey);
    return matchedImage;
  };

  return items.map((item, index) => {
    const exactMatch = imagesBySubject.get(normalizeCultureHeritageKey(item.subject || item.displayName || ""));
    const fallbackImage = unusedImages.find((candidate) => {
      const imageKey = candidate.localImageUrl || candidate.imageUrl || candidate.originalImageUrl || candidate.subject;
      return !usedImageKeys.has(imageKey);
    });
    const image = exactMatch ? consumeImage(exactMatch) : fallbackImage ? consumeImage(fallbackImage) : null;

    return {
      ...(image || {}),
      place,
      category: item.category,
      categoryLabel: categoryLabelMap.get(item.category) || "Cultural Experience",
      subject: item.subject,
      displayName: item.displayName,
      description: item.description,
      metadataSource: item.metadataSource,
      metadataVersion: item.metadataVersion,
      displayOrder: item.displayOrder ?? index,
      hasPlaceholderImage: !image,
    };
  });
};

const ensureCultureActivityImages = async (place, activityItems) => {
  const existingImages = await readCachedCultureActivityImages(place);
  const usedPhotoIds = existingImages.map((item) => item.pexelsPhotoId);
  const existingSubjects = new Set(existingImages.map((item) => normalizeCultureHeritageKey(item.subject)));

  for (const item of activityItems) {
    if (existingSubjects.has(normalizeCultureHeritageKey(item.subject))) {
      continue;
    }

    const image = await fetchCultureActivityImage({
      place,
      item,
      usedPhotoIds,
    });

    if (image) {
      usedPhotoIds.push(image.pexelsPhotoId);
      existingImages.push(image);
      existingSubjects.add(normalizeCultureHeritageKey(item.subject));
    }
  }

  return buildCultureActivitiesSection(place, activityItems, existingImages);
};

const buildFoodGuideSection = (place, images, guideItems) => {
  const imagesBySubject = new Map(images.map((image) => [normalizeFoodGuideKey(image.subject, place), image]));
  const unusedImages = [...images];
  const usedImageKeys = new Set();

  const consumeImage = (matchedImage) => {
    if (!matchedImage) {
      return null;
    }

    const imageKey = matchedImage.localImageUrl || matchedImage.imageUrl || matchedImage.originalImageUrl || matchedImage.subject;

    if (!imageKey || usedImageKeys.has(imageKey)) {
      return null;
    }

    const imageIndex = unusedImages.findIndex((candidate) => {
      const candidateKey = candidate.localImageUrl || candidate.imageUrl || candidate.originalImageUrl || candidate.subject;
      return candidateKey === imageKey;
    });

    if (imageIndex >= 0) {
      unusedImages.splice(imageIndex, 1);
    }

    usedImageKeys.add(imageKey);
    return matchedImage;
  };

  const sectionItems = guideItems
    .map((item) => {
      const normalizedItemKey = normalizeFoodGuideKey(item.subject, place);
      const exactMatch = imagesBySubject.get(normalizedItemKey);
      const partialMatch = unusedImages.find((candidate) => {
        const candidateKey = normalizeFoodGuideKey(candidate.subject || candidate.displayName || "", place);
        return candidateKey && normalizedItemKey && (candidateKey.includes(normalizedItemKey) || normalizedItemKey.includes(candidateKey));
      });
      const image = exactMatch ? consumeImage(exactMatch) : partialMatch ? consumeImage(partialMatch) : null;

      return {
        ...(image || {}),
        subject: item.subject,
        displayName: item.displayName,
        description: item.description,
        priceRange: item.priceRange,
        recommendedStars: item.recommendedStars,
        recommendedLabel: item.recommendedLabel,
        metadataSource: item.metadataSource,
        metadataVersion: item.metadataVersion,
        displayOrder: item.displayOrder,
        hasPlaceholderImage: !image,
      };
    })
    .filter(Boolean);

  const seenFoodKeys = new Set();

  return sectionItems.filter((item) => {
    const foodKey = normalizeFoodGuideKey(item.displayName || item.subject || "", place);

    if (!foodKey || seenFoodKeys.has(foodKey)) {
      return false;
    }

    seenFoodKeys.add(foodKey);
    return true;
  });
};

const buildCultureHeritageSection = async (place, images) => {
  const siteMap = getCultureHeritageSiteMap(place);
  const sites = getCultureHeritageSites(place);
  const imagesBySubject = buildNormalizedSubjectMap(images);
  const unusedImages = [...images];
  const usedImageKeys = new Set();
  const generatedDescriptions = GEMINI_API_KEY ? await fetchGeminiCultureHeritageDescriptions(place, sites) : null;
  const generatedDescriptionMap = new Map(
    Array.isArray(generatedDescriptions)
      ? generatedDescriptions
          .filter((item) => item && typeof item === "object")
          .map((item) => [normalizeCultureHeritageKey(item.name || ""), String(item.description || "").trim()])
      : []
  );

  const consumeImage = (matchedImage) => {
    if (!matchedImage) {
      return null;
    }

    const imageKey = matchedImage.localImageUrl || matchedImage.imageUrl || matchedImage.originalImageUrl || matchedImage.subject;

    if (!imageKey || usedImageKeys.has(imageKey)) {
      return null;
    }

    const imageIndex = unusedImages.findIndex((candidate) => {
      const candidateKey = candidate.localImageUrl || candidate.imageUrl || candidate.originalImageUrl || candidate.subject;
      return candidateKey === imageKey;
    });

    if (imageIndex >= 0) {
      unusedImages.splice(imageIndex, 1);
    }

    usedImageKeys.add(imageKey);
    return matchedImage;
  };

  return sites
    .map((site, index) => {
      const normalizedSiteKey = normalizeCultureHeritageKey(site.name);
      const exactMatch = imagesBySubject.get(normalizedSiteKey);
      const partialMatch = unusedImages.find((candidate) => {
        const candidateKey = normalizeCultureHeritageKey(candidate.subject || "");
        return candidateKey && (candidateKey.includes(normalizedSiteKey) || normalizedSiteKey.includes(candidateKey));
      });
      const image = exactMatch ? consumeImage(exactMatch) : partialMatch ? consumeImage(partialMatch) : null;

      return {
        ...(image || {}),
        subject: site.name,
        displayName: site.name,
        categoryLabel: getEnglishHeritageCategoryLabel(site.categoryLabel),
        description: generatedDescriptionMap.get(normalizeCultureHeritageKey(site.name)) || site.description,
        displayOrder: siteMap.get(site.name)?.displayOrder ?? index,
        hasPlaceholderImage: !image,
      };
    });
};

const getDestinationProfile = (place) => DESTINATION_PROFILES[place] || FALLBACK_DESTINATION_PROFILE(place);
const getCultureHeritageSites = (place) => {
  const primarySites = HERITAGE_SITE_PROFILES[place] || [];
  const fallbackSites = buildFallbackCultureHeritageSites(place);
  const mergedSites = [];
  const seenNames = new Set();

  for (const site of primarySites.concat(fallbackSites)) {
    if (!site?.name || seenNames.has(site.name)) {
      continue;
    }

    seenNames.add(site.name);
    mergedSites.push(site);

    if (mergedSites.length >= 4) {
      break;
    }
  }

  return mergedSites;
};
const getCultureHeritageSiteMap = (place) =>
  new Map(getCultureHeritageSites(place).map((item, index) => [item.name, { ...item, displayOrder: index }]));

const getPrimaryFoodSubjects = (place) => {
  const targetCount = DESTINATION_SECTION_RULES.food.targetCount;
  const subjects = [...getDestinationProfile(place).food, ...(FOOD_GUIDE_EXTRA_SUBJECTS[place] || [])];
  const fallbackSubjects = [
    `Nasi Lemak ${place}`,
    `Laksa ${place}`,
    `Satay ${place}`,
    `Cendol ${place}`,
    `Roti Canai ${place}`,
  ];
  const uniqueSubjects = [];
  const normalizedSubjects = new Set();

  for (const subject of [...subjects, ...fallbackSubjects]) {
    const normalizedSubject = normalizeFoodGuideKey(subject, place);

    if (!normalizedSubject || normalizedSubjects.has(normalizedSubject)) {
      continue;
    }

    normalizedSubjects.add(normalizedSubject);
    uniqueSubjects.push(subject);

    if (uniqueSubjects.length >= targetCount) {
      break;
    }
  }

  return uniqueSubjects;
};

const getFoodStreetSubjects = (place) =>
  FOOD_STREET_PROFILES[place] || [`${place} Food Street`, `${place} Night Market Food Street`];

const getCultureActivityCategories = () => CULTURE_ACTIVITY_CATEGORIES.map((item) => ({ ...item }));

const buildDefaultCultureActivityItem = ({ place, category, displayOrder }) => {
  const fallbackByCategory = {
    cultural_activity: {
      subject: `${place} cultural heritage showcase`,
      displayName: `${place} Cultural Showcase`,
      description: `${place} regularly presents living heritage through public cultural showcases where music, community customs and local identity are shared with visitors.`,
    },
    traditional_festival: {
      subject: `${place} traditional festival celebration`,
      displayName: `${place} Traditional Festival`,
      description: `Traditional festival celebrations in ${place} highlight seasonal customs, ceremonial dress, festive foods and community gatherings passed down across generations.`,
    },
    art_performance: {
      subject: `${place} traditional dance and music performance`,
      displayName: `${place} Traditional Performance`,
      description: `In ${place}, traditional performance arts often feature local dance, music and storytelling that reflect the area’s distinct cultural background.`,
    },
    religious_festival: {
      subject: `${place} religious festival procession`,
      displayName: `${place} Religious Celebration`,
      description: `Religious festivals in ${place} bring together ritual observances, processions and shared community celebrations rooted in long-standing local traditions.`,
    },
    handicraft_experience: {
      subject: `${place} handicraft workshop`,
      displayName: `${place} Handicraft Experience`,
      description: `Handicraft experiences in ${place} give visitors a closer look at traditional making skills, local materials and artisan techniques still practiced today.`,
    },
  };

  return {
    place,
    category,
    subject: fallbackByCategory[category]?.subject || `${place} cultural experience`,
    displayName: fallbackByCategory[category]?.displayName || `${place} Cultural Experience`,
    description:
      fallbackByCategory[category]?.description ||
      `${place} offers travelers a meaningful introduction to local customs, celebrations and community traditions.`,
    metadataSource: "rule_fallback",
    metadataVersion: CULTURE_ACTIVITY_METADATA_VERSION,
    displayOrder,
  };
};

const getCultureActivitiesIntro = (place = "") =>
  `${place} keeps its living traditions vibrant through festivals, performances, spiritual celebrations and hands-on craft experiences throughout the year.`;

const getSubjectsForSection = (place, section) => {
  const profile = getDestinationProfile(place);

  if (section === "hero") {
    return [profile.hero];
  }

  if (section === "attraction" || section === "attractions") {
    return profile.attractions;
  }

  if (section === "food") {
    return getPrimaryFoodSubjects(place);
  }

  return null;
};

const getSectionSubjectCandidates = (place, section) => {
  const profile = getDestinationProfile(place);

  if (section === "food") {
    return getPrimaryFoodSubjects(place);
  }

  if (section === "hero") {
    return [profile.hero];
  }

  if (section === "attraction" || section === "attractions") {
    return profile.attractions;
  }

  if (section === "culture") {
    return getCultureHeritageSites(place).map((item) => item.name);
  }

  return getSubjectsForSection(place, section) || [];
};

const FOOD_RESULT_KEYWORDS = [
  "food",
  "dish",
  "meal",
  "plate",
  "bowl",
  "noodle",
  "noodles",
  "rice",
  "soup",
  "curry",
  "laksa",
  "koay",
  "kway",
  "teow",
  "char",
  "nasi",
  "mee",
  "cendol",
  "rojak",
  "satay",
  "kuih",
  "dessert",
  "fried",
  "street food",
  "hawker",
];

const PLACE_RESULT_KEYWORDS = [
  "aerial",
  "beach",
  "bridge",
  "building",
  "city",
  "cityscape",
  "harbor",
  "harbour",
  "hill",
  "island",
  "landmark",
  "mosque",
  "park",
  "river",
  "road",
  "skyline",
  "temple",
  "tower",
];

const PACKAGED_FOOD_KEYWORDS = [
  "3 in 1",
  "3in1",
  "brand",
  "box",
  "coffee mix",
  "instant",
  "logo",
  "original",
  "pack",
  "packet",
  "packaging",
  "powder",
  "product",
  "sachet",
  "shop",
  "store",
  "white coffee",
];

const tokenizeSearchText = (value = "") =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter(
      (token) =>
        token.length > 2 &&
        ![
          "and",
          "the",
          "penang",
          "malaysia",
          "singapore",
          "johor",
          "kedah",
          "kelantan",
          "melaka",
          "malacca",
          "pahang",
          "perak",
          "perlis",
          "sabah",
          "sarawak",
          "selangor",
          "kuala",
          "lumpur",
          "putrajaya",
          "labuan",
          "terengganu",
          "food",
          "dish",
          "local",
          "specialty",
        ].includes(token)
    );

const isRelevantImageResult = (image, category, subject) => {
  const searchableText = `${image.title || ""} ${image.alt || ""} ${image.source || ""} ${image.link || ""} ${image.original || ""}`.toLowerCase();
  const subjectTokens = tokenizeSearchText(subject);

  if (category === "food") {
    const matchedSubjectTokens = subjectTokens.filter((token) => searchableText.includes(token));
    const hasFoodSignal = FOOD_RESULT_KEYWORDS.some((keyword) => searchableText.includes(keyword));
    const hasPlaceOnlySignal = PLACE_RESULT_KEYWORDS.some((keyword) => searchableText.includes(keyword));
    const hasPackagedFoodSignal = PACKAGED_FOOD_KEYWORDS.some((keyword) => searchableText.includes(keyword));
    const hasSpecificDishSignal = matchedSubjectTokens.length > 0;
    const isShortOrRareDishName = subjectTokens.length <= 2;

    return (
      !hasPackagedFoodSignal &&
      !hasPlaceOnlySignal &&
      hasFoodSignal &&
      (hasSpecificDishSignal || isShortOrRareDishName)
    );
  }

  const hasFoodSignal = FOOD_RESULT_KEYWORDS.some((keyword) => searchableText.includes(keyword));
  return !hasFoodSignal;
};

const isBlockedImageResult = (image) => {
  const searchableText = `${image.title || ""} ${image.alt || ""} ${image.source || ""} ${image.link || ""} ${image.original || ""}`.toLowerCase();

  return (
    BLOCKED_IMAGE_SOURCE_KEYWORDS.some((keyword) => searchableText.includes(keyword)) ||
    BLOCKED_IMAGE_TEXT_KEYWORDS.some((keyword) => searchableText.includes(keyword))
  );
};

const getImageQualityScore = (image) => {
  const width = Number(image.original_width || image.width || 0);
  const height = Number(image.original_height || image.height || 0);
  const hasOriginal = image.original && !image.original.includes("encrypted-tbn0.gstatic.com") ? 5 : 0;
  const sizeScore = width && height ? Math.min(10, (width * height) / (MIN_IMAGE_WIDTH * MIN_IMAGE_HEIGHT)) : 1;
  const minSizeScore = width >= MIN_IMAGE_WIDTH && height >= MIN_IMAGE_HEIGHT ? 6 : 0;

  return hasOriginal + sizeScore + minSizeScore;
};

const selectImageCandidates = (results, category, subject, usedPhotoIdSet) =>
  results
    .filter((candidate) => {
      const imageId = getImageResultId(candidate);
      const width = Number(candidate.original_width || candidate.width || 0);
      const height = Number(candidate.original_height || candidate.height || 0);
      const hasKnownLargeSize = width >= MIN_IMAGE_WIDTH && height >= MIN_IMAGE_HEIGHT;
      const hasUnknownOriginalSize = !width && !height && candidate.original;

      return (
        !usedPhotoIdSet.has(String(imageId)) &&
        candidate.original &&
        !candidate.original.includes("encrypted-tbn0.gstatic.com") &&
        !isBlockedImageResult(candidate) &&
        isRelevantImageResult(candidate, category, subject) &&
        (hasKnownLargeSize || hasUnknownOriginalSize)
      );
    })
    .sort((a, b) => getImageQualityScore(b) - getImageQualityScore(a));

const getPexelsImageQuery = ({ place, category, section, subject }) => {
  if (category === "food" || section === "food") {
    return `${subject} food`;
  }

  if (category === "attraction" || section === "attractions") {
    const query = subject.toLowerCase().includes(place.toLowerCase()) ? subject : `${subject} ${place}`;
    return `${query} travel landmark`;
  }

  if (section === "hero") {
    return `${subject} travel`;
  }

  const query = subject.toLowerCase().includes(place.toLowerCase()) ? subject : `${subject} ${place}`;
  return `${query} travel`;
};

const getImageQueryCandidates = ({ place, category, section, subject }) => {
  if (category === "food" || section === "food") {
    return [
      getPexelsImageQuery({ place, category, section, subject }),
      `${subject} ${place} local dish`,
      `${subject} ${place} traditional food`,
      `${subject} ${place} specialty`,
    ];
  }

  if (category === "attraction" || section === "attractions") {
    return [
      getPexelsImageQuery({ place, category, section, subject }),
      getPexelsImageQuery({ place, category: "attraction", section: "attractions", subject: `${subject} travel photography` }),
      getPexelsImageQuery({ place, category: "attraction", section: "attractions", subject: `${place} famous landmark` }),
    ];
  }

  if (section === "hero") {
    return [getPexelsImageQuery({ place, category, section, subject })];
  }

  return [getPexelsImageQuery({ place, category, section, subject })];
};

const wait = (durationMs) => new Promise((resolve) => setTimeout(resolve, durationMs));

const getImageResultId = (image) => crypto.createHash("sha1").update(image.original || image.thumbnail || image.link || image.title || "").digest().readUInt32BE(0);

const slugifyPathSegment = (value = "") =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "image";

const getImageExtension = (contentType = "", imageUrl = "") => {
  if (contentType.includes("png")) {
    return "png";
  }

  if (contentType.includes("webp")) {
    return "webp";
  }

  if (contentType.includes("gif")) {
    return "gif";
  }

  const urlExtension = imageUrl.match(/\.(jpe?g|png|webp|gif)(?:[?#]|$)/i)?.[1]?.toLowerCase();
  return urlExtension === "jpeg" ? "jpg" : urlExtension || "jpg";
};

const downloadImageAsset = async ({ imageUrl, place, group, subject, imageId }) => {
  if (!imageUrl) {
    return null;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(imageUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      return null;
    }

    const imageBuffer = Buffer.from(await response.arrayBuffer());
    if (imageBuffer.length < MIN_IMAGE_BYTES) {
      return null;
    }

    const extension = getImageExtension(contentType, imageUrl);
    const relativeDirectory = path.join(slugifyPathSegment(place), slugifyPathSegment(group));
    const filename = `${slugifyPathSegment(subject)}-${imageId}.${extension}`;
    const outputDirectory = path.join(IMAGE_ASSET_DIR, relativeDirectory);
    const outputPath = path.join(outputDirectory, filename);
    await fs.mkdir(outputDirectory, { recursive: true });
    await fs.writeFile(outputPath, imageBuffer);

    return `${IMAGE_ASSET_ROUTE}/${relativeDirectory.replace(/\\/g, "/")}/${filename}`;
  } catch {
    return null;
  }
};

const normalizePexelsPhoto = (photo) => {
  const original = photo?.src?.large2x || photo?.src?.large || photo?.src?.original || photo?.src?.landscape;

  return {
    id: photo.id,
    title: photo.alt || "",
    alt: photo.alt || "",
    source: "Pexels",
    link: photo.url,
    original,
    thumbnail: photo?.src?.medium || photo?.src?.small || original,
    original_width: photo.width,
    original_height: photo.height,
    photographer: photo.photographer,
  };
};

const fetchPexelsImageSearch = async (query, resultCount) => {
  const runSearch = async () => {
    await wait(IMAGE_REQUEST_DELAY_MS);

    const url = `${PEXELS_API_URL}?query=${encodeURIComponent(query)}&per_page=${encodeURIComponent(
      resultCount
    )}&orientation=landscape`;
    const response = await fetch(url, {
      headers: {
        Authorization: PEXELS_API_KEY,
      },
    });
    const result = await response.json();

    if (!response.ok) {
      console.warn(`Pexels image search failed for "${query}":`, result?.error || response.statusText);
      return [];
    }

    if (result?.error) {
      console.warn(`Pexels image search failed for "${query}":`, result.error);
      return [];
    }

    return (result.photos || []).map(normalizePexelsPhoto).filter((photo) => photo.original).slice(0, resultCount);
  };

  const queuedSearch = imageRequestQueue.then(runSearch, runSearch);
  imageRequestQueue = queuedSearch.catch(() => {});
  return queuedSearch;
};

const createFilesystemImageIndex = () => ({
  version: IMAGE_CACHE_VERSION,
  provider: IMAGE_PROVIDER,
  places: {},
});

const readDirectoryEntries = async (directoryPath) => {
  try {
    return await fs.readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
};

const toTitleCase = (value = "") =>
  value
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const createStableFilePhotoId = (filename = "") => {
  const digest = crypto.createHash("md5").update(filename).digest("hex").slice(0, 12);
  return parseInt(digest, 16);
};

const parseCachedImageFile = (filename = "") => {
  const standardMatch = filename.match(/^(.*)-(\d+)\.(jpe?g|png|webp|gif)$/i);

  if (standardMatch) {
    return {
      subjectSlug: standardMatch[1],
      photoId: Number(standardMatch[2]),
      extension: standardMatch[3].toLowerCase().replace("jpeg", "jpg"),
    };
  }

  const manualMatch = filename.match(/^(.*)\.(jpe?g|png|webp|gif)$/i);

  if (!manualMatch) {
    return null;
  }

  return {
    subjectSlug: manualMatch[1],
    photoId: createStableFilePhotoId(filename),
    extension: manualMatch[2].toLowerCase().replace("jpeg", "jpg"),
  };
};

const buildFilesystemImageEntry = ({ place, kind, subjectSlug, photoId, relativePath }) => {
  const subject = toTitleCase(subjectSlug);
  const localImageUrl = `${IMAGE_ASSET_ROUTE}/${relativePath.replace(/\\/g, "/")}`;

  return {
    place,
    pexelsPhotoId: photoId,
    imageUrl: localImageUrl,
    localImageUrl,
    originalImageUrl: localImageUrl,
    thumbnailUrl: localImageUrl,
    photographer: "Local cache",
    pexelsUrl: localImageUrl,
    altText: subject || `${place} cached image`,
    subject: subject || `${place} cached image`,
    searchQuery: "local filesystem cache",
    cacheVersion: IMAGE_CACHE_VERSION,
    provider: "filesystem_cache",
    category: kind === "recommendations-attraction" ? "attraction" : kind === "recommendations-food" ? "food" : undefined,
    section: kind.startsWith("sections-") ? kind.replace("sections-", "") : undefined,
  };
};

const hydratePlaceImageCacheFromFilesystem = async (cache, place) => {
  const placeCache = getPlaceImageCache(cache, place);
  const placeDir = path.join(IMAGE_ASSET_DIR, slugifyPathSegment(place));
  const kindEntries = await readDirectoryEntries(placeDir);
  let changed = false;

  for (const kindEntry of kindEntries) {
    if (!kindEntry.isDirectory()) {
      continue;
    }

    const kind = kindEntry.name;
    if (!kind.startsWith("recommendations-") && !kind.startsWith("sections-")) {
      continue;
    }

    const targetDir = path.join(placeDir, kind);
    const fileEntries = (await readDirectoryEntries(targetDir))
      .filter((entry) => entry.isFile())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const fileEntry of fileEntries) {
      const parsed = parseCachedImageFile(fileEntry.name);

      if (!parsed) {
        continue;
      }

      const relativePath = path.join(slugifyPathSegment(place), kind, fileEntry.name);
      const entry = buildFilesystemImageEntry({
        place,
        kind,
        subjectSlug: parsed.subjectSlug,
        photoId: parsed.photoId,
        relativePath,
      });

      if (!entry) {
        continue;
      }

      if (kind.startsWith("recommendations-")) {
        const category = kind.replace("recommendations-", "");
        placeCache.recommendations[category] ||= {};
        const existingEntry = placeCache.recommendations[category][entry.subject];
        if (!existingEntry || existingEntry.localImageUrl !== entry.localImageUrl || existingEntry.provider !== entry.provider) {
          placeCache.recommendations[category][entry.subject] = entry;
          changed = true;
        }
      } else if (kind.startsWith("sections-")) {
        const section = kind.replace("sections-", "");
        placeCache.sections[section] ||= {};
        const existingEntry = placeCache.sections[section][entry.subject];
        if (!existingEntry || existingEntry.localImageUrl !== entry.localImageUrl || existingEntry.provider !== entry.provider) {
          placeCache.sections[section][entry.subject] = entry;
          changed = true;
        }
      }
    }
  }

  return changed;
};

const getPlaceImageCache = (cache, place) => {
  if (!cache.places[place]) {
    cache.places[place] = {
      recommendations: {
        attraction: {},
        food: {},
      },
      sections: {},
    };
  }

  cache.places[place].recommendations ||= { attraction: {}, food: {} };
  cache.places[place].recommendations.attraction ||= {};
  cache.places[place].recommendations.food ||= {};
  cache.places[place].sections ||= {};

  return cache.places[place];
};

const getCachedRecommendationImages = async (place) => {
  const imageIndex = createFilesystemImageIndex();
  await hydratePlaceImageCacheFromFilesystem(imageIndex, place);
  const placeCache = getPlaceImageCache(imageIndex, place);
  const attractionSubjects = getSectionSubjectCandidates(place, "attractions");
  const foodSubjects = getSectionSubjectCandidates(place, "food");

  const preferredAttractions = attractionSubjects
    .map((subject) => placeCache.recommendations.attraction[subject])
    .filter(Boolean);
  const fallbackAttractions = Object.values(placeCache.recommendations.attraction).filter(
    (item) => !preferredAttractions.some((preferred) => preferred.subject === item.subject)
  );
  const preferredFoods = foodSubjects.map((subject) => placeCache.recommendations.food[subject]).filter(Boolean);
  const fallbackFoods = Object.values(placeCache.recommendations.food).filter(
    (item) => !preferredFoods.some((preferred) => preferred.subject === item.subject)
  );

  return {
    attractions: preferredAttractions.concat(fallbackAttractions).slice(0, 2),
    foods: preferredFoods.concat(fallbackFoods).slice(0, 2),
  };
};

const getCachedDestinationSection = async (place, section) => {
  const imageIndex = createFilesystemImageIndex();
  await hydratePlaceImageCacheFromFilesystem(imageIndex, place);
  const placeCache = getPlaceImageCache(imageIndex, place);
  const targetCount = getDestinationSectionTargetCount(place, section);
  const sectionSubjects = getSectionSubjectCandidates(place, section).slice(0, targetCount * 2);
  const sectionCache = placeCache.sections[section] || {};
  const sectionItems = Object.values(sectionCache);
  const normalizedSectionCache = buildNormalizedSubjectMap(sectionItems);
  const preferredItems = sectionSubjects
    .map(
      (subject) =>
        normalizedSectionCache.get(normalizeCultureHeritageKey(subject)) ||
        sectionCache[subject] ||
        (section === "food" ? null : findLooseSubjectMatch(sectionItems, subject))
    )
    .filter(Boolean);
  const fallbackItems = Object.values(sectionCache).filter(
    (item) => !preferredItems.some((preferred) => preferred.subject === item.subject)
  );
  const uniqueItems = [];
  const seenImageKeys = new Set();

  for (const item of preferredItems.concat(fallbackItems)) {
    const imageKey = item.localImageUrl || item.imageUrl || item.originalImageUrl || item.subject;

    if (!imageKey || seenImageKeys.has(imageKey)) {
      continue;
    }

    seenImageKeys.add(imageKey);
    uniqueItems.push(item);

    if (uniqueItems.length >= targetCount) {
      break;
    }
  }

  return uniqueItems;
};

const fetchPexelsImages = async ({ place, category, subject, usedPhotoIds = [] }) => {
  if (!PEXELS_API_KEY) {
    throw new Error("PEXELS_API_KEY is missing in server/.env");
  }

  const usedPhotoIdSet = new Set(usedPhotoIds.map(String));
  const queryCandidates = getImageQueryCandidates({ place, category, subject });

  for (const selectedQuery of queryCandidates) {
    const results = await fetchPexelsImageSearch(selectedQuery, 30);
    const imageCandidates = selectImageCandidates(results, category, subject, usedPhotoIdSet);
    console.log(`[Pexels] ${category} "${subject}" query "${selectedQuery}" kept ${imageCandidates.length}/${results.length} candidates after filtering.`);

    for (const selectedImage of imageCandidates) {
      const imageId = getImageResultId(selectedImage);
      const localImageUrl = await downloadImageAsset({
        imageUrl: selectedImage.original,
        place,
        group: `recommendations-${category}`,
        subject,
        imageId,
      });

      if (!localImageUrl) {
        continue;
      }

      return {
        place,
        category,
        pexelsPhotoId: imageId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: selectedImage.original,
        thumbnailUrl: selectedImage.thumbnail || localImageUrl,
        photographer: selectedImage.photographer || "Pexels",
        pexelsUrl: selectedImage.link || selectedImage.original || localImageUrl,
        altText: selectedImage.title || subject,
        subject,
        searchQuery: selectedQuery,
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: IMAGE_PROVIDER,
      };
    }

    if (imageCandidates.length > 0) {
      console.log(`[Pexels] ${category} "${subject}" query "${selectedQuery}" passed filtering but no image could be downloaded.`);
    }
  }

  return null;
};

const fetchPexelsSearchCandidates = async (query, resultCount = 30) => {
  if (!PEXELS_API_KEY) {
    console.warn("[Pexels] PEXELS_API_KEY is missing in server/.env");
    return [];
  }

  console.log(`[Pexels] Searching images for: ${query}`);
  const images = await fetchPexelsImageSearch(query, resultCount);
  console.log(`[Pexels] Received ${images.length} image candidates for: ${query}`);
  return images;
};

const buildFoodStreetImageQueries = (place, subject) => [
  `${subject} ${place} night market`,
  `${subject} ${place} street food`,
  `${subject} ${place} hawker centre`,
  `${subject} ${place} food street`,
];

const isRelevantFoodStreetImageResult = (candidate = {}, place = "", subject = "") => {
  const haystack = [candidate.title, candidate.alt, candidate.source, candidate.link].filter(Boolean).join(" ").toLowerCase();
  const subjectTokens = normalizeFoodStreetKey(subject).split(" ").filter((token) => token.length > 2);
  const placeTokens = normalizeFoodStreetKey(place).split(" ").filter((token) => token.length > 2);
  const matchingSubjectTokens = subjectTokens.filter((token) => haystack.includes(token)).length;
  const matchingPlaceTokens = placeTokens.filter((token) => haystack.includes(token)).length;
  const text = `${candidate.title || ""} ${candidate.alt || ""}`.toLowerCase();

  if (!candidate.original || isBlockedImageResult(candidate)) {
    return false;
  }

  if (text.includes("map") || text.includes("menu") || text.includes("logo")) {
    return false;
  }

  return matchingSubjectTokens >= 1 || (matchingSubjectTokens >= 1 && matchingPlaceTokens >= 1);
};

const fetchFoodStreetRecommendationImage = async ({ place, subject, usedPhotoIds = [] }) => {
  const usedPhotoIdSet = new Set(usedPhotoIds.map(String));
  const queryCandidates = buildFoodStreetImageQueries(place, subject);

  for (const selectedQuery of queryCandidates) {
    const results = await fetchPexelsSearchCandidates(selectedQuery);
    const imageCandidates = results
      .filter((candidate) => {
        const imageId = getImageResultId(candidate);
        return !usedPhotoIdSet.has(String(imageId)) && isRelevantFoodStreetImageResult(candidate, place, subject);
      })
      .sort((a, b) => getImageQualityScore(b) - getImageQualityScore(a));
    console.log(`[Pexels] food street "${subject}" query "${selectedQuery}" kept ${imageCandidates.length}/${results.length} candidates after filtering.`);

    for (const selectedImage of imageCandidates) {
      const imageId = getImageResultId(selectedImage);
      console.log(`[Pexels] Downloading food street image for "${subject}" (${place})...`);
      const localImageUrl = await downloadImageAsset({
        imageUrl: selectedImage.original,
        place,
        group: "food-street-recommendations",
        subject,
        imageId,
      });

      if (!localImageUrl) {
        continue;
      }

      console.log(`[Pexels] Saved food street image for "${subject}" -> ${localImageUrl}`);
      return {
        place,
        subject,
        pexelsPhotoId: imageId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: selectedImage.original,
        thumbnailUrl: selectedImage.thumbnail || localImageUrl,
        photographer: selectedImage.photographer || "Pexels",
        pexelsUrl: selectedImage.link || selectedImage.original || localImageUrl,
        altText: selectedImage.title || subject,
        searchQuery: selectedQuery,
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: IMAGE_PROVIDER,
      };
    }

    if (imageCandidates.length > 0) {
      console.log(`[Pexels] food street "${subject}" query "${selectedQuery}" passed filtering but no image could be downloaded.`);
    }
  }

  return null;
};

const readCachedFoodStreetImages = async (place) => {
  const directory = path.join(IMAGE_ASSET_DIR, slugifyPathSegment(place), "food-street-recommendations");
  const fileEntries = (await readDirectoryEntries(directory)).filter((entry) => entry.isFile()).sort((a, b) => a.name.localeCompare(b.name));

  return fileEntries
    .map((entry) => {
      const parsed = parseCachedImageFile(entry.name);

      if (!parsed) {
        return null;
      }

      const relativePath = path.join(slugifyPathSegment(place), "food-street-recommendations", entry.name);
      const localImageUrl = `${IMAGE_ASSET_ROUTE}/${relativePath.replace(/\\/g, "/")}`;
      const subject = toTitleCase(parsed.subjectSlug);

      return {
        place,
        subject,
        pexelsPhotoId: parsed.photoId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: localImageUrl,
        thumbnailUrl: localImageUrl,
        photographer: "Local cache",
        pexelsUrl: localImageUrl,
        altText: subject,
        searchQuery: "local filesystem cache",
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: "filesystem_cache",
      };
    })
    .filter(Boolean);
};

const buildFoodStreetRecommendations = (place, items, images, fallbackImages = []) => {
  const imagesBySubject = new Map(images.map((image) => [normalizeFoodStreetKey(image.subject), image]));
  const unusedImages = [...images];
  const unusedFallbackImages = [...fallbackImages];
  const usedImageKeys = new Set();

  const consumeImage = (matchedImage) => {
    const imageKey = matchedImage.localImageUrl || matchedImage.imageUrl || matchedImage.originalImageUrl || matchedImage.subject;

    if (usedImageKeys.has(imageKey)) {
      return null;
    }

    const imageIndex = unusedImages.findIndex((candidate) => candidate.localImageUrl === matchedImage.localImageUrl);

    if (imageIndex >= 0) {
      unusedImages.splice(imageIndex, 1);
    }

    usedImageKeys.add(imageKey);
    return matchedImage;
  };

  const takeFallbackImage = () => {
    while (unusedFallbackImages.length) {
      const candidate = unusedFallbackImages.shift();
      const imageKey = candidate?.localImageUrl || candidate?.imageUrl || candidate?.originalImageUrl || candidate?.subject;

      if (!imageKey || usedImageKeys.has(imageKey)) {
        continue;
      }

      usedImageKeys.add(imageKey);
      return candidate;
    }

    return null;
  };

  return items
    .map((item) => {
      const exactMatch = imagesBySubject.get(normalizeFoodStreetKey(item.subject));
      const directImage = exactMatch ? consumeImage(exactMatch) : unusedImages.length ? consumeImage(unusedImages.shift()) : null;
      const image = directImage || takeFallbackImage();

      return {
        ...(image || {}),
        place,
        subject: item.subject,
        displayName: item.displayName,
        description: item.description,
        metadataSource: item.metadataSource,
        metadataVersion: item.metadataVersion,
        displayOrder: item.displayOrder,
        hasPlaceholderImage: !image,
      };
    })
    .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
};

const ensureFoodStreetRecommendationImages = async (place, recommendationItems, fallbackImages = []) => {
  const existingImages = await readCachedFoodStreetImages(place);
  const usedPhotoIds = existingImages.map((item) => item.pexelsPhotoId);
  const existingSubjects = new Set(existingImages.map((item) => normalizeFoodStreetKey(item.subject)));

  for (const item of recommendationItems) {
    if (existingSubjects.has(normalizeFoodStreetKey(item.subject))) {
      continue;
    }

    const image = await fetchFoodStreetRecommendationImage({
      place,
      subject: item.subject,
      usedPhotoIds,
    });

    if (image) {
      usedPhotoIds.push(image.pexelsPhotoId);
      existingImages.push(image);
      existingSubjects.add(normalizeFoodStreetKey(item.subject));
    }
  }

  return buildFoodStreetRecommendations(place, recommendationItems, existingImages, fallbackImages);
};

const ensureHomeRecommendations = async (place) => {
  const imageIndex = createFilesystemImageIndex();
  await hydratePlaceImageCacheFromFilesystem(imageIndex, place);
  const placeCache = getPlaceImageCache(imageIndex, place);
  const subjects = {
    attraction: getSubjectsForSection(place, "attractions"),
    food: getSubjectsForSection(place, "food"),
  };
  const existing = {
    attractions: Object.values(placeCache.recommendations.attraction).slice(0, 2),
    foods: Object.values(placeCache.recommendations.food).slice(0, 2),
  };
  const usedPhotoIds = existing.attractions.concat(existing.foods).map((item) => item.pexelsPhotoId);

  for (const [category, categorySubjects] of Object.entries(subjects)) {
    const targetCount = 2;

    for (const subject of categorySubjects) {
      const savedCount = Object.values(placeCache.recommendations[category]).length;

      if (savedCount >= targetCount) {
        break;
      }

      const alreadySaved = placeCache.recommendations[category][subject];

      if (alreadySaved) {
        continue;
      }

      const image = await fetchPexelsImages({
        place,
        category,
        subject,
        usedPhotoIds,
      });

      if (!image) {
        continue;
      }

      usedPhotoIds.push(image.pexelsPhotoId);
      placeCache.recommendations[category][subject] = image;
    }
  }

  const refreshed = await getCachedRecommendationImages(place);

  return {
    attractions: refreshed.attractions.slice(0, 2),
    foods: refreshed.foods.slice(0, 2),
  };
};

const DESTINATION_SECTION_RULES = {
  hero: {
    querySuffix: "beautiful skyline travel photography",
    targetCount: 1,
  },
  attractions: {
    querySuffix: "beautiful tourist attraction landmark travel photography",
    targetCount: 6,
  },
  food: {
    querySuffix: "beautiful local food street food travel photography",
    targetCount: 10,
  },
  culture: {
    querySuffix: "beautiful culture heritage museum travel photography",
    targetCount: 4,
  },
  transport: {
    querySuffix: "beautiful public transport hotel travel city",
    targetCount: 6,
  },
  travel: {
    querySuffix: "beautiful destination scenic travel guide",
    targetCount: 6,
  },
};

const getDestinationSectionTargetCount = (place, section) => {
  const baseTargetCount = DESTINATION_SECTION_RULES[section]?.targetCount || 1;

  if (section !== "attractions") {
    return baseTargetCount;
  }

  return Math.max(baseTargetCount, getSectionSubjectCandidates(place, section).length || 0);
};

const fetchPexelsSectionImages = async ({ place, section, subject, usedPhotoIds = [] }) => {
  const rule = DESTINATION_SECTION_RULES[section];

  if (!rule) {
    throw new Error(`Unsupported destination section: ${section}`);
  }

  if (!PEXELS_API_KEY) {
    throw new Error("PEXELS_API_KEY is missing in server/.env");
  }

  const usedPhotoIdSet = new Set(usedPhotoIds.map(String));
  const queryCandidates = getImageQueryCandidates({
    place,
    section,
    subject: subject || `${place} ${section}`,
  });

  for (const selectedQuery of queryCandidates) {
    const results = await fetchPexelsImageSearch(selectedQuery, 30);
    const imageCandidates = selectImageCandidates(results, section, subject || `${place} ${section}`, usedPhotoIdSet);

    for (const selectedImage of imageCandidates) {
      const imageId = getImageResultId(selectedImage);
      const localImageUrl = await downloadImageAsset({
        imageUrl: selectedImage.original,
        place,
        group: `sections-${section}`,
        subject: subject || `${place} ${section}`,
        imageId,
      });

      if (!localImageUrl) {
        continue;
      }

      return {
        place,
        section,
        pexelsPhotoId: imageId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: selectedImage.original,
        thumbnailUrl: selectedImage.thumbnail || localImageUrl,
        photographer: selectedImage.photographer || "Pexels",
        pexelsUrl: selectedImage.link || selectedImage.original || localImageUrl,
        altText: selectedImage.title || subject || `${place} ${section}`,
        subject: subject || `${place} ${section}`,
        searchQuery: selectedQuery,
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: IMAGE_PROVIDER,
      };
    }
  }

  return null;
};

const isRelevantCultureImageResult = (candidate = {}, place = "", subject = "") => {
  const haystack = [candidate.title, candidate.alt, candidate.source, candidate.link, candidate.original]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const subjectTokens = tokenizeSearchText(subject);
  const matchedSubjectTokens = subjectTokens.filter((token) => haystack.includes(token)).length;
  const hasCultureSignal = ["museum", "heritage", "historic", "history", "memorial", "monument", "landmark", "cemetery"].some((keyword) =>
    haystack.includes(keyword)
  );

  if (!candidate.original || isBlockedImageResult(candidate)) {
    return false;
  }

  if (haystack.includes("map") || haystack.includes("logo") || haystack.includes("poster") || haystack.includes("ticket")) {
    return false;
  }

  if (matchedSubjectTokens >= Math.min(1, Math.max(1, subjectTokens.length - 1))) {
    return true;
  }

  return (haystack.includes(place.toLowerCase()) || hasCultureSignal) && matchedSubjectTokens >= 1;
};

const buildCultureImageQueries = (place, subject) => [
  `${subject} ${place}`,
  `${subject} heritage ${place}`,
  `${subject} historic site ${place}`,
];

const fetchCultureSectionImage = async ({ place, subject, usedPhotoIds = [] }) => {
  const usedPhotoIdSet = new Set(usedPhotoIds.map(String));
  const queryCandidates = buildCultureImageQueries(place, subject);

  for (const selectedQuery of queryCandidates) {
    const results = await fetchPexelsSearchCandidates(selectedQuery);
    const imageCandidates = results
      .filter((candidate) => {
        const imageId = getImageResultId(candidate);
        return !usedPhotoIdSet.has(String(imageId)) && isRelevantCultureImageResult(candidate, place, subject);
      })
      .sort((a, b) => getImageQualityScore(b) - getImageQualityScore(a));
    console.log(`[Pexels] culture "${subject}" query "${selectedQuery}" kept ${imageCandidates.length}/${results.length} candidates after filtering.`);

    for (const selectedImage of imageCandidates) {
      const imageId = getImageResultId(selectedImage);
      const localImageUrl = await downloadImageAsset({
        imageUrl: selectedImage.original,
        place,
        group: "sections-culture",
        subject,
        imageId,
      });

      if (!localImageUrl) {
        continue;
      }

      return {
        place,
        section: "culture",
        pexelsPhotoId: imageId,
        imageUrl: localImageUrl,
        localImageUrl,
        originalImageUrl: selectedImage.original,
        thumbnailUrl: selectedImage.thumbnail || localImageUrl,
        photographer: selectedImage.photographer || "Pexels",
        pexelsUrl: selectedImage.link || selectedImage.original || localImageUrl,
        altText: selectedImage.title || subject,
        subject,
        searchQuery: selectedQuery,
        cacheVersion: IMAGE_CACHE_VERSION,
        provider: IMAGE_PROVIDER,
      };
    }

    if (imageCandidates.length > 0) {
      console.log(`[Pexels] culture "${subject}" query "${selectedQuery}" passed filtering but no image could be downloaded.`);
    }
  }

  return null;
};

const ensureDestinationSection = async (place, section) => {
  const imageIndex = createFilesystemImageIndex();
  await hydratePlaceImageCacheFromFilesystem(imageIndex, place);
  const placeCache = getPlaceImageCache(imageIndex, place);
  placeCache.sections[section] ||= {};
  const sectionCache = placeCache.sections[section];
  const targetCount = getDestinationSectionTargetCount(place, section);
  const cooldownKey = getSectionCooldownKey(place, section);
  const cooldownUntil = sectionImageCooldowns.get(cooldownKey) || 0;
  const now = Date.now();
  const sectionSubjects =
    getSectionSubjectCandidates(place, section).slice(0, targetCount * 2) ||
    Array.from({ length: targetCount * 2 }, (_, index) => `${place} ${section} ${index + 1}`);
  const currentItems = Object.values(sectionCache).slice(0, targetCount);
  const usedPhotoIds = currentItems.map((item) => item.pexelsPhotoId);
  const allSectionItems = Object.values(sectionCache);
  const normalizedSectionCache = buildNormalizedSubjectMap(allSectionItems);

  if (currentItems.length >= targetCount) {
    sectionImageCooldowns.delete(cooldownKey);
    return getCachedDestinationSection(place, section);
  }

  if (cooldownUntil > now) {
    return getCachedDestinationSection(place, section);
  }

  if (currentItems.length < targetCount) {
    console.log(
      `[Pexels] ${place} ${section} has ${currentItems.length}/${targetCount} cached images. Searching for ${targetCount - currentItems.length} more...`
    );
  }

  const initialCount = Object.values(sectionCache).length;

  for (const subject of sectionSubjects) {
    const savedCount = Object.values(sectionCache).length;

    if (savedCount >= targetCount) {
      break;
    }

    const alreadySaved =
      normalizedSectionCache.get(normalizeCultureHeritageKey(subject)) ||
      sectionCache[subject] ||
      (section === "food" ? null : findLooseSubjectMatch(allSectionItems, subject));

    if (alreadySaved) {
      continue;
    }

    const item =
      section === "culture"
        ? await fetchCultureSectionImage({
            place,
            subject,
            usedPhotoIds,
          })
        : await fetchPexelsSectionImages({
            place,
            section,
            subject,
            usedPhotoIds,
          });

    if (!item) {
      continue;
    }

    usedPhotoIds.push(item.pexelsPhotoId);
    sectionCache[subject] = item;
    allSectionItems.push(item);
  }

  const finalCount = Object.values(sectionCache).length;

  if (finalCount <= initialCount && finalCount < targetCount) {
    sectionImageCooldowns.set(cooldownKey, Date.now() + SECTION_IMAGE_COOLDOWN_MS);
  } else {
    sectionImageCooldowns.delete(cooldownKey);
  }

  return getCachedDestinationSection(place, section);
};

const ensureDestinationContent = async (place) => {
  const sectionKeys = ["hero", "attractions", "food", "culture"];
  const sectionResults = {};

  for (const sectionKey of sectionKeys) {
    sectionResults[sectionKey] = await ensureDestinationSection(place, sectionKey);
  }

  const culture = await buildCultureHeritageSection(place, sectionResults.culture || []);
  const cultureActivityItems = await ensureCultureActivityEntries(place);
  const cultureActivities = await ensureCultureActivityImages(place, cultureActivityItems);

  return {
    hero: sectionResults.hero[0] || null,
    sections: {
      attractions: sectionResults.attractions,
      food: sectionResults.food,
      culture,
      transport: [],
      travel: [],
    },
    cultureActivities,
    cultureActivitiesIntro: getCultureActivitiesIntro(place),
  };
};

const fetchGeminiTravelPlan = async ({ place, startDate, endDate, durationLabel }) => {
  const tripLength = getTripLengthFromDateRange(startDate, endDate);

  if (!tripLength) {
    throw new Error("Invalid travel date range.");
  }

  if (!GEMINI_API_KEY) {
    setGeminiStatus({ working: false, error: "missing_api_key" });
    return buildFallbackTravelPlan(place, tripLength);
  }

  const prompt = [
    `You are creating a fun but practical travel itinerary for ${place}.`,
    `Trip dates: ${startDate} to ${endDate}.`,
    `Trip length: ${durationLabel || tripLength.label}.`,
    `Return JSON only as one object with keys: durationLabel, overview, hotelSuggestion, days.`,
    `hotelSuggestion must be an object with keys: name, area, nightlyBudget, reason.`,
    `days must be an array with exactly ${tripLength.days} objects.`,
    `Each day object must include: dayNumber, label, title, area, theme, items.`,
    `label should be like "Day 1".`,
    `items must be an array with 5 or 6 itinerary entries.`,
    `Each itinerary entry must include: time, title, description.`,
    `Use realistic traveler-friendly times like "8:00 AM" or "7:30 PM".`,
    `Include breakfast, sightseeing, lunch, afternoon activity, dinner, and optional evening activity where suitable.`,
    `Keep descriptions concise, specific, and appealing for first-time travelers.`,
    `Do not use markdown. Do not add any text outside the JSON object.`,
  ].join("\n");

  console.log(
    `[Gemini][Travel Plan] Starting generation for "${place}" (${startDate} -> ${endDate}, ${durationLabel || tripLength.label}).`
  );
  console.log(`[Gemini][Travel Plan] Model: ${GEMINI_MODEL}`);
  console.log(`[Gemini][Travel Plan] Prompt preview:\n${prompt.slice(0, 1200)}${prompt.length > 1200 ? "\n...[truncated]" : ""}`);

  const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      generationConfig: {
        responseMimeType: "application/json",
      },
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = result?.error?.message || response.statusText;
    setGeminiStatus({ working: false, error: errorMessage });
    console.warn(`[Gemini] Travel plan generation failed for "${place}":`, errorMessage);
    console.warn(`[Gemini][Travel Plan] Falling back to local itinerary for "${place}".`);
    return buildFallbackTravelPlan(place, tripLength);
  }

  const responseText = parseGeminiTextResponse(result);

  console.log(
    `[Gemini][Travel Plan] Raw response preview for "${place}":\n${responseText.slice(0, 1600)}${responseText.length > 1600 ? "\n...[truncated]" : ""}`
  );

  if (!responseText) {
    setGeminiStatus({ working: false, error: "empty_response" });
    console.warn(`[Gemini][Travel Plan] Empty Gemini response. Falling back to local itinerary for "${place}".`);
    return buildFallbackTravelPlan(place, tripLength);
  }

  const parsed = parseJsonObjectFromGeminiText(responseText);

  if (!parsed) {
    setGeminiStatus({ working: false, error: "invalid_json_shape" });
    console.warn(`[Gemini] Travel plan JSON parse failed for "${place}".`);
    console.warn(`[Gemini][Travel Plan] Invalid JSON shape. Falling back to local itinerary for "${place}".`);
    return buildFallbackTravelPlan(place, tripLength);
  }

  setGeminiStatus({ working: true });
  const sanitizedPlan = sanitizeTravelPlanPayload(parsed, place, tripLength);
  console.log(
    `[Gemini][Travel Plan] Completed for "${place}". Days: ${sanitizedPlan.days.length}. Hotel: ${sanitizedPlan.hotelSuggestion?.name || "n/a"}.`
  );
  console.log(
    `[Gemini][Travel Plan] Day titles:`,
    sanitizedPlan.days.map((day) => ({
      dayNumber: day.dayNumber,
      label: day.label,
      title: day.title,
      itemCount: Array.isArray(day.items) ? day.items.length : 0,
    }))
  );
  return sanitizedPlan;
};

app.get("/", (req, res) => {
  res.send("Backend is running");
});

app.get("/api/image-proxy", async (req, res) => {
  try {
    const imageUrl = String(req.query.url || "");
    const parsedUrl = new URL(imageUrl);

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return res.status(400).send("Unsupported image URL");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const imageResponse = await fetch(parsedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
    });
    clearTimeout(timeout);

    if (!imageResponse.ok) {
      return res.status(imageResponse.status).send("Unable to load image");
    }

    const contentType = imageResponse.headers.get("content-type") || "image/jpeg";
    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(imageBuffer);
  } catch {
    return res.status(502).send("Unable to proxy image");
  }
});

app.post("/api/auth/signup/send-otp", requireDatabaseConnection, authRateLimiter, validateBody(signupSendOtpSchema), async (req, res) => {
  try {
    const validatedSignup = await validateSignupPayload(req.body);
    const existingOtp = await SignupOtp.findOne({ email: validatedSignup.email });
    const now = Date.now();

    if (existingOtp?.lastSentAt && now - existingOtp.lastSentAt.getTime() < SIGNUP_OTP_RESEND_SECONDS * 1000) {
      const waitSeconds = Math.ceil(
        (SIGNUP_OTP_RESEND_SECONDS * 1000 - (now - existingOtp.lastSentAt.getTime())) / 1000
      );
      return res.status(429).json({ message: `Please wait ${waitSeconds}s before requesting another OTP.` });
    }

    const otpCode = generateSignupOtpCode();
    const passwordFields = await hashPasswordSecure(validatedSignup.password);
    const otpFields = hashSignupOtp(otpCode);
    const expiresAt = new Date(now + SIGNUP_OTP_EXPIRY_MINUTES * 60 * 1000);

    await SignupOtp.findOneAndUpdate(
      { email: validatedSignup.email },
      {
        email: validatedSignup.email,
        username: validatedSignup.username,
        phoneNumber: validatedSignup.phoneNumber,
        passwordHash: passwordFields.passwordHash,
        passwordSalt: passwordFields.passwordSalt,
        passwordHashType: passwordFields.passwordHashType,
        otpHash: otpFields.otpHash,
        otpSalt: otpFields.otpSalt,
        attempts: 0,
        lastSentAt: new Date(now),
        expiresAt,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await sendSignupOtpEmail({
      email: validatedSignup.email,
      username: validatedSignup.username,
      otpCode,
    });

    res.json({
      message: "OTP sent to your email.",
      expiresInMinutes: SIGNUP_OTP_EXPIRY_MINUTES,
    });
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to send OTP" });
  }
});

app.post(["/api/auth/signup", "/api/auth/register"], requireDatabaseConnection, authRateLimiter, validateBody(signupVerifySchema), async (req, res) => {
  try {
    const { otp } = req.body;
    const validatedSignup = await validateSignupPayload(req.body);
    const otpRecord = await SignupOtp.findOne({ email: validatedSignup.email });

    if (!otpRecord) {
      return res.status(400).json({ message: "Please request an OTP before signing up." });
    }

    if (otpRecord.expiresAt.getTime() < Date.now()) {
      await SignupOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: "OTP has expired. Please request a new one." });
    }

    if (otpRecord.attempts >= SIGNUP_OTP_MAX_ATTEMPTS) {
      await SignupOtp.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({ message: "Too many invalid OTP attempts. Please request a new OTP." });
    }

    let passwordMatchesStoredOtp = false;

    if (otpRecord.passwordHashType === "bcrypt" || otpRecord.passwordSalt === "bcrypt") {
      passwordMatchesStoredOtp = await comparePasswordSecure(validatedSignup.password, otpRecord);
    } else {
      passwordMatchesStoredOtp =
        otpRecord.passwordHash === hashPasswordLegacy(validatedSignup.password, otpRecord.passwordSalt).passwordHash;
    }

    if (
      otpRecord.username !== validatedSignup.username ||
      otpRecord.phoneNumber !== validatedSignup.phoneNumber ||
      !passwordMatchesStoredOtp
    ) {
      return res.status(400).json({ message: "Sign up details changed after OTP was sent. Please request a new OTP." });
    }

    if (!otp || !verifySignupOtp(String(otp).trim(), otpRecord)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: "Invalid OTP. Please check the code sent to your email." });
    }

    const user = await User.create({
      username: validatedSignup.username,
      displayName: validatedSignup.username,
      email: validatedSignup.email,
      phoneNumber: validatedSignup.phoneNumber,
      passwordHash: otpRecord.passwordHash,
      passwordSalt: otpRecord.passwordSalt,
      passwordHashType: otpRecord.passwordHashType || "bcrypt",
    });

    await SignupOtp.deleteOne({ _id: otpRecord._id });

    res.status(201).json(issueAuthResponse(user, "Sign up successful"));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.post("/api/auth/login", requireDatabaseConnection, authRateLimiter, validateBody(loginSchema), async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({
      $or: [{ username: username.trim() }, { email: username.trim().toLowerCase() }],
    });

    if (!user || !(await isPasswordMatch(password, user))) {
      return res.status(401).json({ message: "Invalid username or password" });
    }

    res.json(issueAuthResponse(user, "Login successful"));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post("/api/auth/google", requireDatabaseConnection, authRateLimiter, validateBody(googleLoginSchema), async (req, res) => {
  try {
    const { accessToken } = req.body;

    if (!accessToken) {
      return res.status(400).json({ message: "Google access token is required" });
    }

    const tokenResponse = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    const tokenInfo = await tokenResponse.json();

    if (!tokenResponse.ok || tokenInfo.aud !== GOOGLE_CLIENT_ID) {
      return res.status(401).json({ message: "Invalid Google login token" });
    }

    const userInfoResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const googleUser = await userInfoResponse.json();

    if (!userInfoResponse.ok || !googleUser.email) {
      return res.status(401).json({ message: "Unable to get Google user profile" });
    }

    let user = await User.findOne({
      $or: [{ googleId: googleUser.sub }, { email: googleUser.email.toLowerCase() }],
    });

    if (user) {
      user.googleId = user.googleId || googleUser.sub;
      user.authProvider = user.authProvider || "google";
      user.avatarUrl = googleUser.picture || user.avatarUrl;
      user.displayName = googleUser.name || user.displayName || user.username;
      await user.save();
    } else {
      user = await User.create({
        username: await createUniqueUsername(googleUser.name, googleUser.email),
        displayName: googleUser.name,
        email: googleUser.email,
        googleId: googleUser.sub,
        authProvider: "google",
        avatarUrl: googleUser.picture,
      });
    }

    res.json(issueAuthResponse(user, "Google login successful"));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/auth/me", requireDatabaseConnection, requireAuth, async (req, res) => {
  res.json({
    user: sanitizeUser(req.authUser),
    authMethod: req.authMethod,
  });
});

app.patch("/api/auth/profile", requireDatabaseConnection, requireAuth, validateBody(profileUpdateSchema), async (req, res) => {
  try {
    const user = req.authUser;
    const nextUsername = req.body?.username !== undefined ? String(req.body.username).trim() : undefined;
    const nextPhoneNumber = req.body?.phoneNumber !== undefined ? String(req.body.phoneNumber).trim() : undefined;

    if (nextUsername !== undefined) {
      if (!nextUsername) {
        return res.status(400).json({ message: "Username cannot be empty." });
      }

      const existingUser = await User.findOne({
        username: nextUsername,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        return res.status(400).json({ message: "Username already exists." });
      }

      user.username = nextUsername;
      user.displayName = nextUsername;
    }

    if (nextPhoneNumber !== undefined) {
      user.phoneNumber = nextPhoneNumber;
    }

    await user.save();

    res.json({
      message: "Profile updated successfully.",
      user: sanitizeUser(user),
    });
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to update profile." });
  }
});

app.post("/api/auth/profile/password/send-otp", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const existingOtp = await AccountChangeOtp.findOne({ userId: user._id });
    const now = Date.now();

    if (existingOtp?.lastSentAt && now - existingOtp.lastSentAt.getTime() < SIGNUP_OTP_RESEND_SECONDS * 1000) {
      const waitSeconds = Math.ceil(
        (SIGNUP_OTP_RESEND_SECONDS * 1000 - (now - existingOtp.lastSentAt.getTime())) / 1000
      );
      return res.status(429).json({ message: `Please wait ${waitSeconds}s before requesting another OTP.` });
    }

    const otpCode = generateSignupOtpCode();
    const otpFields = hashSignupOtp(otpCode);
    const expiresAt = new Date(now + SIGNUP_OTP_EXPIRY_MINUTES * 60 * 1000);

    await AccountChangeOtp.findOneAndUpdate(
      { userId: user._id },
      {
        userId: user._id,
        email: user.email,
        otpHash: otpFields.otpHash,
        otpSalt: otpFields.otpSalt,
        attempts: 0,
        lastSentAt: new Date(now),
        expiresAt,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await sendPasswordChangeOtpEmail({
      email: user.email,
      username: user.displayName || user.username,
      otpCode,
    });

    res.json({
      message: "OTP sent to your email.",
      expiresInMinutes: SIGNUP_OTP_EXPIRY_MINUTES,
    });
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to send password change OTP." });
  }
});

app.patch("/api/auth/profile/password", requireDatabaseConnection, requireAuth, validateBody(passwordChangeSchema), async (req, res) => {
  try {
    const user = req.authUser;
    const { otp, newPassword } = req.body;

    const otpRecord = await AccountChangeOtp.findOne({ userId: user._id });

    if (!otpRecord) {
      return res.status(400).json({ message: "Please request an OTP before changing your password." });
    }

    if (otpRecord.expiresAt.getTime() < Date.now()) {
      await AccountChangeOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: "OTP has expired. Please request a new one." });
    }

    if (otpRecord.attempts >= SIGNUP_OTP_MAX_ATTEMPTS) {
      await AccountChangeOtp.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({ message: "Too many invalid OTP attempts. Please request a new OTP." });
    }

    if (!verifySignupOtp(String(otp).trim(), otpRecord)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: "Invalid OTP. Please check the code sent to your email." });
    }

    const passwordFields = await hashPasswordSecure(newPassword);
    user.passwordHash = passwordFields.passwordHash;
    user.passwordSalt = passwordFields.passwordSalt;
    user.passwordHashType = passwordFields.passwordHashType;
    user.authProvider = user.authProvider || "local";
    await user.save();
    await AccountChangeOtp.deleteOne({ _id: otpRecord._id });

    res.json({
      message: "Password updated successfully.",
      user: sanitizeUser(user),
    });
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to update password." });
  }
});

const PROBLEM_REPORT_CATEGORIES = [
  "Login or authentication issue",
  "Weather information not loading",
  "Map or location service issue",
  "Trip saving problem",
  "Account management issue",
  "Slow system performance",
  "API connection problem",
  "Incorrect travel information",
  "Bug or technical error",
  "Other",
];

app.post("/api/support/report-problem", validateBody(reportProblemSchema), async (req, res) => {
  try {
    const { category, otherCategory, description, contactEmail, attachment } = req.body;

    if (category === "Other" && !otherCategory) {
      return res.status(400).json({ message: "Please describe your issue under Other." });
    }

    if (!PROBLEM_REPORT_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Please select a valid problem category." });
    }

    if (attachment?.contentBase64) {
      const buffer = Buffer.from(String(attachment.contentBase64), "base64");

      if (!buffer.length || buffer.length > REPORT_ATTACHMENT_MAX_BYTES) {
        return res.status(400).json({ message: "Attachment must be smaller than 5 MB." });
      }
    }

    await sendProblemReportEmail({
      category,
      otherCategory,
      description,
      contactEmail: normalizeEmail(contactEmail),
      attachment: attachment?.contentBase64
        ? {
            filename: attachment.filename,
            mimeType: attachment.mimeType,
            contentBase64: attachment.contentBase64,
          }
        : null,
    });

    res.json({
      message: "Your problem report has been submitted. Our team will review it within 3 to 5 business days.",
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to submit problem report." });
  }
});

app.post("/api/trips", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const trip = await Trip.create({
      userId: req.authUser._id,
      destination: req.body.destination,
      notes: req.body.notes,
      preferences: req.body.preferences,
      visitedDate: req.body.visitedDate,
    });
    res.status(201).json(trip);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.get("/api/trips", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const trips = await Trip.find({ userId: req.authUser._id }).sort({ createdAt: -1 });
    res.json(trips);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/trips/:id", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const trip = await Trip.findOne({
      _id: req.params.id,
      userId: req.authUser._id,
    });

    if (!trip) {
      return res.status(404).json({ message: "Trip not found" });
    }

    res.json(trip);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/home/recommendations", requireDatabaseConnection, async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");

    if (!place) {
      return res.status(400).json({ message: "place query is required" });
    }

    const { attractions, foods } = await getCachedRecommendationImages(place);
    void runImageRefreshOnce(`home:${place}`, () => ensureHomeRecommendations(place)).catch((error) => {
      console.warn(`Home recommendation refresh failed for "${place}":`, error.message);
    });
    const images = [...attractions, ...foods].slice(0, 4);

    res.json({
      place,
      attractions,
      foods,
      images,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/ai/status", (req, res) => {
  res.json({
    provider: "gemini",
    configured: geminiStatus.configured,
    model: geminiStatus.model,
    working: geminiStatus.working,
    lastCheckedAt: geminiStatus.lastCheckedAt,
    lastError: geminiStatus.lastError,
  });
});

app.get("/api/destination/content", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");

    if (!place) {
      return res.status(400).json({ message: "place query is required" });
    }

    const hero = (await getCachedDestinationSection(place, "hero"))[0] || null;
    const attractions = await getCachedDestinationSection(place, "attractions");
    let foodImages = await getCachedDestinationSection(place, "food");

    if (foodImages.length < DESTINATION_SECTION_RULES.food.targetCount) {
      foodImages = await ensureDestinationSection(place, "food");
    }

    const foodGuideItems = await ensureFoodGuideEntries(place);
    const food = buildFoodGuideSection(place, foodImages, foodGuideItems);
    const cultureImages = await getCachedDestinationSection(place, "culture");
    const culture = await buildCultureHeritageSection(place, cultureImages);
    const foodStreetItems = await ensureFoodStreetRecommendations(place);
    const foodStreets = await ensureFoodStreetRecommendationImages(place, foodStreetItems, foodImages);
    const cultureActivityItems = await ensureCultureActivityEntries(place);
    const cultureActivities = await ensureCultureActivityImages(place, cultureActivityItems);
    void runImageRefreshOnce(`destination:${place}:content`, () => ensureDestinationContent(place)).catch((error) => {
      console.warn(`Destination refresh failed for "${place}":`, error.message);
    });

    res.json({
      place,
      hero,
      sections: {
        attractions,
        food,
        foodStreets,
        culture,
        transport: [],
        travel: [],
      },
      cultureActivities,
      cultureActivitiesIntro: getCultureActivitiesIntro(place),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/destination/section", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");
    const section = normalizePlace(req.query.section || "");

    if (!place || !section) {
      return res.status(400).json({ message: "place and section queries are required" });
    }

    if (!DESTINATION_SECTION_RULES[section] || section === "hero" || section === "transport" || section === "travel") {
      return res.status(400).json({ message: "Unsupported destination section" });
    }

    let baseImages = await getCachedDestinationSection(place, section);

    if (section === "food" && baseImages.length < DESTINATION_SECTION_RULES.food.targetCount) {
      baseImages = await ensureDestinationSection(place, section);
    }

    const images =
      section === "food"
        ? buildFoodGuideSection(place, baseImages, await ensureFoodGuideEntries(place))
        : section === "culture"
          ? await buildCultureHeritageSection(place, baseImages)
          : baseImages;
    void runImageRefreshOnce(`destination:${place}:${section}`, () => ensureDestinationSection(place, section)).catch((error) => {
      console.warn(`Destination section refresh failed for "${place}" / "${section}":`, error.message);
    });

    res.json({
      place,
      section,
      images,
      cultureActivities:
        section === "culture"
          ? await ensureCultureActivityImages(place, await ensureCultureActivityEntries(place))
          : undefined,
      cultureActivitiesIntro: section === "culture" ? getCultureActivitiesIntro(place) : undefined,
      aiStatus:
        section === "food"
          ? {
              provider: "gemini",
              configured: geminiStatus.configured,
              working: geminiStatus.working,
              lastCheckedAt: geminiStatus.lastCheckedAt,
              lastError: geminiStatus.lastError,
            }
          : undefined,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/travel/plan", async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");
    const startDate = String(req.query.startDate || "").trim();
    const endDate = String(req.query.endDate || "").trim();
    const durationLabel = String(req.query.durationLabel || "").trim();

    if (!place) {
      return res.status(400).json({ message: "place query is required" });
    }

    if (!startDate || !endDate) {
      return res.status(400).json({ message: "startDate and endDate are required" });
    }

    const tripLength = getTripLengthFromDateRange(startDate, endDate);

    if (!tripLength) {
      return res.status(400).json({ message: "Travel dates are invalid." });
    }

    const travelPlan = await fetchGeminiTravelPlan({
      place,
      startDate,
      endDate,
      durationLabel: durationLabel || tripLength.label,
    });

    return res.json(travelPlan);
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to generate travel plan" });
  }
});

app.get("/api/travel/favorites", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const favorites = await FavoriteTravelPlan.find({ userId: req.authUser._id }).sort({ createdAt: -1 }).limit(100);

    return res.json({
      favorites: favorites.map(sanitizeFavoriteTravelPlan),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load favorite travel plans" });
  }
});

app.post("/api/travel/favorites", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const normalizedFavorite = normalizeFavoriteTravelPlanPayload(req.body);

    if (!normalizedFavorite) {
      return res.status(400).json({ message: "place, startDate, endDate, and a valid plan are required." });
    }

    const favorite = await FavoriteTravelPlan.findOneAndUpdate(
      {
        userId: user._id,
        place: normalizedFavorite.place,
        startDate: normalizedFavorite.startDate,
        endDate: normalizedFavorite.endDate,
      },
      {
        $set: {
          durationLabel: normalizedFavorite.durationLabel,
          plan: normalizedFavorite.plan,
        },
        $setOnInsert: {
          userId: user._id,
          place: normalizedFavorite.place,
          startDate: normalizedFavorite.startDate,
          endDate: normalizedFavorite.endDate,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(201).json({
      message: "Travel plan saved to favorites.",
      favorite: sanitizeFavoriteTravelPlan(favorite),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to save favorite travel plan" });
  }
});

app.delete("/api/travel/favorites/:id", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const favorite = await FavoriteTravelPlan.findOneAndDelete({
      _id: req.params.id,
      userId: req.authUser._id,
    });

    if (!favorite) {
      return res.status(404).json({ message: "Favorite travel plan not found." });
    }

    return res.json({ message: "Favorite travel plan removed." });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to remove favorite travel plan" });
  }
});

app.get("/api/travel/insights", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");
    const startDate = String(req.query.startDate || "").trim();
    const endDate = String(req.query.endDate || "").trim();
    const baseCurrency = String(req.query.baseCurrency || "").trim().toUpperCase();
    const targetCurrency = String(req.query.targetCurrency || "").trim().toUpperCase();

    if (!place) {
      return res.status(400).json({ message: "place query is required" });
    }

    if (startDate && !isIsoDateValue(startDate)) {
      return res.status(400).json({ message: "startDate must be in YYYY-MM-DD format" });
    }

    if (endDate && !isIsoDateValue(endDate)) {
      return res.status(400).json({ message: "endDate must be in YYYY-MM-DD format" });
    }

    const [weatherForecast, exchangeRate] = await Promise.all([
      fetchTravelWeatherForecast({ place, startDate, endDate }),
      fetchTravelExchangeRate(place, baseCurrency, targetCurrency),
    ]);

    res.json({
      place,
      weatherForecast,
      exchangeRate,
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to load travel insights" });
  }
});

app.get("/api/transport/estimates", async (req, res) => {
  try {
    const place = normalizePlace(req.query.place || "");
    const originId = String(req.query.originId || "").trim();
    const destinationId = String(req.query.destinationId || "").trim();

    if (!place) {
      return res.status(400).json({ message: "place query is required" });
    }

    res.json(await fetchTransportEstimates(place, originId, destinationId));
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to load transport estimates" });
  }
});

app.get("/api/flights/search", async (req, res) => {
  try {
    const destination = normalizePlace(req.query.destination || "");
    const fromCountry = String(req.query.fromCountry || "").trim();
    const startDate = String(req.query.startDate || "").trim();
    const endDate = String(req.query.endDate || "").trim();

    if (!destination) {
      return res.status(400).json({ message: "destination query is required" });
    }

    if (!fromCountry) {
      return res.status(400).json({ message: "fromCountry query is required" });
    }

    if (!startDate || !isIsoDateValue(startDate)) {
      return res.status(400).json({ message: "startDate must be in YYYY-MM-DD format" });
    }

    if (endDate && !isIsoDateValue(endDate)) {
      return res.status(400).json({ message: "endDate must be in YYYY-MM-DD format" });
    }

    res.json(await fetchFlightSearchResults({ fromCountry, destination, startDate, endDate }));
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to load flight search results" });
  }
});

app.put("/api/trips/:id", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const trip = await Trip.findOneAndUpdate(
      { _id: req.params.id, userId: req.authUser._id },
      {
        destination: req.body.destination,
        notes: req.body.notes,
        preferences: req.body.preferences,
        visitedDate: req.body.visitedDate,
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!trip) {
      return res.status(404).json({ message: "Trip not found" });
    }

    res.json(trip);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.delete("/api/trips/:id", requireDatabaseConnection, requireAuth, async (req, res) => {
  try {
    const trip = await Trip.findOneAndDelete({
      _id: req.params.id,
      userId: req.authUser._id,
    });

    if (!trip) {
      return res.status(404).json({ message: "Trip not found" });
    }

    res.json({ message: "Trip deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.use(
  "/api/travel/checklist",
  registerTravelChecklistRoutes({
    requireAuth,
    requireDatabaseConnection,
    validateBody,
  })
);

app.use("/api/places", registerPlaceRoutes(Object.keys(TRAVEL_PLACE_CONFIG)));

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  app.listen(process.env.PORT || 5000, () => {
    console.log(`Server running on port ${process.env.PORT || 5000}`);
  });
}

module.exports = app;
