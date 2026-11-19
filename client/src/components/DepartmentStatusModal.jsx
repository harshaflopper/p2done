import React, { useState } from 'react';
import axios from 'axios';

// Mark several departments active or inactive in one go.
// faculty: full faculty list (used for the per-department counts)
const DepartmentStatusModal = ({ departments, faculty, onClose, onApplied }) => {
    const [selected, setSelected] = useState([]);
    const [search, setSearch] = useState('');
    const [pending, setPending] = useState(null); // true / false while confirming
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const statsFor = (dept) => {
        const list = faculty.filter(f => f.department === dept);
        return { total: list.length, active: list.filter(f => f.isActive).length };
    };

    const visible = departments.filter(d => d.toLowerCase().includes(search.trim().toLowerCase()));
    const toggle = (dept) => setSelected(prev => prev.includes(dept) ? prev.filter(d => d !== dept) : [...prev, dept]);

    const affected = faculty.filter(f => selected.includes(f.department) && pending !== null && f.isActive !== pending).length;

    const apply = async () => {
        setLoading(true);
        setError('');
        try {
            await axios.patch('/api/faculty/department/status', { departments: selected, isActive: pending });
            onApplied(selected, pending);
            setSelected([]);
            setPending(null);
        } catch (err) {
            console.error('Error updating department status:', err);
            setError(err.response?.data?.msg || 'Failed to update department status');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-retro-dark/80 backdrop-blur-sm transition-opacity">
            <div className="relative bg-white rounded-xl shadow-paper w-full max-w-2xl overflow-hidden border-2 border-retro-dark flex flex-col max-h-[90vh]">
                <div className="px-6 py-5 border-b-2 border-retro-dark bg-retro-blue flex justify-between items-center">
                    <div>
                        <h3 className="text-xl font-black text-white uppercase tracking-tight">Department Status</h3>
                        <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest mt-0.5">Select departments to mark active or inactive</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white transition-colors w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                <div className="px-6 py-4 border-b-2 border-retro-dark/10 bg-retro-white flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                    <div className="relative flex-1">
                        <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-retro-secondary text-xs"></i>
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search department..."
                            className="w-full pl-8 pr-3 py-2 rounded-lg border-2 border-retro-dark/30 bg-white font-bold text-xs outline-none focus:border-retro-blue"
                        />
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setSelected(prev => [...new Set([...prev, ...visible])])}
                            className="px-3 py-2 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider hover:bg-retro-cream/40"
                        >
                            Select All
                        </button>
                        <button
                            onClick={() => setSelected([])}
                            className="px-3 py-2 rounded-lg border-2 border-retro-dark bg-white text-[10px] font-black uppercase tracking-wider hover:bg-retro-cream/40"
                        >
                            Clear
                        </button>
                    </div>
                </div>

                <ul className="flex-1 overflow-y-auto divide-y divide-retro-dark/10 bg-retro-white">
                    {visible.map(dept => {
                        const { total, active } = statsFor(dept);
                        const checked = selected.includes(dept);
                        const status = total === 0 ? 'Empty' : active === total ? 'Active' : active === 0 ? 'Inactive' : 'Mixed';
                        const tone = {
                            Active: 'bg-emerald-100 text-emerald-800 border-emerald-600',
                            Inactive: 'bg-slate-100 text-slate-500 border-slate-300',
                            Mixed: 'bg-amber-100 text-amber-800 border-amber-400',
                            Empty: 'bg-white text-retro-secondary border-retro-dark/20'
                        }[status];
                        return (
                            <li key={dept}>
                                <label className={`flex items-center gap-4 px-6 py-3 cursor-pointer transition-colors ${checked ? 'bg-retro-blue/10' : 'hover:bg-retro-cream/30'}`}>
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggle(dept)}
                                        className="w-4 h-4 accent-[#6FA9C9] cursor-pointer"
                                    />
                                    <span className="flex-1 text-sm font-bold text-retro-dark">{dept}</span>
                                    <span className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">
                                        {active} of {total} active
                                    </span>
                                    <span className={`w-20 text-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border-2 ${tone}`}>
                                        {status}
                                    </span>
                                </label>
                            </li>
                        );
                    })}
                    {visible.length === 0 && (
                        <li className="px-6 py-8 text-center text-xs font-bold text-retro-secondary uppercase tracking-widest">No department matches</li>
                    )}
                </ul>

                <div className="px-6 py-4 bg-retro-cream/30 border-t-2 border-retro-dark/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <span className="text-[10px] font-black uppercase tracking-widest text-retro-secondary">
                        {selected.length} department{selected.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex gap-3">
                        <button
                            onClick={() => setPending(false)}
                            disabled={selected.length === 0}
                            className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-black text-xs uppercase tracking-wider border-2 border-retro-dark bg-white text-retro-dark hover:bg-slate-100 shadow-sm transition-all active:translate-y-[1px] disabled:opacity-40"
                        >
                            <i className="bi bi-toggle-off text-base"></i>
                            Mark Selected Inactive
                        </button>
                        <button
                            onClick={() => setPending(true)}
                            disabled={selected.length === 0}
                            className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-black text-xs uppercase tracking-wider border-2 border-retro-dark bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-all active:translate-y-[1px] disabled:opacity-40"
                        >
                            <i className="bi bi-toggle-on text-base"></i>
                            Mark Selected Active
                        </button>
                    </div>
                </div>

                {/* Confirm step */}
                {pending !== null && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-retro-dark/50 backdrop-blur-sm">
                        <div className="bg-retro-white w-full max-w-sm rounded-xl border-4 border-retro-dark shadow-paper p-6 text-center">
                            <div className={`w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center border-2 border-retro-dark ${pending ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                <i className={`bi ${pending ? 'bi-toggle-on' : 'bi-toggle-off'} text-2xl`}></i>
                            </div>
                            <h4 className="text-lg font-black uppercase tracking-tight text-retro-dark">
                                Mark {pending ? 'Active' : 'Inactive'}?
                            </h4>
                            <p className="text-xs font-bold text-retro-secondary mt-1">
                                {affected} faculty in {selected.length} department{selected.length === 1 ? '' : 's'} will be marked {pending ? 'active' : 'inactive'}:
                            </p>
                            <p className="text-xs font-bold text-retro-dark mt-2 mb-5 max-h-24 overflow-y-auto">{selected.join(', ')}</p>
                            {error && <p className="text-xs font-bold text-retro-red mb-3">{error}</p>}
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setPending(null)}
                                    disabled={loading}
                                    className="flex-1 px-4 py-2.5 rounded-lg border-2 border-retro-dark bg-white font-black text-xs uppercase tracking-wider text-retro-dark hover:bg-retro-cream/40"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={apply}
                                    disabled={loading}
                                    className={`flex-1 px-4 py-2.5 rounded-lg border-2 border-retro-dark font-black text-xs uppercase tracking-wider text-white disabled:opacity-50 ${pending ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-retro-dark hover:bg-retro-dark/90'}`}
                                >
                                    {loading ? 'Saving...' : 'Confirm'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DepartmentStatusModal;
