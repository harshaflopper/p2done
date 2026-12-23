import React, { useState } from 'react';
import { parseRooms, roomPool, roomsInUse } from '../utils/roomAssignment';

// The rooms given for the exam (the circular), in the order they are filled.
// Sessions that need more than these take the other known rooms after them.
const RoomListModal = ({ savedList, sessionData, onSave, onClose }) => {
    const [text, setText] = useState(() => (savedList.length ? savedList : roomPool([])).join(', '));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const rooms = parseRooms(text);
    const mostNeeded = Math.max(0, ...Object.values(sessionData).flatMap(day => Object.values(day).map(s => roomsInUse(s).length)));

    const save = async (useOnDates) => {
        if (rooms.length === 0) { setError('Type at least one room.'); return; }
        if (useOnDates && !window.confirm('Give every date from today these rooms, in this order?\n\nInvigilators, dates, relievers and Tatkal stay the same, but people get different rooms, and rooms changed for a single date are replaced.')) return;
        setBusy(true);
        setError('');
        try {
            await onSave(rooms, useOnDates);
            onClose();
        } catch (err) {
            setError(err.response?.data?.msg || err.message || 'Could not save. Try again.');
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-retro-dark/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div role="dialog" aria-label="Room list" className="bg-retro-white w-full max-w-2xl rounded-xl border-2 border-retro-dark shadow-paper flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b-2 border-retro-dark flex items-center justify-between bg-retro-cream/50 rounded-t-xl">
                    <div>
                        <h3 className="text-lg font-black uppercase tracking-tight">Room List</h3>
                        <p className="text-[11px] font-bold text-retro-secondary">Rooms given for this exam. They are filled in this order.</p>
                    </div>
                    <button onClick={onClose} disabled={busy} className="w-9 h-9 rounded-lg hover:bg-retro-dark/5 flex items-center justify-center" aria-label="Close"><i className="bi bi-x-lg"></i></button>
                </div>
                <div className="p-6 space-y-3 overflow-y-auto">
                    <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} aria-label="Rooms in order"
                        className="w-full px-3 py-2 rounded-lg border-2 border-retro-dark bg-white font-bold text-xs leading-relaxed" />
                    <p className="text-[11px] font-bold text-retro-secondary">
                        Put a comma between rooms. You can also type a line as in the circular, for example <span className="text-retro-dark">GJCB: 101, 102, 105</span>
                    </p>
                    <p className={`text-xs font-black ${rooms.length < mostNeeded ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {rooms.length} rooms. The biggest session needs {mostNeeded}
                        {rooms.length < mostNeeded ? `, so it takes ${mostNeeded - rooms.length} other rooms after these. Check them with the Rooms button on that date.` : '.'}
                    </p>
                    {error && <p className="text-xs font-bold text-retro-red">{error}</p>}
                </div>
                <div className="px-6 py-4 border-t-2 border-retro-dark/20 flex flex-wrap justify-end gap-2">
                    <button onClick={() => save(false)} disabled={busy} className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-white text-xs font-black uppercase tracking-wider disabled:opacity-50">Save List Only</button>
                    <button onClick={() => save(true)} disabled={busy} className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">{busy ? 'Saving...' : 'Save & Use on All Dates'}</button>
                </div>
            </div>
        </div>
    );
};

export default RoomListModal;
