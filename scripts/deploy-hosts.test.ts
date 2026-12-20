import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deployFlags, hosts } from "./deploy-hosts.ts";

describe("deploy hosts", () => {
	it("adds nothing when no domain is set", () => {
		assert.deepEqual(deployFlags({}), []);
	});

	it("derives manage. and event. from the domain", () => {
		assert.deepEqual(hosts({ ANATELY_DOMAIN: "Example.com" }), {
			manage: "manage.example.com",
			event: "event.example.com",
		});
		assert.deepEqual(deployFlags({ ANATELY_DOMAIN: "example.com" }), [
			"--domain",
			"manage.example.com",
			"--var",
			"ANATELY_PUBLIC_URL:https://manage.example.com",
			"--domain",
			"event.example.com",
			"--var",
			"ANATELY_EVENT_URL:https://event.example.com",
		]);
	});

	it("lets either host be overridden, or set without a domain", () => {
		assert.deepEqual(hosts({ ANATELY_DOMAIN: "example.com", ANATELY_EVENT_HOST: "hits.example.net" }), {
			manage: "manage.example.com",
			event: "hits.example.net",
		});
		assert.deepEqual(deployFlags({ ANATELY_MANAGE_HOST: "dash.example.com" }), [
			"--domain",
			"dash.example.com",
			"--var",
			"ANATELY_PUBLIC_URL:https://dash.example.com",
		]);
	});

	it("rejects anything that is not a bare hostname", () => {
		assert.throws(() => hosts({ ANATELY_DOMAIN: "https://example.com" }), /bare hostname/);
		assert.throws(() => hosts({ ANATELY_DOMAIN: "a.com; rm -rf /" }), /bare hostname/);
	});
});
