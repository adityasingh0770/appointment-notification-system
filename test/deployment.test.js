import test from "node:test";
import assert from "node:assert/strict";
import { publicBaseUrl } from "../config/public-url.js";

test("Render's HTTPS public origin is used behind its HTTP reverse proxy", () => {
    assert.equal(publicBaseUrl({ RENDER_EXTERNAL_URL: "https://clinic-demo.onrender.com" }), "https://clinic-demo.onrender.com");
});

test("an explicit custom public origin takes precedence over the provider URL", () => {
    assert.equal(publicBaseUrl({ PUBLIC_BASE_URL: "https://clinic.example/", RENDER_EXTERNAL_URL: "https://clinic-demo.onrender.com" }), "https://clinic.example");
    assert.equal(publicBaseUrl({}), null);
});

test("unsupported schemes and credentials cannot become a public sharing origin", () => {
    assert.throws(() => publicBaseUrl({ PUBLIC_BASE_URL: "javascript:alert(1)" }));
    assert.throws(() => publicBaseUrl({ PUBLIC_BASE_URL: "https://user:secret@clinic.example" }));
    assert.throws(() => publicBaseUrl({ PUBLIC_BASE_URL: "not a URL" }));
});
