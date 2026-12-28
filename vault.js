/* ITRSnap snapshot format v1. No persistence, server or remote key recovery.
 * PBKDF2 work factor: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
 * https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey
 * https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams
 */
(() => {
  'use strict';

  const format = 'taxfold-v1';
  const maxBytes = 6 * 1024 * 1024;
  const utf8 = new TextEncoder();
  const header = utf8.encode(format);

  function checkEnvironment(password) {
    if (!globalThis.crypto?.subtle) {
      throw new Error('Encryption is unavailable. Open ITRSnap in a current browser on this device.');
    }
    if (typeof password !== 'string' || password.length > 4096) {
      throw new Error('Enter a passphrase up to 4,096 characters.');
    }
  }

  async function derive(password, salt, purpose) {
    const bytes = utf8.encode(password);
    try {
      const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
      return await crypto.subtle.deriveKey(
        {name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt},
        base, {name: 'AES-GCM', length: 256}, false, [purpose]
      );
    } finally {
      bytes.fill(0);
    }
  }

  function encode(bytes) {
    // Stay below browser argument limits when encoding larger snapshots.
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 8192) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    }
    return btoa(chunks.join(''));
  }

  function decode(text, min, max = min) {
    if (typeof text !== 'string' || text.length > Math.ceil(max / 3) * 4) throw invalid();
    let binary;
    try {
      binary = atob(text);
    } catch {
      throw invalid();
    }
    if (binary.length < min || binary.length > max || btoa(binary) !== text) throw invalid();
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function invalid() {
    return new Error('This file is not a supported ITRSnap snapshot or is damaged.');
  }

  // The app separately validates the restored case fields before applying them.
  function validate(value, depth = 0) {
    if (depth > 64) throw invalid();
    if (depth && (value === null || typeof value === 'boolean' ||
        typeof value === 'string' || Number.isFinite(value))) return;
    if (!value || typeof value !== 'object') throw invalid();
    if (Array.isArray(value)) {
      if (!depth) throw invalid();
      for (const item of value) validate(item, depth + 1);
    } else {
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw invalid();
      for (const key of Object.keys(value)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw invalid();
        validate(value[key], depth + 1);
      }
    }
  }

  async function seal(snapshot, password) {
    checkEnvironment(password);
    if ([...password].length < 12 || !password.trim()) {
      throw new Error('Use a passphrase with at least 12 characters.');
    }
    validate(snapshot);
    const bytes = utf8.encode(JSON.stringify(snapshot));
    try {
      if (bytes.length > maxBytes) throw new Error('The case is too large for the 6 MiB snapshot limit.');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await derive(password, salt, 'encrypt');
      const encrypted = await crypto.subtle.encrypt(
        {name: 'AES-GCM', iv, additionalData: header, tagLength: 128}, key, bytes
      );
      return JSON.stringify({format, salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted))});
    } finally {
      bytes.fill(0);
    }
  }

  async function open(text, password) {
    checkEnvironment(password);
    if (typeof text !== 'string' || text.length > 9 * 1024 * 1024) throw invalid();
    let envelope;
    try {
      envelope = JSON.parse(text);
    } catch {
      throw invalid();
    }
    if (!envelope || envelope.format !== format || Object.keys(envelope).length !== 4) throw invalid();
    const salt = decode(envelope.salt, 16);
    const iv = decode(envelope.iv, 12);
    const ciphertext = decode(envelope.ciphertext, 18, maxBytes + 16);
    const key = await derive(password, salt, 'decrypt');
    let decrypted;
    try {
      decrypted = await crypto.subtle.decrypt(
        {name: 'AES-GCM', iv, additionalData: header, tagLength: 128}, key, ciphertext
      );
    } catch {
      throw new Error('Could not unlock this snapshot. Check the passphrase and file.');
    }
    try {
      const snapshot = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(decrypted));
      validate(snapshot);
      return snapshot;
    } catch {
      throw invalid();
    } finally {
      new Uint8Array(decrypted).fill(0);
    }
  }

  globalThis.TaxVault = Object.freeze({seal, open});
})();
