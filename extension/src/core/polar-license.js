/**
 * ThreadVault — Zero-dependency Polar.sh Customer Portal License Key Client
 * Safe for public browser extensions (no organization access token needed).
 * Supports async chrome.storage.local adapters and sync/async test storage.
 */

const PROD_BASE_URL = 'https://api.polar.sh';
const SANDBOX_BASE_URL = 'https://sandbox-api.polar.sh';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export class PolarLicenseError extends Error {
  constructor(message, { code = 'API_ERROR', status = null, retryAfter = null, details = null } = {}) {
    super(message);
    this.name = 'PolarLicenseError';
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
    this.details = details;
  }
}

export function createChromeStorageAdapter(storageArea) {
  return {
    get: (key) =>
      new Promise((resolve) => {
        storageArea.get([key], (result) => resolve(result?.[key] ?? null));
      }),
    set: (key, value) =>
      new Promise((resolve) => {
        storageArea.set({ [key]: value }, () => resolve());
      }),
    remove: (key) =>
      new Promise((resolve) => {
        storageArea.remove([key], () => resolve());
      }),
  };
}

function normalizeStorage(storage) {
  if (!storage) return null;
  if (typeof storage.get === 'function' && typeof storage.set === 'function') {
    return storage;
  }
  if (typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return {
      get: async (key) => {
        const raw = await storage.getItem(key);
        if (!raw) return null;
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
      },
      set: async (key, value) => {
        await storage.setItem(key, JSON.stringify(value));
      },
      remove: async (key) => {
        if (typeof storage.removeItem === 'function') await storage.removeItem(key);
      },
    };
  }
  return null;
}

export class PolarLicenseClient {
  constructor({
    organizationId,
    sandbox = false,
    offlineGraceDays = 7,
    storage = null,
    storageKey = 'threadvault_polar_license',
    fetchImpl = globalThis.fetch,
    now = () => Date.now(),
  } = {}) {
    if (!organizationId || typeof organizationId !== 'string') {
      throw new PolarLicenseError('organizationId is required.', { code: 'INVALID_CONFIG' });
    }
    if (typeof fetchImpl !== 'function') {
      throw new PolarLicenseError('fetch implementation is required.', { code: 'INVALID_CONFIG' });
    }

    this.organizationId = organizationId.trim();
    this.baseUrl = sandbox ? SANDBOX_BASE_URL : PROD_BASE_URL;
    this.offlineGraceDays = offlineGraceDays;
    this.storage = normalizeStorage(storage);
    this.storageKey = storageKey;
    this.fetchImpl = fetchImpl;
    this.now = now;
  }

  async getCachedState() {
    if (!this.storage) return null;
    try {
      const value = await this.storage.get(this.storageKey);
      return value && typeof value === 'object' ? value : null;
    } catch {
      return null;
    }
  }

  async clearCache() {
    if (!this.storage) return;
    try {
      await this.storage.remove(this.storageKey);
    } catch {
      // ignore storage errors
    }
  }

  async _post(path, body) {
    const url = `${this.baseUrl}${path}`;
    let response;
    try {
      response = await this.fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (cause) {
      throw new PolarLicenseError(`Network error contacting Polar API: ${cause?.message ?? cause}`, {
        code: 'NETWORK_ERROR',
        details: cause,
      });
    }

    if (response.status === 204) return null;

    let data = null;
    const text = typeof response.text === 'function' ? await response.text() : '';
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }

    if (!response.ok) {
      const msg = data?.detail || data?.error || data?.message || `Polar API returned HTTP ${response.status}`;
      if (response.status === 404) {
        throw new PolarLicenseError(String(msg), { code: 'INVALID_KEY', status: 404, details: data });
      }
      if (response.status === 403) {
        throw new PolarLicenseError(String(msg), { code: 'ACTIVATION_LIMIT_REACHED', status: 403, details: data });
      }
      if (response.status === 429) {
        const retryHeader = response.headers?.get?.('retry-after') ?? null;
        const retryAfter = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : retryHeader;
        throw new PolarLicenseError('Rate limit exceeded (3 req/sec). Please try again shortly.', {
          code: 'RATE_LIMITED',
          status: 429,
          retryAfter,
          details: data,
        });
      }
      throw new PolarLicenseError(String(msg), { code: 'API_ERROR', status: response.status, details: data });
    }

    return data;
  }

  async activate({ key, label = 'Chrome Browser' } = {}) {
    if (!key || !key.trim()) {
      throw new PolarLicenseError('License key is required.', { code: 'INVALID_INPUT' });
    }
    const cleanKey = key.trim();
    const data = await this._post('/v1/customer-portal/license-keys/activate', {
      key: cleanKey,
      organization_id: this.organizationId,
      label: String(label).trim(),
    });

    const state = {
      key: cleanKey,
      activationId: data?.id ?? null,
      label: String(label).trim(),
      valid: true,
      cachedAt: this.now(),
      data,
    };
    if (this.storage) await this.storage.set(this.storageKey, state);
    return state;
  }

  async validate({ key, activationId } = {}) {
    const cached = await this.getCachedState();
    const cleanKey = (key || cached?.key || '').trim();
    const activeId = activationId ?? cached?.activationId ?? undefined;

    if (!cleanKey) {
      throw new PolarLicenseError('License key is required.', { code: 'INVALID_INPUT' });
    }

    const payload = {
      key: cleanKey,
      organization_id: this.organizationId,
    };
    if (activeId) payload.activation_id = activeId;

    try {
      const data = await this._post('/v1/customer-portal/license-keys/validate', payload);
      const isValid = (data?.status ?? 'granted') === 'granted';
      const cachedAt = this.now();
      if (isValid) {
        if (this.storage) {
          await this.storage.set(this.storageKey, {
            key: cleanKey,
            activationId: activeId ?? null,
            label: cached?.label ?? 'Chrome Browser',
            valid: true,
            cachedAt,
            data,
          });
        }
      } else {
        await this.clearCache();
      }
      return { valid: isValid, offline: false, cachedAt, key: cleanKey, activationId: activeId ?? null, data };
    } catch (error) {
      if (
        error instanceof PolarLicenseError &&
        error.code === 'NETWORK_ERROR' &&
        this.offlineGraceDays > 0 &&
        cached?.valid &&
        cached.key === cleanKey &&
        typeof cached.cachedAt === 'number'
      ) {
        const ageMs = this.now() - cached.cachedAt;
        if (ageMs >= 0 && ageMs <= this.offlineGraceDays * MS_PER_DAY) {
          return {
            valid: true,
            offline: true,
            cachedAt: cached.cachedAt,
            key: cleanKey,
            activationId: cached.activationId ?? null,
            data: cached.data,
          };
        }
      }
      throw error;
    }
  }

  async deactivate({ key, activationId } = {}) {
    const cached = await this.getCachedState();
    const cleanKey = (key || cached?.key || '').trim();
    const activeId = activationId ?? cached?.activationId;

    if (!cleanKey || !activeId) {
      await this.clearCache();
      return { deactivated: true };
    }

    try {
      await this._post('/v1/customer-portal/license-keys/deactivate', {
        key: cleanKey,
        organization_id: this.organizationId,
        activation_id: activeId,
      });
    } finally {
      await this.clearCache();
    }
    return { deactivated: true };
  }
}

export function createPolarLicenseClient(options) {
  return new PolarLicenseClient(options);
}
