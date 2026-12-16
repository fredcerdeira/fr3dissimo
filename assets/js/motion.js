// Scroll motion for the portfolio. No dependencies.
//  - nav turns solid after the hero starts scrolling
//  - hero title slides in line by line
//  - [data-reveal] fades up when it enters the viewport (stagger with --d)
//  - [data-parallax="f"] moves at a different speed while scrolling
//  - [data-scrub] draws its accent rule as it crosses the middle of the screen
//  - [data-count] numbers count up and weekly bars grow once the stats load
// Everything is skipped for prefers-reduced-motion.

(function () {
  document.documentElement.dataset.motion = "on";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---- mobile menu ----
  const navEl = document.querySelector(".nav");
  const menuBtn = document.querySelector(".menu-btn");
  if (navEl && menuBtn) {
    const setOpen = (open) => {
      navEl.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    menuBtn.addEventListener("click", () => setOpen(!navEl.classList.contains("open")));
    $$("#site-nav a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && navEl.classList.contains("open")) { setOpen(false); menuBtn.focus(); }
    });
    matchMedia("(min-width: 961px)").addEventListener("change", (e) => e.matches && setOpen(false));
  }

  // ---- copy email ----
  $$("[data-copy]").forEach((btn) => {
    const label = btn.querySelector("[data-copy-label]");
    const status = document.getElementById(btn.getAttribute("aria-describedby"));
    const [copyIcon, doneIcon] = [btn.querySelector("[data-copy-icon]"), btn.querySelector("[data-copied-icon]")];
    let timer;
    btn.addEventListener("click", () => {
      (navigator.clipboard ? navigator.clipboard.writeText(btn.dataset.copy) : Promise.reject()).then(() => {
        btn.style.minWidth = `${btn.offsetWidth}px`;
        label.textContent = "Copied";
        copyIcon.toggleAttribute("hidden", true); doneIcon.toggleAttribute("hidden", false);
        status.textContent = "Email address copied";
        clearTimeout(timer);
        timer = setTimeout(() => {
          label.textContent = btn.dataset.copy;
          copyIcon.toggleAttribute("hidden", false); doneIcon.toggleAttribute("hidden", true);
          status.textContent = "";
          btn.style.minWidth = "";
        }, 2000);
      }, () => getSelection().selectAllChildren(label));
    });
  });
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---- photo sliders ----
  $$("[data-slider]").forEach((slider) => {
    const track = slider.querySelector("[data-slider-track]");
    const slides = $$(".story-slide", track);
    const prevBtn = slider.querySelector("[data-slider-prev]");
    const nextBtn = slider.querySelector("[data-slider-next]");
    const countEl = slider.querySelector("[data-slider-count]");
    const dotsEl = slider.querySelector("[data-slider-dots]");
    const statusEl = slider.querySelector("[data-slider-status]");
    const total = slides.length;
    if (!track || total < 2) return;

    let current = 0;
    const pad = (n) => String(n).padStart(2, "0");

    // Whole-pixel slide widths: fractional widths let a sliver of the previous photo's edge show at the left
    const fit = () => {
      const w = track.clientWidth;
      if (!w) return;
      slides.forEach((s) => { s.style.flex = `0 0 ${w}px`; s.style.width = `${w}px`; });
    };
    fit();
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        fit();
        track.scrollTo({ left: current * track.clientWidth, behavior: "auto" });
      }).observe(track);
    }

    // Build indicator buttons dynamically so adding a slide in HTML just works
    const dots = slides.map((slide, i) => {
      slide.setAttribute("aria-label", `${i + 1} of ${total}`);
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "slider-dot";
      if (i === 0) dot.setAttribute("aria-current", "true");
      dot.setAttribute("aria-label", `Photo ${i + 1} of ${total}`);
      dot.addEventListener("click", () => { goTo(i, true); restartAuto(); });
      dotsEl && dotsEl.appendChild(dot);
      return dot;
    });

    const syncUI = (idx, announce) => {
      current = idx;
      if (countEl) countEl.textContent = `${pad(idx + 1)} / ${pad(total)}`;
      dots.forEach((d, i) => {
        if (i === idx) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      if (announce && statusEl) {
        const alt = slides[idx].querySelector("img")?.alt || "";
        statusEl.textContent = `Photo ${idx + 1} of ${total}${alt ? ": " + alt : ""}`;
      }
    };

    const goTo = (idx, announce = false) => {
      const next = (idx + total) % total;
      track.scrollTo({ left: next * track.clientWidth, behavior: reduce ? "auto" : "smooth" });
      syncUI(next, announce);
    };

    // Auto-advance every 5s when visible, paused on hover/focus/hidden tab, disabled for reduced motion
    let autoTimer = null;
    let inView = true;
    let paused = false;
    const stopAuto = () => { clearInterval(autoTimer); autoTimer = null; };
    const startAuto = () => {
      if (reduce || paused || !inView || document.hidden || autoTimer) return;
      autoTimer = setInterval(() => goTo(current + 1, false), 5000);
    };
    const restartAuto = () => { stopAuto(); startAuto(); };

    prevBtn && prevBtn.addEventListener("click", () => { goTo(current - 1, true); restartAuto(); });
    nextBtn && nextBtn.addEventListener("click", () => { goTo(current + 1, true); restartAuto(); });

    slider.addEventListener("mouseenter", () => { paused = true; stopAuto(); });
    slider.addEventListener("mouseleave", () => { paused = false; startAuto(); });
    slider.addEventListener("focusin", () => { paused = true; stopAuto(); });
    slider.addEventListener("focusout", (e) => {
      if (!slider.contains(e.relatedTarget)) { paused = false; startAuto(); }
    });
    document.addEventListener("visibilitychange", () => (document.hidden ? stopAuto() : startAuto()));

    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        inView ? startAuto() : stopAuto();
      }, { threshold: 0.25 }).observe(slider);
    }

    slider.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1, true); restartAuto(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1, true); restartAuto(); }
      else if (e.key === "Home") { e.preventDefault(); goTo(0, true); restartAuto(); }
      else if (e.key === "End") { e.preventDefault(); goTo(total - 1, true); restartAuto(); }
    });

    let scrollTimer;
    track.addEventListener("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const w = track.clientWidth;
        if (!w) return;
        const idx = clamp(Math.round(track.scrollLeft / w), 0, total - 1);
        if (idx !== current) {
          syncUI(idx, false);
          restartAuto();
        }
      }, 60);
    }, { passive: true });

    syncUI(0, false);
    startAuto();
  });

  // ---- hero title ----
  const hero = document.querySelector(".hero");
  requestAnimationFrame(() => requestAnimationFrame(() => hero && hero.classList.add("ready")));

  // ---- reveal on enter ----
  const reveals = $$("[data-reveal]");
  if (reduce || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("in"));
  } else {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      }),
      // threshold 0: an element taller than the viewport can never reach a ratio above ~0.1
      { rootMargin: "0px 0px -10% 0px", threshold: 0 }
    );
    reveals.forEach((el) => io.observe(el));
  }

  // ---- scroll-driven bits ----
  const nav = document.querySelector(".nav");
  const parallax = $$("[data-parallax]");
  const scrub = $$("[data-scrub]");

  let ticking = false;
  function frame() {
    ticking = false;
    const y = scrollY, vh = innerHeight;
    nav && nav.classList.toggle("scrolled", y > 40);


    if (reduce) return;

    // measure everything first, then write, so the browser lays out once per frame
    const moves = parallax.map((img) => {
      const box = (img.closest("picture") || img).parentElement.getBoundingClientRect();
      if (box.bottom < -200 || box.top > vh + 200) return null;
      const f = parseFloat(img.dataset.parallax) || 0;
      const d = box.top + box.height / 2 - vh / 2;
      // never move further than the image's extra height, so no empty strip shows
      let y = -d * f;
      if (img.closest(".story-photo")) {
        const spare = Math.max(0, img.offsetHeight - box.height);
        y = clamp(y, -spare, 0);
      }
      return [img, y];
    });
    const draws = scrub.map((el) => [el, clamp((vh * 0.85 - el.getBoundingClientRect().top) / (vh * 0.35), 0, 1)]);

    moves.forEach((m) => m && (m[0].style.transform = `translate3d(0, ${m[1].toFixed(1)}px, 0)`));
    // scrub: each item's accent rule draws across as it crosses 50–85% of the viewport
    draws.forEach(([el, t]) => el.style.setProperty("--t", t.toFixed(3)));
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  frame();

  // ---- keep tile numbers inside their tile, whatever font is showing ----
  // Measures each number's final text; if it is wider than the tile, scales the font down.
  const fitNums = () => $$(".tile .num").forEach((n) => {
    n.style.fontSize = "";
    const text = n.dataset.final || n.textContent;
    const m = document.createElement("span");
    m.textContent = text;
    m.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
    n.append(m);
    const need = m.getBoundingClientRect().width, room = n.clientWidth;
    m.remove();
    if (room && need > room) n.style.fontSize = (parseFloat(getComputedStyle(n).fontSize) * room / need) * 0.98 + "px";
  });
  let fitTimer;
  addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitNums, 120); });
  if (document.fonts) document.fonts.ready.then(fitNums);

  // ---- count-up + bars, after stats-loader fills the page ----
  document.addEventListener("stats:filled", () => {
    $$(".tile .num").forEach((n) => (n.dataset.final = n.textContent.trim()));
    fitNums();
    const nf = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
    const counters = $$("[data-count]").map((el) => ({ el, to: parseFloat(el.textContent.replace(/[^\d.]/g, "")) })).filter((c) => !isNaN(c.to));
    const bars = $$("[data-stat-weekly] > *");
    if (reduce || !("IntersectionObserver" in window)) return;

    counters.forEach((c) => (c.el.textContent = "0"));
    bars.forEach((b) => { b.style.transformOrigin = "bottom"; b.style.transform = "scaleY(0)"; b.style.transition = "transform .9s cubic-bezier(.2,.7,.2,1), opacity .2s"; });

    const run = (c) => {
      const start = performance.now(), dur = 1400;
      const step = (now) => {
        const t = clamp((now - start) / dur, 0, 1), e = 1 - Math.pow(1 - t, 3);
        c.el.textContent = nf.format(c.to * e);
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const c = counters.find((x) => x.el === e.target);
      if (c) run(c);
      else $$(":scope > *", e.target).forEach((b, i) => setTimeout(() => (b.style.transform = "none"), i * 50));
    }), { threshold: 0.4 });
    counters.forEach((c) => io.observe(c.el));
    $$("[data-stat-weekly]").forEach((w) => io.observe(w));
  });

  // Partner offer drawers (toggle/slide)
  const partnerBtns = $$("[data-partner-toggle]");
  const partnerPanels = $$("[data-partner-panel]");
  if (partnerBtns.length && partnerPanels.length) {
    const setHint = (b, open) => {
      const hint = b.querySelector(".partner-hint");
      if (hint) hint.textContent = open ? "Close ×" : "Offer +";
    };
    const closeAll = () => {
      partnerBtns.forEach((b) => {
        b.setAttribute("aria-expanded", "false");
        b.classList.remove("is-open");
        setHint(b, false);
      });
      partnerPanels.forEach((p) => {
        p.classList.remove("is-open");
        p.hidden = true;
      });
    };
    const openBtn = () => partnerBtns.find((b) => b.getAttribute("aria-expanded") === "true");
    // closing from inside the drawer hands focus back to the card that opened it
    const closeAndReturn = () => {
      const btn = openBtn();
      closeAll();
      if (btn) btn.focus();
    };
    partnerBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.partnerToggle;
        const panel = partnerPanels.find((p) => p.dataset.partnerPanel === id);
        if (!panel) return;
        const wasOpen = btn.getAttribute("aria-expanded") === "true";
        closeAll();
        if (!wasOpen) {
          btn.setAttribute("aria-expanded", "true");
          btn.classList.add("is-open");
          setHint(btn, true);
          panel.hidden = false;
          requestAnimationFrame(() => {
            panel.classList.add("is-open");
            panel.focus({ preventScroll: true });
            const r = panel.getBoundingClientRect();
            if (r.bottom > window.innerHeight || r.top < 0) {
              panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
            }
          });
        }
      });
    });
    $$("[data-partner-close]").forEach((c) => c.addEventListener("click", closeAndReturn));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openBtn()) closeAndReturn(); });

    const status = document.querySelector("[data-coupon-status]");
    const announce = (msg) => { if (status) { status.textContent = ""; setTimeout(() => (status.textContent = msg), 50); } };
    $$("[data-copy-coupon]").forEach((btn) => {
      const done = (label, msg) => {
        btn.textContent = label;
        announce(msg);
        setTimeout(() => { btn.textContent = "Copy"; }, 2400);
      };
      // no clipboard access (http, old browser, denied): select the code so it can be copied by hand
      const fallback = (code) => {
        const el = btn.closest(".coupon-box")?.querySelector(".coupon-code");
        if (el) {
          const range = document.createRange();
          range.selectNodeContents(el);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
        done("Selected", `Couldn't copy automatically. Coupon ${code} is selected, copy it manually.`);
      };
      btn.addEventListener("click", () => {
        const code = btn.dataset.copyCoupon;
        if (!navigator.clipboard) return fallback(code);
        navigator.clipboard.writeText(code).then(() => done("Copied!", `Coupon ${code} copied.`), () => fallback(code));
      });
    });
  }

  // ---- mark the nav link for the section in view ----
  const navLinks = $$('.nav nav a[href^="#"]');
  const sections = navLinks.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
  if (sections.length && "IntersectionObserver" in window) {
    const visible = new Set();
    const mark = () => {
      const current = sections.find((s) => visible.has(s));
      navLinks.forEach((a) => {
        if (current && a.getAttribute("href") === `#${current.id}`) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    };
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
      mark();
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach((s) => spy.observe(s));
  }
})();
