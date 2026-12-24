/* The one-time unlock. Two kinds of key open the pack:
     NILO-XXXX-XXXX   a code from us (for tips on Trakteer, for gifts). Checked here, without internet.
     anything else   a Gumroad license key. Gumroad is asked whether it was paid and not refunded.
   No server of our own is needed. */
(function () {
  "use strict";
  const local = location.protocol === "file:" || /^(localhost|127\.|\[::1\])/.test(location.hostname);

  const clean = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

  /** A slow hash, so the list of codes in codes.js gives nothing away. */
  async function hashOf(code) {
    const words = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", words.encode(code), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: words.encode("laugh-at-nilo"), iterations: 120000 }, key, 64);
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function open(how) {
    NILO.save.data.unlocked = { how, on: new Date().toISOString().slice(0, 10) };
    NILO.save.keep();
    return { ok: true };
  }

  async function askGumroad(text) {
    const body = new URLSearchParams({ product_id: NILO.config.gumroadProduct, license_key: text.trim(), increment_uses_count: "true" });
    let answer;
    try {
      const response = await fetch("https://api.gumroad.com/v2/licenses/verify", { method: "POST", body });
      answer = await response.json();
    } catch (error) {
      return { ok: false, why: "I can't reach Gumroad to check that key. Try again when you're online." };
    }
    const sale = answer.purchase || {};
    if (!answer.success) return { ok: false, why: "That key doesn't open the pack. Check for a missing letter." };
    if (sale.refunded || sale.chargebacked || (sale.disputed && !sale.dispute_won)) return { ok: false, why: "That purchase was refunded, so its key is closed." };
    if (answer.uses > 12) return { ok: false, why: "That key has been used on too many devices. Write to us and we'll sort it out." };
    return open("gumroad");
  }

  NILO.shop = {
    /** Only on this computer, to try the pack before the shop is open. */
    preview: local,
    sells: () => NILO.config.store === "web",
    isOpen: () => Boolean(NILO.save.data.unlocked),
    canBuy: () => Boolean(NILO.config.buyLink && NILO.config.gumroadProduct),
    openForPreview: () => local && open("preview"),
    async redeem(text) {
      const code = clean(text);
      if (!code) return { ok: false, why: "Paste your key first." };
      if (/^NILO[A-Z0-9]{8}$/.test(code)) {
        if (!(window.crypto && crypto.subtle)) return { ok: false, why: "This browser can't check codes on this page." };
        return NILO.codes.includes(await hashOf(code)) ? open("code") : { ok: false, why: "That code doesn't open the pack. Check for a missing letter." };
      }
      if (!NILO.config.gumroadProduct) return { ok: false, why: "That's not one of our codes. They look like NILO-XXXX-XXXX." };
      return askGumroad(text);
    },
  };
})();
