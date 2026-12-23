import React, { useState } from 'react';
import { parseRooms, roomPool, roomsInUse } from '../utils/roomAssignment';

const SESSIONS = [['morning', 'Morning'], ['afternoon', 'Afternoon']];

// Rooms of one session: remove the ones that are not free and add others until the number matches
const SessionRooms = ({ label, needed, rooms, setRooms, mainList, disabled }) => {
    const [typed, setTyped] = useState('');
    const missing = needed - rooms.length;
    const others = roomPool(mainList).filter(r => !rooms.includes(r));

    const addTyped = (e) => {
        e.preventDefault();
        setRooms([...new Set([...rooms, ...parseRooms(typed)])]);
        setTyped('');
    };

    return (
        <section aria-label={`${label} rooms`} className="rounded-xl border-2 border-retro-dark/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black uppercase">{label}</h4>
                <span className={`text-xs font-black ${missing === 0 ? 'text-emerald-700' : 'text-retro-red'}`}>
                    {needed} needed, {rooms.length} chosen{missing > 0 ? `: add ${missing} more` : missing < 0 ? `: remove ${-missing}` : ''}
                </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
                {rooms.map(r => {
                    const outside = mainList.length > 0 && !mainList.includes(r);
                    return (
                        <span key={r} title={outside ? 'Not in the exam room list' : undefined}
                            className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg border-2 text-[11px] font-black ${outside ? 'bg-amber-50 border-amber-400' : 'bg-slate-100 border-slate-300'}`}>
                            {r}
                            <button onClick={() => setRooms(rooms.filter(x => x !== r))} disabled={disabled} aria-label={`Remove ${r}`} className="text-slate-500 hover:text-retro-red"><i className="bi bi-x"></i></button>
                        </span>
                    );
                })}
            </div>
            <form onSubmit={addTyped} className="flex gap-2">
                <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Add ${label} rooms`} placeholder="Type rooms, e.g. MEL102, MEL103"
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border-2 border-retro-dark/25 bg-white font-bold text-xs" />
                <button type="submit" disabled={disabled || !typed.trim()} className="px-4 py-1.5 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase disabled:opacity-50">Add</button>
            </form>
            {missing > 0 && others.length > 0 && (
                <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-retro-secondary mb-1.5">Not used in this session. Click to add</p>
                    <div className="flex flex-wrap gap-1.5">
                        {others.map(r => (
                            <button key={r} onClick={() => setRooms([...rooms, r])} disabled={disabled} className="px-2.5 py-1 rounded-lg border-2 border-dashed border-retro-dark/30 bg-white hover:border-retro-dark text-[11px] font-black">+ {r}</button>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
};

// Change the rooms of one date. Only room names change; people, relievers and Tatkal stay.
const DayRoomsModal = ({ date, day, mainList, onSave, onClose }) => {
    const sessions = SESSIONS.filter(([key]) => roomsInUse(day[key]).length > 0);
    const [chosen, setChosen] = useState(() => Object.fromEntries(sessions.map(([key]) => [key, [...new Set(roomsInUse(day[key]))]])));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const needed = (key) => roomsInUse(day[key]).length;
    const changed = sessions.map(([key]) => key).filter(key => roomsInUse(day[key]).join() !== chosen[key].join());
    const ready = changed.length > 0 && changed.every(key => chosen[key].length === needed(key));

    const save = async () => {
        setBusy(true);
        setError('');
        try {
            await onSave(date, Object.fromEntries(changed.map(key => [key, chosen[key]])));
            onClose();
        } catch (err) {
            setError(err.response?.data?.msg || err.message || 'Could not save. Try again.');
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-retro-dark/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div role="dialog" aria-label="Rooms of the date" className="bg-retro-white w-full max-w-3xl rounded-xl border-2 border-retro-dark shadow-paper flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b-2 border-retro-dark flex items-center justify-between bg-retro-cream/50 rounded-t-xl">
                    <div>
                        <h3 className="text-lg font-black uppercase tracking-tight">Rooms: {new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h3>
                        <p className="text-[11px] font-bold text-retro-secondary">Remove rooms that are not free and add others. Invigilators, relievers and Tatkal stay the same.</p>
                    </div>
                    <button onClick={onClose} disabled={busy} className="w-9 h-9 rounded-lg hover:bg-retro-dark/5 flex items-center justify-center" aria-label="Close"><i className="bi bi-x-lg"></i></button>
                </div>
                <div className="p-6 space-y-4 overflow-y-auto">
                    {sessions.map(([key, label]) => (
                        <SessionRooms key={key} label={label} needed={needed(key)} rooms={chosen[key]} mainList={mainList} disabled={busy}
                            setRooms={(list) => setChosen(prev => ({ ...prev, [key]: list }))} />
                    ))}
                    {mainList.length > 0 && <p className="text-[11px] font-bold text-amber-700">Rooms in yellow are not in the exam room list. Check that they are free.</p>}
                </div>
                <div className="px-6 py-4 border-t-2 border-retro-dark/20 flex flex-wrap items-center justify-end gap-3">
                    {error && <p className="text-xs font-bold text-retro-red mr-auto">{error}</p>}
                    <button onClick={save} disabled={busy || !ready} className="px-4 py-2 rounded-lg border-2 border-retro-dark bg-retro-dark text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">{busy ? 'Saving...' : 'Save Rooms'}</button>
                </div>
            </div>
        </div>
    );
};

export default DayRoomsModal;
