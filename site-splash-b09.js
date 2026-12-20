(function () {
    "use strict";

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    try {
        if (sessionStorage.getItem("montesanoSplashSeen")) return;
        sessionStorage.setItem("montesanoSplashSeen", "1");
    } catch (error) {
        return;
    }

    const splash = document.createElement("div");
    splash.id = "montesano-splash";
    splash.setAttribute("aria-hidden", "true");

    const logo = document.createElement("img");
    logo.src = "montesano-brand-only.png";
    logo.alt = "";

    splash.appendChild(logo);
    document.body.appendChild(splash);

    function dismiss() {
        splash.remove();
        document.removeEventListener("keydown", dismiss);
        document.removeEventListener("pointerdown", dismiss);
    }

    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    window.setTimeout(dismiss, 3550);
})();










(function () {
    "use strict";

    const frame = document.getElementById("montesano-ripple-frame");
    if (!frame) return;

    function alignBrand() {
        const splash = document.getElementById("montesano-splash");
        if (!splash) return;

        try {
            const original = frame.contentDocument.querySelector("img");
            const logo = splash.querySelector("img");
            if (!original || !logo) return;

            const outer = frame.getBoundingClientRect();
            const inner = original.getBoundingClientRect();

            if (!inner.width || !inner.height) return;

            logo.style.left = (outer.left + frame.clientLeft + inner.left) + "px";
            logo.style.top = (outer.top + frame.clientTop + inner.top) + "px";
            logo.style.width = inner.width + "px";
            logo.style.height = (inner.height * 550 / 944) + "px";
        } catch (error) {
            console.warn("Splash alignment unavailable", error);
        }
    }

    frame.addEventListener("load", alignBrand);
    window.addEventListener("resize", alignBrand);
    alignBrand();
    requestAnimationFrame(alignBrand);
})();



