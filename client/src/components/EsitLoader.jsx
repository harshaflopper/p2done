import React from 'react';

// Loading mark: the ESIT owl inside a spinning ring
const EsitLoader = ({ label, size = 64 }) => (
    <div className="flex flex-col items-center gap-4" role="status" aria-label={label || 'Loading'}>
        <div className="relative" style={{ width: size, height: size }}>
            <div className="absolute inset-0 rounded-full bg-retro-white border-2 border-retro-dark shadow-paper"></div>
            <div className="absolute -inset-1.5 rounded-full border-4 border-transparent border-t-retro-dark border-r-retro-dark/40 animate-spin"></div>
            <img src="/brand/esit-owl-192.png" alt="" className="esit-bob absolute inset-[12%] w-[76%] h-[76%] object-contain" />
        </div>
        {label && <p className="text-retro-dark font-black uppercase tracking-widest text-xs">{label}</p>}
    </div>
);

export default EsitLoader;
