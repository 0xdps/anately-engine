import assert from "node:assert/strict";
import { it } from "node:test";
import { Store } from "../src/storage.ts";

it("cookieless mode keeps the id in memory and never touches localStorage", () => {
	globalThis.localStorage = {
		getItem: () => assert.fail("read"),
		setItem: () => assert.fail("write"),
		removeItem: () => assert.fail("remove"),
	} as unknown as Storage;
	const store = new Store("acme", "cookieless");
	assert.equal(store.distinctId(), store.distinctId());
});

it("persists the id and user, and rolls the session over after 30 idle minutes", () => {
	const data = new Map<string, string>();
	globalThis.localStorage = {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k),
	} as Storage;
	const store = new Store("acme", "localStorage");
	const id = store.distinctId();
	assert.equal(store.distinctId(), id);
	assert.equal(data.get("anately:acme:id"), id);
	store.setUserId("u1");
	assert.equal(store.userId(), "u1");
	const first = store.session();
	assert.equal(first.isNew, true);
	assert.equal(store.session().isNew, false);
	store.setReplayDecision("record");
	assert.equal(store.session(false).replay, "record");
	data.set("anately:acme:session", JSON.stringify({ id: first.id, last: Date.now() - 31 * 60_000 }));
	assert.notEqual(store.session().id, first.id);
	store.clear();
	assert.equal(store.userId(), null);
});
