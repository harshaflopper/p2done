import React, { useContext } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ExamContext from '../context/ExamContext';

const Navbar = () => {
    const { user, logout } = useContext(AuthContext);
    const { selectedExam } = useContext(ExamContext);
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const navLinkClass = ({ isActive }) =>
        `flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all duration-300 border border-transparent ${isActive
            ? 'bg-retro-blue text-white shadow-paper border-retro-dark'
            : 'text-retro-secondary hover:text-retro-blue hover:bg-retro-blue/10'
        }`;

    return (
        <nav className="h-20 px-8 flex items-center justify-between bg-[#66AB96] backdrop-blur-md border-b-2 border-retro-dark sticky top-0 z-50">

            {/* 1. Brand */}
            <div className="flex items-center gap-3 shrink-0">
                <div className="h-14 px-2.5 rounded-xl bg-retro-white border-2 border-retro-dark shadow-paper flex items-center" title="ESIT, Exams of SIT">
                    <img src="/brand/esit-wordmark.png" alt="ESIT" className="h-11 w-auto object-contain" />
                </div>
                <div className="w-0.5 h-10 bg-retro-dark/20 rounded-full"></div>
                <img src="/sit-logo.png" alt="Siddaganga Institute of Technology" className="w-11 h-11 object-contain filter drop-shadow-sm" />
                <div className="hidden lg:block leading-tight">
                    <h1 className="text-xs font-black text-retro-dark tracking-tight uppercase">Siddaganga Institute<br />of Technology</h1>
                    <p className="text-[10px] font-bold text-retro-dark/60 uppercase tracking-[0.2em]">Exams of SIT</p>
                </div>
            </div>

            {/* 2. Navigation Links (Center) */}
            {user && (
                <div className="flex items-center gap-2 bg-retro-white/50 p-1.5 rounded-xl border-2 border-retro-dark/10">
                    {user.role === 'admin' && (
                        <NavLink to="/" end className={navLinkClass}>
                            <i className="bi bi-house-door-fill"></i>
                            <span>Home</span>
                        </NavLink>
                    )}
                    <NavLink to="/faculty" className={navLinkClass}>
                        <i className="bi bi-people-fill"></i>
                        <span>Faculty Details</span>
                    </NavLink>

                    {user.role === 'admin' && (
                        <>
                            {[
                                { to: '/exam-allotment', icon: 'bi-clipboard-data-fill', label: 'Allotment' },
                                { to: '/room-allotment', icon: 'bi-building-fill', label: 'Reports' }
                            ].map(link => selectedExam ? (
                                <NavLink key={link.to} to={link.to} className={navLinkClass}>
                                    <i className={`bi ${link.icon}`}></i>
                                    <span>{link.label}</span>
                                </NavLink>
                            ) : (
                                // Allotment and Reports always work on one exam: choose it on Home first
                                <span
                                    key={link.to}
                                    title="Choose an exam on the Home page first"
                                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-retro-secondary/50 cursor-not-allowed select-none"
                                >
                                    <i className={`bi ${link.icon}`}></i>
                                    <span>{link.label}</span>
                                </span>
                            ))}
                        </>
                    )}
                </div>
            )}

            {/* 3. User Profile & Actions (Right) */}
            <div className="flex items-center gap-4">
                {user && (
                    <div className="flex items-center gap-3 bg-retro-white/80 px-3 py-1.5 rounded-full border-2 border-retro-dark">
                        <div className="flex flex-col items-end leading-none">
                            <span className="text-xs font-black text-retro-dark uppercase">{user.username}</span>
                            <span className="text-[10px] font-bold text-retro-secondary uppercase tracking-wider">{user.role}</span>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-retro-blue border-2 border-retro-dark flex items-center justify-center text-white font-bold text-xs shadow-sm">
                            {user.username.charAt(0).toUpperCase()}
                        </div>
                    </div>
                )}

                {/* Settings (Admin Only) */}
                {user && user.role === 'admin' && (
                    <NavLink to="/settings" className={({ isActive }) =>
                        `w-10 h-10 flex items-center justify-center rounded-full border-2 border-retro-dark transition-all duration-300 ${isActive
                            ? 'bg-retro-dark text-white shadow-paper'
                            : 'bg-retro-white text-retro-dark hover:bg-retro-blue hover:text-white hover:shadow-paper hover:translate-y-[-2px]'
                        }`
                    }>
                        <i className="bi bi-gear-fill text-lg"></i>
                    </NavLink>
                )}

                {/* Logout Button (For Everyone) */}
                {user && (
                    <button
                        onClick={handleLogout}
                        className="w-10 h-10 flex items-center justify-center rounded-full border-2 border-retro-dark bg-retro-red text-white shadow-paper hover:bg-red-600 hover:translate-y-[-2px] transition-all duration-300"
                        title="Logout"
                    >
                        <i className="bi bi-box-arrow-right text-lg"></i>
                    </button>
                )}
            </div>
        </nav>
    );
};

export default Navbar;
