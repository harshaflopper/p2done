import React, { useState, useEffect } from 'react';

const STORAGE_KEY = 'esitIntroShown';
const SHOW_MS = 4500;   // intro plays, then
const FADE_MS = 450;    // fades out: about 5 seconds in all
const WAIT_MS = 700;    // longest wait for the logo pictures before starting anyway

const LETTERS = ['e', 's', 'i', 't'];
const LAYERS = [...LETTERS, 'owl', 'tag', 'letters'].map(n => `/brand/esit-intro-${n}.png`);

// Shown once per browser session; skipped when the device asks for reduced motion
const shouldShow = () => {
    try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        return !sessionStorage.getItem(STORAGE_KEY);
    } catch {
        return false;
    }
};

// ESIT opening: the letters rise in one by one, the owl drops onto the T,
// its clock and check eyes light up, a shine runs over ESIT and the tagline opens.
const IntroSplash = () => {
    const [visible, setVisible] = useState(shouldShow);
    const [ready, setReady] = useState(false);
    const [leaving, setLeaving] = useState(false);

    // Load the logo pictures first so the animation never plays on empty space
    useEffect(() => {
        if (!visible) return;
        try {
            sessionStorage.setItem(STORAGE_KEY, '1');
        } catch {
            // Storage unavailable: the intro just shows again next time
        }
        let left = LAYERS.length;
        const done = () => setReady(true);
        const fallback = setTimeout(done, WAIT_MS);
        LAYERS.forEach(src => {
            const img = new Image();
            img.onload = img.onerror = () => { if (--left === 0) done(); };
            img.src = src;
        });
        return () => clearTimeout(fallback);
    }, [visible]);

    useEffect(() => {
        if (!ready) return;
        const leaveTimer = setTimeout(() => setLeaving(true), SHOW_MS);
        const hideTimer = setTimeout(() => setVisible(false), SHOW_MS + FADE_MS);
        return () => {
            clearTimeout(leaveTimer);
            clearTimeout(hideTimer);
        };
    }, [ready]);

    // index.html darkens the page while the intro loads; undo that once it is gone
    useEffect(() => {
        if (!visible) document.documentElement.style.background = '';
    }, [visible]);

    const skip = () => {
        setLeaving(true);
        setTimeout(() => setVisible(false), FADE_MS);
    };

    if (!visible) return null;

    return (
        <div
            onClick={skip}
            role="presentation"
            aria-label="ESIT, Exams of SIT"
            className={`esit-splash fixed inset-0 z-[300] flex items-center justify-center cursor-pointer overflow-hidden ${leaving ? 'esit-leaving' : ''}`}
        >
            {/* Faint graph-paper grid */}
            <div className="esit-grid absolute inset-0 pointer-events-none"></div>

            {ready && (
                <div className="relative flex flex-col items-center px-6">
                    {/* Soft violet glow behind the logo */}
                    <div className="esit-bloom absolute left-1/2 top-[42%] w-[520px] h-[520px] max-w-[110vw] max-h-[110vw] rounded-full pointer-events-none"></div>

                    <div className="esit-stage relative w-[min(80vw,440px)] aspect-[1050/818]">
                        {LETTERS.map((l, i) => (
                            <img key={l} src={`/brand/esit-intro-${l}.png`} alt="" draggable="false"
                                className={`esit-layer esit-letter ${l === 't' ? 'esit-t' : ''}`}
                                style={{ animationDelay: l === 't' ? `${0.05 + i * 0.12}s, 1.2s` : `${0.05 + i * 0.12}s` }} />
                        ))}

                        {/* Shine over the letters only */}
                        <div className="esit-layer esit-shine"></div>

                        <img src="/brand/esit-intro-owl.png" alt="" draggable="false" className="esit-layer esit-owl" />

                        {/* Clock and check eyes light up */}
                        <span className="esit-eye" style={{ left: '73.6%' }}></span>
                        <span className="esit-eye" style={{ left: '86.4%', animationDelay: '1.4s' }}></span>

                        <img src="/brand/esit-intro-tag.png" alt="Exams of SIT" draggable="false" className="esit-layer esit-tag" />
                    </div>

                    <div className="esit-college mt-6 flex items-center gap-3">
                        <span className="w-11 h-11 rounded-full bg-white/95 flex items-center justify-center shadow-[0_0_12px_rgba(255,255,255,0.15)]"><img src="/sit-logo.png" alt="" className="w-9 h-9 object-contain" /></span>
                        <div className="text-left leading-tight">
                            <div className="text-[11px] md:text-xs font-black uppercase tracking-wider text-white/90">Siddaganga Institute of Technology</div>
                            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50">Tumakuru</div>
                        </div>
                    </div>

                    <div style={{ animation: "esitFadeUp 0.4s ease-out 0.2s both" }} className="mt-7 w-40 h-[2px] rounded-full bg-white/10 overflow-hidden">
                        <div className="esit-progress h-full w-full bg-white/70 rounded-full"></div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default IntroSplash;
