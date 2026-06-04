const express = require("express");
const { AppError, asyncHandler, sendSuccess } = require("./errorHandler");

const normalizePlaceQuery = (value = "") => String(value).trim();

const validatePlaceName = (place, supportedPlaces = []) => {
  const normalizedPlace = normalizePlaceQuery(place);

  if (!normalizedPlace) {
    throw new AppError("place query is required.", 400);
  }

  const isSupported = supportedPlaces.some(
    (supportedPlace) => supportedPlace.toLowerCase() === normalizedPlace.toLowerCase()
  );

  if (!isSupported) {
    throw new AppError(
      `Destination "${normalizedPlace}" is not supported. Please choose a supported Malaysia or Singapore location.`,
      404
    );
  }

  const matchedPlace =
    supportedPlaces.find((supportedPlace) => supportedPlace.toLowerCase() === normalizedPlace.toLowerCase()) ||
    normalizedPlace;

  return matchedPlace;
};

const registerPlaceRoutes = (supportedPlaces = []) => {
  const router = express.Router();

  router.get(
    "/validate",
    asyncHandler(async (req, res) => {
      const place = validatePlaceName(req.query.place, supportedPlaces);

      sendSuccess(res, 200, {
        place,
        message: "Destination is supported.",
      });
    })
  );

  router.get(
    "/supported",
    asyncHandler(async (_req, res) => {
      sendSuccess(res, 200, {
        places: supportedPlaces,
      });
    })
  );

  return router;
};

module.exports = {
  registerPlaceRoutes,
  validatePlaceName,
};
