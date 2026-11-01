import React, { useState } from 'react';
import { getDesignationGroup } from '../../hooks/useTestAllocation';

// Step 2 of the Test Portal: unlocked faculty grouped by department.
// - Drag a faculty card into Test Coordinator or Squad to keep them off duty
// - Disable a single faculty member, or a whole department with Disable All

const BADGE_STYLES = {
    PROFESSOR: 'bg-purple-100 text-purple-800 border-purple-300',
    ASSOCIATE: 'bg-blue-100 text-blue-800 border-blue-300',
    ASSISTANT: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    OTHER: 'bg-retro-cream/80 text-retro-dark border-retro-dark/20'
};

const FacultyCard = ({ fac, isDisabled, onToggle, onRemove, draggable = true }) => {
    const group = getDesignationGroup(fac.designation);
    const offline = !fac.isActive;

    return (
        <div
            draggable={draggable && !offline}
            onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', fac._id);
                e.dataTransfer.effectAllowed = 'move';
            }}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg border-2 transition-all ${offline || isDisabled
                ? 'bg-slate-50 border-slate-200 opacity-60'
                : 'bg-retro-white border-retro-border hover:border-retro-blue cursor-grab active:cursor-grabbing'
                }`}
            title={offline ? 'Offline in Faculty Directory' : 'Drag to Test Coordinator or Squad'}
        >
            {draggable && !offline && <i className="bi bi-grip-vertical text-retro-secondary/60"></i>}
            <div className="flex-1 min-w-0">
                <div className={`font-bold text-sm truncate ${isDisabled || offline ? 'text-slate-500 line-through' : 'text-retro-dark'}`}>{fac.name}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black border uppercase tracking-wide ${BADGE_STYLES[group]}`}>
                        {fac.designation || 'Lecturer'}
                    </span>
                    <span className="text-[10px] font-bold text-retro-secondary">{fac.initials}</span>
                </div>
            </div>
            {onRemove && (
                <button onClick={onRemove} className="w-7 h-7 flex items-center justify-center rounded-lg border-2 border-retro-dark/20 text-retro-secondary hover:bg-retro-red hover:text-white hover:border-retro-dark transition-colors" title="Move back to pool">
                    <i className="bi bi-x-lg text-xs"></i>
                </button>
            )}
            {onToggle && (
                offline ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border-2 bg-slate-50 text-slate-500 border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                        Offline
                    </span>
                ) : (
                    <button
                        onClick={onToggle}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border-2 transition-all ${!isDisabled
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-600 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                            }`}
                    >
                        <span className={`w-1.5 h-1.5 rounded-full ${!isDisabled ? 'bg-emerald-600' : 'bg-slate-400'}`}></span>
                        {!isDisabled ? 'Active' : 'Disabled'}
                    </button>
                )
            )}
        </div>
    );
};

const DropZone = ({ title, subtitle, icon, accent, members, onDropId, onRemove }) => {
    const [isOver, setIsOver] = useState(false);

    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
            onDragLeave={() => setIsOver(false)}
            onDrop={(e) => {
                e.preventDefault();
                setIsOver(false);
                const id = e.dataTransfer.getData('text/plain');
                if (id) onDropId(id);
            }}
            className={`bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden transition-all ${isOver ? 'translate-y-[-2px] ring-4 ring-retro-blue/30' : ''}`}
        >
            <div className={`px-5 py-4 border-b-2 border-retro-dark flex items-center justify-between ${accent}`}>
                <div className="flex items-center gap-3">
                    <i className={`bi ${icon} text-lg`}></i>
                    <div>
                        <h4 className="font-black uppercase text-sm tracking-tight leading-none">{title}</h4>
                        <p className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-80">{subtitle}</p>
                    </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white text-retro-dark border-2 border-retro-dark text-xs font-black">{members.length}</span>
            </div>
            <div className={`p-4 space-y-2 min-h-[120px] ${isOver ? 'bg-retro-blue/5' : ''}`}>
                {members.length === 0 ? (
                    <div className="h-[88px] rounded-lg border-2 border-dashed border-retro-dark/20 flex items-center justify-center text-[10px] font-black text-retro-secondary uppercase tracking-widest text-center px-4">
                        Drop faculty here
                    </div>
                ) : (
                    members.map(fac => (
                        <FacultyCard key={fac._id} fac={fac} onRemove={() => onRemove(fac._id)} />
                    ))
                )}
            </div>
        </div>
    );
};

const TestRosterBoard = ({
    unlockedFaculty,
    departments,
    coordinators,
    setCoordinators,
    squad,
    setSquad,
    disabled,
    setDisabled
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [poolOver, setPoolOver] = useState(false);

    const byId = Object.fromEntries(unlockedFaculty.map(f => [f._id, f]));
    const assigned = new Set([...coordinators, ...squad]);

    const moveTo = (target, id) => {
        if (!byId[id] || !byId[id].isActive) return;
        setCoordinators(prev => target === 'coordinator' ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id));
        setSquad(prev => target === 'squad' ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id));
        // Someone on coordinator/squad duty is excluded anyway; clear the disabled flag
        if (target !== 'pool') setDisabled(prev => prev.filter(x => x !== id));
    };

    const toggleDisabled = (id) => {
        setDisabled(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const setDepartmentDisabled = (dept, disable) => {
        const ids = unlockedFaculty.filter(f => f.department === dept && f.isActive && !assigned.has(f._id)).map(f => f._id);
        setDisabled(prev => {
            const rest = prev.filter(x => !ids.includes(x));
            return disable ? [...rest, ...ids] : rest;
        });
    };

    const matchesSearch = (fac) => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return true;
        return fac.name.toLowerCase().includes(q) ||
            (fac.initials || '').toLowerCase().includes(q) ||
            (fac.designation || '').toLowerCase().includes(q);
    };

    const sortFaculty = (list) => [...list].sort((a, b) => {
        const order = { PROFESSOR: 0, ASSOCIATE: 1, ASSISTANT: 2, OTHER: 3 };
        const diff = order[getDesignationGroup(a.designation)] - order[getDesignationGroup(b.designation)];
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    const membersOf = (ids) => ids.map(id => byId[id]).filter(Boolean);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Pool */}
            <div
                className={`lg:col-span-2 space-y-6 rounded-xl transition-all ${poolOver ? 'ring-4 ring-retro-blue/30' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setPoolOver(true); }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPoolOver(false); }}
                onDrop={(e) => {
                    e.preventDefault();
                    setPoolOver(false);
                    const id = e.dataTransfer.getData('text/plain');
                    if (id) moveTo('pool', id);
                }}
            >
                <div className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-2">
                        <i className="bi bi-funnel-fill text-retro-blue text-lg"></i>
                        <h4 className="font-black text-retro-dark uppercase text-sm">Unlocked Faculty</h4>
                    </div>
                    <div className="relative w-full md:w-64">
                        <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                        <input
                            type="text"
                            placeholder="Search name/initials..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue transition-colors"
                        />
                    </div>
                </div>

                {departments.map(dept => {
                    const deptFaculty = unlockedFaculty.filter(f => f.department === dept && !assigned.has(f._id));
                    const toggleable = deptFaculty.filter(f => f.isActive);
                    const activeCount = toggleable.filter(f => !disabled.includes(f._id)).length;
                    const allDisabled = toggleable.length > 0 && activeCount === 0;
                    const visible = sortFaculty(deptFaculty.filter(matchesSearch));

                    return (
                        <div key={dept} className="bg-retro-white rounded-xl shadow-paper border-2 border-retro-dark overflow-hidden">
                            <div className="bg-retro-cream px-5 py-4 border-b-2 border-retro-dark flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                <div>
                                    <h4 className="font-black text-retro-dark text-lg uppercase tracking-tight leading-none">{dept}</h4>
                                    <p className="text-[10px] font-bold text-retro-secondary uppercase tracking-widest mt-1">
                                        {activeCount} of {deptFaculty.length} available for duty
                                    </p>
                                </div>
                                <button
                                    onClick={() => setDepartmentDisabled(dept, !allDisabled)}
                                    disabled={toggleable.length === 0}
                                    className={`px-4 py-2 rounded-lg font-black text-xs uppercase tracking-wider border-2 border-retro-dark shadow-sm transition-all active:translate-y-[1px] flex items-center gap-2 disabled:opacity-40 ${allDisabled
                                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                        : 'bg-white text-retro-red hover:bg-retro-red hover:text-white'
                                        }`}
                                >
                                    <i className={`bi ${allDisabled ? 'bi-toggle-on' : 'bi-toggle-off'}`}></i>
                                    {allDisabled ? 'Enable All' : 'Disable All'}
                                </button>
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                                {visible.length === 0 ? (
                                    <div className="md:col-span-2 py-6 text-center text-xs font-bold text-retro-secondary uppercase tracking-widest">No faculty to show</div>
                                ) : (
                                    visible.map(fac => (
                                        <FacultyCard
                                            key={fac._id}
                                            fac={fac}
                                            isDisabled={disabled.includes(fac._id)}
                                            onToggle={() => toggleDisabled(fac._id)}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Exclusion zones */}
            <div className="space-y-6 lg:sticky lg:top-44">
                <DropZone
                    title="Test Coordinator"
                    subtitle="No invigilation duty"
                    icon="bi-person-badge-fill"
                    accent="bg-retro-blue text-white"
                    members={membersOf(coordinators)}
                    onDropId={(id) => moveTo('coordinator', id)}
                    onRemove={(id) => moveTo('pool', id)}
                />
                <DropZone
                    title="Squad"
                    subtitle="No invigilation duty"
                    icon="bi-shield-fill-check"
                    accent="bg-retro-red text-white"
                    members={membersOf(squad)}
                    onDropId={(id) => moveTo('squad', id)}
                    onRemove={(id) => moveTo('pool', id)}
                />
            </div>
        </div>
    );
};

export default TestRosterBoard;
