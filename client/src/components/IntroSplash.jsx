import React, { useState, useEffect } from 'react';

const STORAGE_KEY = 'introShown';
const SHOW_MS = 1300;
const FADE_MS = 400;

// Shown once per browser session; skipped when the device asks for reduced motion
const shouldShow = () => {
    try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        return !sessionStorage.getItem(STORAGE_KEY);
    } catch {
        return false;
    }
};

const IntroSplash = () => {
    const [visible, setVisible] = useState(shouldShow);
    const [leaving, setLeaving] = useState(false);

    useEffect(() => {
        if (!visible) return;
        try {
            sessionStorage.setItem(STORAGE_KEY, '1');
        } catch {
            // Storage unavailable: the splash just shows again next time
        }
        const leaveTimer = setTimeout(() => setLeaving(true), SHOW_MS);
        const hideTimer = setTimeout(() => setVisible(false), SHOW_MS + FADE_MS);
        return () => {
            clearTimeout(leaveTimer);
            clearTimeout(hideTimer);
        };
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
            className={`fixed inset-0 z-[300] flex items-center justify-center bg-[#66AB96] cursor-pointer transition-all duration-[400ms] ease-in ${leaving ? 'opacity-0 -translate-y-6' : 'opacity-100'}`}
        >
            {/* Graph-paper grid, as in the main layout */}
            <div
                className="absolute inset-0 pointer-events-none opacity-[0.1]"
                style={{
                    backgroundImage: 'linear-gradient(to right, #FFFFFF 1px, transparent 1px), linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)',
                    backgroundSize: '40px 40px'
                }}
            ></div>

            <div className="relative flex flex-col items-center text-center px-6">
                <div className="intro-rise w-28 h-28 rounded-2xl bg-retro-white border-2 border-retro-dark shadow-paper flex items-center justify-center mb-6">
                    <img src="/sit-logo.png" alt="Siddaganga Institute of Technology" className="w-20 h-20 object-contain" />
                </div>
                <div className="intro-rise-delay">
                    <h1 className="text-2xl md:text-3xl font-black text-retro-dark uppercase tracking-tight leading-tight">
                        Siddaganga Institute of Technology
                    </h1>
                    <p className="text-xs md:text-sm font-black text-retro-dark/70 uppercase tracking-[0.3em] mt-2">
                        Faculty Exam Allotment System
                    </p>
                    <div className="mt-6 mx-auto w-48 h-1.5 rounded-full bg-retro-dark/15 overflow-hidden">
                        <div className="intro-bar h-full bg-retro-dark rounded-full"></div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default IntroSplash;
