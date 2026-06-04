const express = require("express");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");
const Joi = require("joi");
const { AppError } = require("./errors");
const { asyncHandler, sendSuccess, handleMongoDuplicateError } = require("./errorHandler");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const CHECKLIST_RATE_LIMIT_MAX = Number(process.env.CHECKLIST_RATE_LIMIT_MAX || 40);
const CHECKLIST_TIPS_RATE_LIMIT_MAX = Number(process.env.CHECKLIST_TIPS_RATE_LIMIT_MAX || 5);
const CHECKLIST_TIPS_CACHE_DAYS = Number(process.env.CHECKLIST_TIPS_CACHE_DAYS || 60);

const DEFAULT_CHECKLIST_ITEMS = [
  { label: "Passport or ID", category: "documents", sortOrder: 1 },
  { label: "Travel insurance documents", category: "documents", sortOrder: 2 },
  { label: "Flight and hotel confirmations", category: "documents", sortOrder: 3 },
  { label: "Cash and payment cards", category: "documents", sortOrder: 4 },
  { label: "Prescription medications", category: "health", sortOrder: 5 },
  { label: "Basic first aid kit", category: "health", sortOrder: 6 },
  { label: "Phone and charger", category: "electronics", sortOrder: 7 },
  { label: "Power bank", category: "electronics", sortOrder: 8 },
  { label: "Travel adapter", category: "electronics", sortOrder: 9 },
  { label: "Toothbrush and toiletries", category: "toiletries", sortOrder: 10 },
  { label: "Sunscreen", category: "toiletries", sortOrder: 11 },
  { label: "Comfortable walking shoes", category: "clothing", sortOrder: 12 },
  { label: "Light rain jacket or umbrella", category: "clothing", sortOrder: 13 },
];

const FALLBACK_CHECKLIST_TIPS = [
  "Carry prescription medicine in original packaging with the pharmacy label and keep a copy of your prescription.",
  "Liquids, aerosols, and gels in carry-on are usually limited to 100 ml (3.4 oz) per container inside one transparent resealable bag.",
  "Power banks must normally be carried in cabin baggage, not checked luggage.",
  "Keep passport, visa, and insurance documents in your carry-on instead of checked bags.",
  "Pack a small first-aid kit with plasters, pain relief, and any personal allergy medicine.",
  "If you bring skincare or cosmetics in hand luggage, each container should stay within the 100 ml limit.",
  "Take a photo of your passport and booking confirmations as a backup copy.",
  "Check airline and destination rules for medication, food, and battery limits before departure.",
];

const checklistItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      trim: true,
      default: "general",
      maxlength: 40,
    },
    isChecked: {
      type: Boolean,
      default: false,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

checklistItemSchema.index({ userId: 1, label: 1 }, { unique: true });

const checklistTipsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    tips: {
      type: [String],
      default: [],
    },
    source: {
      type: String,
      enum: ["gemini", "fallback"],
      default: "fallback",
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

const TravelChecklistItem = mongoose.models.TravelChecklistItem || mongoose.model("TravelChecklistItem", checklistItemSchema);
const TravelChecklistTips = mongoose.models.TravelChecklistTips || mongoose.model("TravelChecklistTips", checklistTipsSchema);

const createChecklistItemSchema = Joi.object({
  label: Joi.string().trim().min(1).max(120).required(),
  category: Joi.string().trim().max(40).allow("").optional(),
});

const updateChecklistItemSchema = Joi.object({
  label: Joi.string().trim().min(1).max(120).optional(),
  isChecked: Joi.boolean().optional(),
}).or("label", "isChecked");

const checklistRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: CHECKLIST_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many checklist requests. Please try again later.",
  },
});

const checklistTipsRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: CHECKLIST_TIPS_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many checklist tip refresh requests. Please try again later.",
  },
});

const getTipsExpiryDate = () => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + CHECKLIST_TIPS_CACHE_DAYS);
  return expiresAt;
};

const sanitizeChecklistItem = (item) => ({
  id: item._id,
  label: item.label,
  category: item.category,
  isChecked: Boolean(item.isChecked),
  isSample: Boolean(item.isSample),
  sortOrder: item.sortOrder,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

const parseGeminiTextResponse = (result = {}) =>
  (result.candidates || [])
    .flatMap((candidate) => candidate.content?.parts || [])
    .map((part) => part.text || "")
    .join("")
    .trim();

const fetchGeminiChecklistTips = async () => {
  if (!GEMINI_API_KEY) {
    return null;
  }

  const prompt = [
    "You are a practical travel-packing advisor for Southeast Asia trips.",
    "Return JSON only as an object with a tips array.",
    "Each tip must be one concise sentence about packing rules, medication, liquids, batteries, documents, or airport security.",
    "Include examples such as liquid limits (100 ml), medication documentation, power bank cabin rules, and skincare restrictions.",
    "Provide exactly 8 tips.",
    "Do not use markdown and do not include any text outside the JSON object.",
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
    return null;
  }

  const responseText = parseGeminiTextResponse(result);

  if (!responseText) {
    return null;
  }

  try {
    const parsed = JSON.parse(responseText);
    const tips = Array.isArray(parsed?.tips) ? parsed.tips.map((tip) => String(tip).trim()).filter(Boolean) : [];

    return tips.length ? tips.slice(0, 10) : null;
  } catch {
    return null;
  }
};

const ensureDefaultChecklistItems = async (userId) => {
  const existingCount = await TravelChecklistItem.countDocuments({ userId });

  if (existingCount > 0) {
    return;
  }

  await TravelChecklistItem.insertMany(
    DEFAULT_CHECKLIST_ITEMS.map((item) => ({
      userId,
      label: item.label,
      category: item.category,
      isSample: true,
      isChecked: false,
      sortOrder: item.sortOrder,
    }))
  );
};

const getOrCreateChecklistTips = async (userId, { forceRefresh = false } = {}) => {
  const now = new Date();
  const existingTips = await TravelChecklistTips.findOne({ userId });

  if (!forceRefresh && existingTips?.tips?.length && existingTips.expiresAt > now) {
    return {
      tips: existingTips.tips,
      source: existingTips.source,
      expiresAt: existingTips.expiresAt,
      cached: true,
    };
  }

  const generatedTips = await fetchGeminiChecklistTips();
  const tips = generatedTips?.length ? generatedTips : FALLBACK_CHECKLIST_TIPS;
  const source = generatedTips?.length ? "gemini" : "fallback";
  const expiresAt = getTipsExpiryDate();

  const savedTips = await TravelChecklistTips.findOneAndUpdate(
    { userId },
    {
      tips,
      source,
      expiresAt,
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
  );

  return {
    tips: savedTips.tips,
    source: savedTips.source,
    expiresAt: savedTips.expiresAt,
    cached: false,
  };
};

module.exports = ({ requireAuth, requireDatabaseConnection, validateBody }) => {
  const router = express.Router();

  router.use(requireDatabaseConnection, requireAuth, checklistRateLimiter);

  router.get("/", async (req, res) => {
    try {
      const userId = req.authUser._id;

      await ensureDefaultChecklistItems(userId);

      const [items, tipsPayload] = await Promise.all([
        TravelChecklistItem.find({ userId }).sort({ sortOrder: 1, createdAt: 1 }),
        getOrCreateChecklistTips(userId),
      ]);

      res.json({
        items: items.map(sanitizeChecklistItem),
        tips: tipsPayload.tips,
        tipsSource: tipsPayload.source,
        tipsExpiresAt: tipsPayload.expiresAt,
        tipsCached: tipsPayload.cached,
        tipsCacheDays: CHECKLIST_TIPS_CACHE_DAYS,
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to load travel checklist." });
    }
  });

  router.post("/items", validateBody(createChecklistItemSchema), async (req, res) => {
    try {
      const userId = req.authUser._id;
      const label = req.body.label.trim();
      const category = String(req.body.category || "custom").trim() || "custom";
      const highestSortOrder = await TravelChecklistItem.findOne({ userId }).sort({ sortOrder: -1 }).select("sortOrder");
      const sortOrder = Number(highestSortOrder?.sortOrder || 0) + 1;

      const item = await TravelChecklistItem.create({
        userId,
        label,
        category,
        isSample: false,
        isChecked: false,
        sortOrder,
      });

      res.status(201).json({
        message: "Checklist item added.",
        item: sanitizeChecklistItem(item),
      });
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({ message: "This checklist item already exists." });
      }

      res.status(400).json({ message: error.message || "Failed to add checklist item." });
    }
  });

  router.patch("/items/:id", validateBody(updateChecklistItemSchema), async (req, res) => {
    try {
      const userId = req.authUser._id;
      const updates = {};

      if (req.body.label !== undefined) {
        updates.label = req.body.label.trim();
      }

      if (req.body.isChecked !== undefined) {
        updates.isChecked = req.body.isChecked;
      }

      const item = await TravelChecklistItem.findOneAndUpdate({ _id: req.params.id, userId }, updates, {
        new: true,
        runValidators: true,
      });

      if (!item) {
        return res.status(404).json({ message: "Checklist item not found." });
      }

      res.json({
        message: "Checklist item updated.",
        item: sanitizeChecklistItem(item),
      });
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({ message: "This checklist item already exists." });
      }

      res.status(400).json({ message: error.message || "Failed to update checklist item." });
    }
  });

  router.delete("/items/:id", async (req, res) => {
    try {
      const item = await TravelChecklistItem.findOneAndDelete({
        _id: req.params.id,
        userId: req.authUser._id,
      });

      if (!item) {
        return res.status(404).json({ message: "Checklist item not found." });
      }

      res.json({ message: "Checklist item removed." });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to remove checklist item." });
    }
  });

  router.post("/tips/refresh", checklistTipsRateLimiter, async (req, res) => {
    try {
      const tipsPayload = await getOrCreateChecklistTips(req.authUser._id, { forceRefresh: true });

      res.json({
        message: "Travel checklist tips refreshed.",
        tips: tipsPayload.tips,
        tipsSource: tipsPayload.source,
        tipsExpiresAt: tipsPayload.expiresAt,
        tipsCached: tipsPayload.cached,
        tipsCacheDays: CHECKLIST_TIPS_CACHE_DAYS,
      });
    } catch (error) {
      res.status(500).json({ message: error.message || "Failed to refresh checklist tips." });
    }
  });

  return router;
};
