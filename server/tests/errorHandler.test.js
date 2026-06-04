const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { AppError } = require("../errors");
const { errorHandler, notFoundHandler } = require("../errorHandler");
const { validatePlaceName } = require("../places");

const createMockResponse = () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  return response;
};

describe("AppError", () => {
  it("stores statusCode and message", () => {
    const error = new AppError("Destination not found.", 404);

    assert.equal(error.message, "Destination not found.");
    assert.equal(error.statusCode, 404);
    assert.equal(error.isOperational, true);
  });
});

describe("validatePlaceName", () => {
  const supportedPlaces = ["Sabah", "Central Singapore"];

  it("accepts a supported destination", () => {
    assert.equal(validatePlaceName("Sabah", supportedPlaces), "Sabah");
  });

  it("throws 400 when place is missing", () => {
    assert.throws(() => validatePlaceName("", supportedPlaces), (error) => {
      assert.equal(error.statusCode, 400);
      return true;
    });
  });

  it("throws 404 for unsupported destination", () => {
    assert.throws(() => validatePlaceName("Tokyo", supportedPlaces), (error) => {
      assert.equal(error.statusCode, 404);
      assert.match(error.message, /Tokyo/);
      return true;
    });
  });
});

describe("errorHandler", () => {
  it("returns standardized JSON for AppError", () => {
    const error = new AppError("Authentication required. Please log in again.", 401);
    const response = createMockResponse();

    errorHandler(error, {}, response, () => {});

    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.body, {
      success: false,
      message: "Authentication required. Please log in again.",
    });
  });

  it("maps duplicate key errors to 409", () => {
    const response = createMockResponse();

    errorHandler({ code: 11000 }, {}, response, () => {});

    assert.equal(response.statusCode, 409);
    assert.equal(response.body.success, false);
  });
});

describe("notFoundHandler", () => {
  it("creates a 404 AppError for unknown routes", () => {
    let forwardedError = null;

    notFoundHandler({ method: "GET", originalUrl: "/api/does-not-exist" }, createMockResponse(), (error) => {
      forwardedError = error;
    });

    assert.ok(forwardedError instanceof AppError);
    assert.equal(forwardedError.statusCode, 404);
  });
});
