(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function q(selector, parent = document) {
    return parent.querySelector(selector);
  }

  function qa(selector, parent = document) {
    return Array.from(parent.querySelectorAll(selector));
  }

  function ensureToast(id = "globalToast") {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(message, options = {}) {
    const { id = "globalToast", ttl = 2200, kind = "info" } = options;
    const el = ensureToast(id);
    el.textContent = message;
    el.dataset.kind = kind;
    el.classList.add("show");
    window.clearTimeout(el._timer);
    el._timer = window.setTimeout(() => el.classList.remove("show"), ttl);
  }

  function splitWords(selector) {
    qa(selector).forEach((node) => {
      if (!node || node.dataset.split === "1") return;
      const original = node.textContent.trim();
      node.dataset.split = "1";
      node.setAttribute("aria-label", original);
      node.textContent = "";
      original.split(/\s+/).forEach((word) => {
        const span = document.createElement("span");
        span.className = "reveal-word";
        span.textContent = word;
        span.setAttribute("aria-hidden", "true");
        node.appendChild(span);
      });
    });
  }

  function initSectionReveal(options = {}) {
    const {
      sectionSelector = ".reveal-section",
      itemSelector = ".reveal-item",
      start = "top 84%",
      y = 16,
      stagger = 0.06,
      once = true
    } = options;

    const sections = qa(sectionSelector);
    if (!sections.length) return;

    if (!window.gsap || reduceMotion) {
      sections.forEach((section) => section.classList.add("is-visible"));
      return;
    }

    if (window.ScrollTrigger) window.gsap.registerPlugin(window.ScrollTrigger);

    sections.forEach((section) => {
      const targets = qa(itemSelector, section);
      if (!targets.length) {
        section.classList.add("is-visible");
        return;
      }
      window.gsap.set(section, { opacity: 1, y: 0 });
      window.gsap.from(targets, {
        opacity: 0,
        y,
        duration: 0.58,
        ease: "power2.out",
        stagger,
        scrollTrigger: window.ScrollTrigger
          ? {
              trigger: section,
              start,
              once
            }
          : undefined
      });
      section.classList.add("is-visible");
    });
  }

  function initSmoothScroll(triggerSelector, targetSelector, offset = 16) {
    const target = typeof targetSelector === "string" ? q(targetSelector) : targetSelector;
    if (!target) return;
    qa(triggerSelector).forEach((trigger) => {
      trigger.addEventListener("click", (event) => {
        event.preventDefault();
        if (window.gsap && window.ScrollToPlugin && !reduceMotion) {
          window.gsap.registerPlugin(window.ScrollToPlugin);
          window.gsap.to(window, {
            duration: 0.7,
            ease: "power2.out",
            scrollTo: { y: target, offsetY: offset }
          });
          return;
        }
        const y = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top: y, behavior: "smooth" });
      });
    });
  }

  function stableCountdown(options) {
    const { targetDate, onTick, onEnd } = options;
    const endTs = typeof targetDate === "number" ? targetDate : new Date(targetDate).getTime();
    let lastSecond = -1;
    let raf = 0;
    let active = true;

    function frame() {
      if (!active) return;
      const now = Date.now();
      const diff = endTs - now;
      if (diff <= 0) {
        if (typeof onEnd === "function") onEnd();
        active = false;
        return;
      }
      const secondBucket = Math.floor(diff / 1000);
      if (secondBucket !== lastSecond) {
        lastSecond = secondBucket;
        const parts = {
          days: Math.floor(diff / 86400000),
          hours: Math.floor((diff % 86400000) / 3600000),
          minutes: Math.floor((diff % 3600000) / 60000),
          seconds: Math.floor((diff % 60000) / 1000)
        };
        if (typeof onTick === "function") onTick(parts, diff);
      }
      raf = window.requestAnimationFrame(frame);
    }

    raf = window.requestAnimationFrame(frame);

    return {
      stop() {
        active = false;
        if (raf) window.cancelAnimationFrame(raf);
      }
    };
  }

  function animateTextSwap(el, nextValue) {
    const value = String(nextValue);
    if (!el || el.dataset.value === value) return;
    el.dataset.value = value;
    if (!window.gsap || reduceMotion) {
      el.textContent = value;
      return;
    }
    window.gsap.timeline()
      .to(el, { opacity: 0.24, scale: 0.92, duration: 0.12, ease: "power1.out" })
      .add(() => { el.textContent = value; })
      .to(el, { opacity: 1, scale: 1, duration: 0.18, ease: "power2.out" });
  }

  function buildWhatsAppLink(number, message) {
    const clean = String(number || "").replace(/\D/g, "");
    return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
  }

  function openWhatsApp(number, message) {
    const link = buildWhatsAppLink(number, message);
    window.open(link, "_blank", "noopener,noreferrer");
    return link;
  }

  async function shareInvite(data, toastId = "globalToast") {
    const shareData = {
      title: data.title || document.title,
      text: data.text || "",
      url: data.url || window.location.href
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        showToast("Invitacion compartida", { id: toastId, kind: "ok" });
        return true;
      } catch (err) {
        if (err && err.name === "AbortError") return false;
      }
    }

    try {
      await navigator.clipboard.writeText(shareData.url);
      showToast("Enlace copiado", { id: toastId, kind: "ok" });
      return true;
    } catch {
      showToast("No se pudo compartir", { id: toastId, kind: "error" });
      return false;
    }
  }

  function downloadICS(config) {
    const {
      filename = "evento.ics",
      title,
      description = "",
      location = "",
      startISO,
      endISO
    } = config;

    const format = (isoString) => {
      const d = new Date(isoString);
      const pad = (n) => String(n).padStart(2, "0");
      return [
        d.getUTCFullYear(),
        pad(d.getUTCMonth() + 1),
        pad(d.getUTCDate()),
        "T",
        pad(d.getUTCHours()),
        pad(d.getUTCMinutes()),
        pad(d.getUTCSeconds()),
        "Z"
      ].join("");
    };

    const content = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//TarjetasInvitacion//ES",
      "BEGIN:VEVENT",
      `UID:${Date.now()}@tarjetas`,
      `DTSTAMP:${format(new Date().toISOString())}`,
      `DTSTART:${format(startISO)}`,
      `DTEND:${format(endISO || startISO)}`,
      `SUMMARY:${title}`,
      `DESCRIPTION:${description.replace(/\n/g, "\\n")}`,
      `LOCATION:${location}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function initMagnetic(selector = ".magnetic") {
    if (reduceMotion || window.matchMedia("(pointer: coarse)").matches) return;
    qa(selector).forEach((el) => {
      el.addEventListener("pointermove", (event) => {
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        el.style.transform = `translate(${x * 10}px, ${y * 10}px)`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.transform = "translate(0, 0)";
      });
    });
  }

  function confettiBurst(anchor, options = {}) {
    const host = anchor || document.body;
    const count = options.count || 22;
    const palette = options.palette || ["#ffd98c", "#fef3d0", "#7edfad", "#fff"];
    const rect = host.getBoundingClientRect();

    for (let i = 0; i < count; i += 1) {
      const dot = document.createElement("span");
      dot.style.position = "fixed";
      dot.style.left = `${rect.left + rect.width / 2}px`;
      dot.style.top = `${rect.top + rect.height / 2}px`;
      dot.style.width = `${Math.random() * 6 + 4}px`;
      dot.style.height = dot.style.width;
      dot.style.borderRadius = "50%";
      dot.style.background = palette[i % palette.length];
      dot.style.zIndex = "1500";
      dot.style.pointerEvents = "none";
      document.body.appendChild(dot);

      const angle = (Math.PI * 2 * i) / count;
      const distance = 40 + Math.random() * 120;
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance - 10;

      if (window.gsap && !reduceMotion) {
        window.gsap.to(dot, {
          x,
          y,
          rotation: Math.random() * 240,
          opacity: 0,
          duration: 0.9 + Math.random() * 0.5,
          ease: "power2.out",
          onComplete: () => dot.remove()
        });
      } else {
        dot.remove();
      }
    }
  }

  function mergeConfig(base, patch) {
    const next = { ...base };
    Object.keys(patch || {}).forEach((key) => {
      const baseVal = next[key];
      const patchVal = patch[key];
      if (
        baseVal &&
        typeof baseVal === "object" &&
        !Array.isArray(baseVal) &&
        patchVal &&
        typeof patchVal === "object" &&
        !Array.isArray(patchVal)
      ) {
        next[key] = mergeConfig(baseVal, patchVal);
      } else if (patchVal !== undefined) {
        next[key] = patchVal;
      }
    });
    return next;
  }

  function parseMaybeJson(value) {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  function toStorageNumber(raw) {
    return String(raw || "").replace(/\D/g, "");
  }

  function normalizeGalleryValue(raw) {
    if (Array.isArray(raw)) {
      return raw
        .map((v) => normalizeImageUrl(String(v || "").trim()))
        .filter(Boolean);
    }
    if (typeof raw === "string") {
      return raw
        .split(/\r?\n|,/)
        .map((v) => normalizeImageUrl(v.trim()))
        .filter(Boolean);
    }
    return [];
  }

  function normalizeImageUrl(raw) {
    const value = String(raw || "").trim();
    if (!value) return "";

    // Google Drive share URL -> direct image URL
    // https://drive.google.com/file/d/<FILE_ID>/view?usp=sharing
    const fileMatch = value.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch && fileMatch[1]) {
      return `https://drive.google.com/uc?export=view&id=${fileMatch[1]}`;
    }

    // https://drive.google.com/open?id=<FILE_ID>
    const openMatch = value.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (/drive\.google\.com\/open/.test(value) && openMatch && openMatch[1]) {
      return `https://drive.google.com/uc?export=view&id=${openMatch[1]}`;
    }

    // Existing uc links: enforce export=view if possible
    if (/drive\.google\.com\/uc\?/.test(value) && openMatch && openMatch[1]) {
      return `https://drive.google.com/uc?export=view&id=${openMatch[1]}`;
    }

    return value;
  }

  function normalizeMediaConfig(config) {
    const next = { ...config };
    if ("heroPhotoUrl" in next) next.heroPhotoUrl = normalizeImageUrl(next.heroPhotoUrl);
    if ("galleryImages" in next) next.galleryImages = normalizeGalleryValue(next.galleryImages);
    return next;
  }

  function emitConfigChanged(config, source = "unknown") {
    window.dispatchEvent(new CustomEvent("invite:configChanged", {
      detail: { config, source }
    }));
  }

  function buildEditorFields() {
    return [
      { name: "eventTitle", label: "Titulo evento", type: "text" },
      { name: "celebrantName", label: "Nombre festejado", type: "text" },
      { name: "dateISO", label: "Fecha ISO", type: "text" },
      { name: "displayDate", label: "Fecha visible", type: "text" },
      { name: "displayTime", label: "Hora visible", type: "text" },
      { name: "locationName", label: "Lugar", type: "text" },
      { name: "mapsUrl", label: "URL Maps", type: "url" },
      { name: "whatsappNumber", label: "WhatsApp", type: "text" },
      { name: "dressCode", label: "Dress code", type: "text" },
      { name: "giftAlias", label: "Alias regalo", type: "text" },
      { name: "heroSubtitle", label: "Subtitulo hero", type: "textarea" },
      { name: "heroPhotoUrl", label: "Foto hero URL", type: "url" },
      { name: "finalMessage", label: "Frase final", type: "textarea" },
      { name: "galleryImages", label: "Galeria URLs (1 por linea)", type: "textarea" },
      { name: "primaryCTA", label: "Texto CTA", type: "text" },
      { name: "themeVariant", label: "Theme variant", type: "select", options: ["", "simple", "premium", "gold"] }
    ];
  }

  function createEditorPanel(runtime) {
    const fields = buildEditorFields();
    const overlay = document.createElement("div");
    overlay.className = "invite-editor";
    overlay.setAttribute("aria-hidden", "true");

    const panel = document.createElement("div");
    panel.className = "invite-editor__panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "Panel de edicion de invitacion");

    panel.innerHTML = `
      <header class="invite-editor__head">
        <div>
          <h2>Editor oculto</h2>
          <p>Personaliza esta invitacion en vivo</p>
        </div>
        <button type="button" data-action="close" aria-label="Cerrar panel">Cerrar</button>
      </header>
      <div class="invite-editor__body">
        <div class="invite-editor__grid"></div>
        <div class="invite-editor__import">
          <label for="inviteEditorJson">Importar JSON (pegar y aplicar)</label>
          <textarea id="inviteEditorJson" rows="6" placeholder='{"eventTitle":"Cumple de Agus"}'></textarea>
          <div class="invite-editor__row">
            <button type="button" data-action="apply-json" aria-label="Aplicar JSON">Aplicar JSON</button>
            <label class="invite-editor__file">
              Cargar archivo
              <input type="file" accept="application/json" data-action="file-json" aria-label="Cargar archivo JSON" />
            </label>
          </div>
        </div>
        <div class="invite-editor__actions">
          <button type="button" data-action="save" aria-label="Guardar configuracion">Guardar</button>
          <button type="button" data-action="reset" aria-label="Restaurar configuracion">Restaurar default</button>
          <button type="button" data-action="export" aria-label="Exportar JSON">Exportar JSON</button>
        </div>
        <p class="invite-editor__help">
          Ayuda: Ctrl+Alt+E abre/cierra. En mobile: triple tap o long-press (800ms) en el titulo principal.<br />
          Los cambios se guardan solo en este dispositivo. No se envia nada a servidores.
        </p>
      </div>
    `;

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    const grid = q(".invite-editor__grid", panel);
    const formControls = {};

    fields.forEach((field) => {
      const wrap = document.createElement("label");
      wrap.className = "invite-editor__field";
      wrap.textContent = field.label;

      let input;
      if (field.type === "textarea") {
        input = document.createElement("textarea");
        input.rows = 3;
      } else if (field.type === "select") {
        input = document.createElement("select");
        field.options.forEach((opt) => {
          const option = document.createElement("option");
          option.value = opt;
          option.textContent = opt || "(vacio)";
          input.appendChild(option);
        });
      } else {
        input = document.createElement("input");
        input.type = field.type || "text";
      }
      input.name = field.name;
      input.setAttribute("aria-label", field.label);
      wrap.appendChild(input);
      grid.appendChild(wrap);
      formControls[field.name] = input;

      input.addEventListener("input", () => {
        const draft = runtime.getConfig();
        if (field.name === "whatsappNumber") {
          draft[field.name] = toStorageNumber(input.value);
        } else if (field.name === "galleryImages") {
          draft[field.name] = normalizeGalleryValue(input.value);
        } else if (field.name === "heroPhotoUrl") {
          draft[field.name] = normalizeImageUrl(input.value);
        } else {
          draft[field.name] = input.value;
        }
        runtime.setConfig(draft, "editor-live", false);
      });
    });

    const jsonBox = q("#inviteEditorJson", panel);
    const focusableSelector = 'button, [href], input, select, textarea';

    function syncInputs(config) {
      fields.forEach((field) => {
        const el = formControls[field.name];
        if (!el) return;
        const value = config[field.name];
        if (field.name === "galleryImages") {
          el.value = Array.isArray(value) ? value.join("\n") : "";
        } else {
          el.value = value == null ? "" : String(value);
        }
      });
    }

    function openPanel() {
      overlay.classList.add("is-open");
      overlay.setAttribute("aria-hidden", "false");
      syncInputs(runtime.getConfig());
      const first = q(focusableSelector, panel);
      if (first) first.focus();
      document.documentElement.classList.add("invite-editor-open");
    }

    function closePanel() {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
      document.documentElement.classList.remove("invite-editor-open");
    }

    function togglePanel() {
      if (overlay.classList.contains("is-open")) closePanel();
      else openPanel();
    }

    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = qa(focusableSelector, panel).filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closePanel();
    });

    panel.addEventListener("click", (event) => {
      const action = event.target && event.target.dataset ? event.target.dataset.action : "";
      if (!action) return;
      if (action === "close") closePanel();
      if (action === "save") {
        runtime.saveCurrent();
        showToast("Config guardada", { kind: "ok" });
      }
      if (action === "reset") {
        runtime.restoreDefaults();
        syncInputs(runtime.getConfig());
        showToast("Config restaurada", { kind: "ok" });
      }
      if (action === "export") {
        runtime.exportJson();
      }
      if (action === "apply-json") {
        const parsed = parseMaybeJson(jsonBox.value.trim());
        if (!parsed || typeof parsed !== "object") {
          showToast("JSON invalido", { kind: "error" });
          return;
        }
        runtime.importJson(parsed);
        syncInputs(runtime.getConfig());
        showToast("JSON aplicado", { kind: "ok" });
      }
    });

    const fileInput = q('[data-action="file-json"]', panel);
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const text = await file.text();
      const parsed = parseMaybeJson(text);
      if (!parsed || typeof parsed !== "object") {
        showToast("Archivo JSON invalido", { kind: "error" });
        return;
      }
      runtime.importJson(parsed);
      syncInputs(runtime.getConfig());
      showToast("Archivo importado", { kind: "ok" });
      fileInput.value = "";
    });

    document.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && event.altKey && key === "e") {
        event.preventDefault();
        togglePanel();
        return;
      }
      if (key === "escape" && overlay.classList.contains("is-open")) {
        event.preventDefault();
        closePanel();
      }
    });

    const heroTitle = q("h1");
    if (heroTitle) {
      let taps = [];
      let pressTimer = null;

      heroTitle.addEventListener("pointerup", () => {
        const now = Date.now();
        taps = taps.filter((ts) => now - ts < 700);
        taps.push(now);
        if (taps.length >= 3) {
          taps = [];
          togglePanel();
        }
      });

      heroTitle.addEventListener("pointerdown", () => {
        pressTimer = window.setTimeout(() => {
          togglePanel();
        }, 800);
      });

      ["pointerup", "pointercancel", "pointerleave"].forEach((eventName) => {
        heroTitle.addEventListener(eventName, () => {
          if (pressTimer) window.clearTimeout(pressTimer);
        });
      });
    }

    return {
      open: openPanel,
      close: closePanel,
      sync: syncInputs
    };
  }

  function bootstrapInviteConfig(options = {}) {
    const storageKey = options.storageKey || window.INVITE_STORAGE_KEY;
    const defaultConfig = mergeConfig({}, options.defaultConfig || window.INVITE_DEFAULT_CONFIG || {});
    const applyFn = options.applyConfigToDOM || window.applyConfigToDOM;
    const urlParamMap = options.urlParamMap || {};

    if (!storageKey || !defaultConfig || typeof applyFn !== "function") {
      return null;
    }

    const savedRaw = localStorage.getItem(storageKey);
    const savedConfig = savedRaw ? parseMaybeJson(savedRaw) : null;

    const params = new URLSearchParams(location.search);
    const paramPatch = {};
    Object.keys(urlParamMap).forEach((paramName) => {
      const fieldName = urlParamMap[paramName];
      const value = params.get(paramName);
      if (value == null || value === "") return;
      paramPatch[fieldName] = fieldName === "whatsappNumber" ? toStorageNumber(value) : value;
    });

    let currentConfig = mergeConfig(defaultConfig, savedConfig || {});
    currentConfig = mergeConfig(currentConfig, paramPatch);
    currentConfig = normalizeMediaConfig(currentConfig);

    function applyAndEmit(source) {
      applyFn(currentConfig);
      emitConfigChanged(currentConfig, source);
    }

    function saveCurrent() {
      localStorage.setItem(storageKey, JSON.stringify(currentConfig));
    }

    function restoreDefaults() {
      currentConfig = mergeConfig({}, defaultConfig);
      currentConfig = normalizeMediaConfig(currentConfig);
      localStorage.removeItem(storageKey);
      applyAndEmit("restore-default");
    }

    function setConfig(nextConfig, source = "set-config", persist = false) {
      currentConfig = mergeConfig(defaultConfig, nextConfig || {});
      currentConfig = normalizeMediaConfig(currentConfig);
      applyAndEmit(source);
      if (persist) saveCurrent();
    }

    function exportJson() {
      const json = JSON.stringify(currentConfig, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "invite-config.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    function importJson(patch) {
      currentConfig = mergeConfig(defaultConfig, patch || {});
      currentConfig = normalizeMediaConfig(currentConfig);
      applyAndEmit("import-json");
    }

    applyAndEmit("init");

    const panel = createEditorPanel({
      getConfig: () => mergeConfig({}, currentConfig),
      setConfig,
      saveCurrent,
      restoreDefaults,
      exportJson,
      importJson
    });

    return {
      storageKey,
      panel,
      getConfig: () => mergeConfig({}, currentConfig),
      setConfig,
      saveCurrent,
      restoreDefaults,
      exportJson,
      importJson
    };
  }

  window.InviteCommon = {
    reduceMotion,
    q,
    qa,
    splitWords,
    ensureToast,
    showToast,
    initSectionReveal,
    initSmoothScroll,
    stableCountdown,
    animateTextSwap,
    buildWhatsAppLink,
    openWhatsApp,
    shareInvite,
    downloadICS,
    initMagnetic,
    confettiBurst,
    mergeConfig,
    bootstrapInviteConfig
  };
})();


