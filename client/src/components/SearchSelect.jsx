import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

// Dropdown with a search box, used instead of <select> for long lists (faculty, rooms).
// options: [{ value, label, detail?, keywords? }]. The list is rendered in a portal with
// fixed positioning so it is never clipped by scrolling tables or modals.
const SearchSelect = ({
    options,
    value,
    onChange,
    placeholder = 'Select...',
    searchPlaceholder = 'Type to search...',
    className = '',
    buttonClassName = '',
    emptyText = 'No matches'
}) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [highlight, setHighlight] = useState(0);
    const [position, setPosition] = useState(null);
    const buttonRef = useRef(null);
    const panelRef = useRef(null);
    const inputRef = useRef(null);
    const listRef = useRef(null);

    const selected = options.find(o => String(o.value) === String(value));

    const q = query.trim().toLowerCase();
    const filtered = q
        ? options.filter(o => `${o.label} ${o.detail || ''} ${o.keywords || ''}`.toLowerCase().includes(q))
        : options;

    const place = () => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect) return;
        const panelHeight = 320;
        const openUp = rect.bottom + panelHeight > window.innerHeight && rect.top > panelHeight;
        const width = Math.max(rect.width, 260);
        setPosition({
            // Keep the panel inside the window when the button is near the right edge
            left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
            width,
            top: openUp ? undefined : rect.bottom + 4,
            bottom: openUp ? window.innerHeight - rect.top + 4 : undefined
        });
    };

    useEffect(() => {
        if (!open) return;
        inputRef.current?.focus();

        const handleOutside = (e) => {
            if (!panelRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) {
                setOpen(false);
            }
        };
        // Keep the panel attached to the button when a parent scrolls or the window resizes
        const handleMove = (e) => {
            if (panelRef.current?.contains(e.target)) return;
            place();
        };
        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('scroll', handleMove, true);
        window.addEventListener('resize', handleMove);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('scroll', handleMove, true);
            window.removeEventListener('resize', handleMove);
        };
    }, [open]);

    useEffect(() => {
        listRef.current?.children[highlight]?.scrollIntoView({ block: 'nearest' });
    }, [highlight]);

    const openPanel = () => {
        setQuery('');
        const index = options.findIndex(o => String(o.value) === String(value));
        setHighlight(index === -1 ? 0 : index);
        place();
        setOpen(true);
    };

    const choose = (option) => {
        onChange(option.value);
        setOpen(false);
        buttonRef.current?.focus();
    };

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlight(h => Math.min(h + 1, filtered.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight(h => Math.max(h - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (filtered[highlight]) choose(filtered[highlight]);
        } else if (e.key === 'Escape') {
            setOpen(false);
            buttonRef.current?.focus();
        }
    };

    return (
        <div className={className}>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => (open ? setOpen(false) : openPanel())}
                onKeyDown={(e) => {
                    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        openPanel();
                    }
                }}
                className={`w-full flex items-center justify-between gap-2 text-left bg-white outline-none cursor-pointer ${buttonClassName}`}
            >
                <span className={`truncate ${selected ? '' : 'text-retro-secondary/70'}`}>
                    {selected ? selected.label : placeholder}
                </span>
                <i className={`bi bi-chevron-${open ? 'up' : 'down'} text-[10px] text-retro-secondary shrink-0`}></i>
            </button>

            {open && position && createPortal(
                <div
                    ref={panelRef}
                    style={{ position: 'fixed', left: position.left, width: position.width, top: position.top, bottom: position.bottom }}
                    className="z-[200] bg-white rounded-xl border-2 border-retro-dark shadow-paper overflow-hidden flex flex-col max-h-80"
                >
                    <div className="p-2 border-b-2 border-retro-dark/10 relative">
                        <i className="bi bi-search absolute left-5 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                        <input
                            ref={inputRef}
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setHighlight(0);
                            }}
                            onKeyDown={handleKeyDown}
                            placeholder={searchPlaceholder}
                            className="w-full pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/20 focus:border-retro-blue outline-none text-xs font-bold text-retro-dark"
                        />
                    </div>
                    <ul ref={listRef} className="overflow-y-auto py-1">
                        {filtered.length === 0 ? (
                            <li className="px-4 py-3 text-xs font-bold text-retro-secondary text-center">{emptyText}</li>
                        ) : (
                            filtered.map((o, i) => (
                                <li
                                    key={o.value}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => choose(o)}
                                    onMouseEnter={() => setHighlight(i)}
                                    className={`px-4 py-2 cursor-pointer flex items-center justify-between gap-3 ${i === highlight ? 'bg-retro-blue/10' : ''} ${String(o.value) === String(value) ? 'font-black' : ''}`}
                                >
                                    <span className="text-xs font-bold text-retro-dark truncate">{o.label}</span>
                                    {o.detail && <span className="text-[10px] font-bold text-retro-secondary shrink-0">{o.detail}</span>}
                                </li>
                            ))
                        )}
                    </ul>
                </div>,
                document.body
            )}
        </div>
    );
};

export default SearchSelect;
