// A few seconds of memory for the public catalogue reads (packages, events).
//
// Every visitor asks for the same rows and each query is a full round trip to
// the database. Held in this process only: responses stay no-store, so nothing
// priced ever sits in a shared cache. Display only — the price and bonus an
// order gets are always read fresh when it is created.
//
// An admin edit clears it in the instance that handled the edit; any other
// instance catches up within TTL_MS.
const TTL_MS = 15 * 1000;

function createCatalogCache(ttlMs = TTL_MS) {
  let entries = new Map();

  return {
    // `load` takes a node-style callback, like every dbHelpers method.
    read(key, load) {
      const hit = entries.get(key);
      if (hit && hit.expiresAt > Date.now()) return hit.value;

      const value = new Promise((resolve, reject) => {
        load((error, result) => (error ? reject(error) : resolve(result)));
      });
      const entry = { value, expiresAt: Date.now() + ttlMs };
      entries.set(key, entry);
      // A failed read must not be served again.
      value.catch(() => { if (entries.get(key) === entry) entries.delete(key); });
      return value;
    },

    clear() {
      entries = new Map();
    }
  };
}

module.exports = { createCatalogCache };
