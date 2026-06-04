const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");

let app;

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-for-automated-tests";
  app = require("../server");
});

after(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

describe("Centralized API error responses", () => {
  it("returns 404 for unknown routes", async () => {
    const response = await request(app).get("/api/this-route-does-not-exist");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /Route not found/);
  });

  it("returns 404 for unsupported destination validation", async () => {
    const response = await request(app).get("/api/places/validate").query({ place: "Tokyo" });

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /Tokyo/);
  });

  it("returns 400 when destination validation is missing place", async () => {
    const response = await request(app).get("/api/places/validate");

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /place query is required/);
  });

  it("returns 200 for supported destination validation", async () => {
    const response = await request(app).get("/api/places/validate").query({ place: "Sabah" });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.place, "Sabah");
  });

  it("returns 401 for checklist without JWT", async () => {
    const response = await request(app).get("/api/travel/checklist");

    assert.ok([401, 503].includes(response.status));
    assert.equal(response.body.success, false);
    assert.ok(response.body.message);
  });

  it("returns 400 for invalid login body", async () => {
    const response = await request(app).post("/api/auth/login").send({
      username: "demo-user",
      password: "123",
    });

    assert.ok([400, 503].includes(response.status));
    assert.equal(response.body.success, false);
    assert.ok(response.body.message);
  });

  it("returns 401 for invalid login credentials when database is connected", async () => {
    if (mongoose.connection.readyState !== 1) {
      return;
    }

    const response = await request(app).post("/api/auth/login").send({
      username: "definitely-not-a-real-user@example.com",
      password: "wrong-password-123",
    });

    assert.equal(response.status, 401);
    assert.match(response.body.message, /Invalid username or password/);
  });
});
