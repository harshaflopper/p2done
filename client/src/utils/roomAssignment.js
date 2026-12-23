// Rooms used when an exam has no room list of its own, in the order they are filled
export const ROOM_LIST = [
    'GJCB101', 'GJCB102', 'GJCB105', 'GJCB106', 'GJCB107', 'GJCB201', 'GJCB202', 'GJCB205', 'GJCB207', 'GJCB208',
    'GJCB301', 'GJCB302', 'GJCB305', 'GJCB307', 'GJCB308', 'GJCB401', 'GJCB402', 'GJCB405', 'GJCB407', 'GJCB408',
    'CSL001', 'CSL002', 'CSL003', 'CSL101', 'CSL102', 'CSL103', 'CSL104', 'CSL105',
    'ISE301', 'ISE302', 'ISE303', 'ISE304', 'ISE305', 'ISE306',
    'E&C201A', 'E&C201B', 'E&C301A', 'E&C301B', 'E&C302', 'E&C402', 'E&C403', 'E&C404', 'E&C405', 'E&C406', 'E&C407',
    'TEL101A', 'TEL101B',
    'MEL102', 'MEL103', 'MEL301', 'MEL302', 'MEL303', 'MEL306', 'MEL307',
    'CHL201', 'CHL202', 'CHL203', 'CHL204'
];

// Places that are not rooms
export const NON_ROOMS = ['Reliever', 'Extra', 'Unassigned'];
const isRoom = (room) => !!String(room || '').trim() && !NON_ROOMS.includes(String(room).trim());
const cleanRoom = (name) => String(name || '').toUpperCase().replace(/[^A-Z0-9&/().\- ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const RESERVED = new Set([...NON_ROOMS.map(r => r.toUpperCase()), 'TATKAL']);
const uniqueRooms = (list) => [...new Set(list.map(cleanRoom))].filter(r => r && !RESERVED.has(r));

// Typed rooms to a list, in order: "GJCB101, GJCB102" or, as in the circular, "GJCB: 101, 102 & 105"
export const parseRooms = (text) => uniqueRooms(String(text || '').split(/\n/).flatMap(line => {
    const at = line.indexOf(':');
    const prefix = at >= 0 ? line.slice(0, at).trim() : '';
    return line.slice(at + 1).split(/[,;]|\s&\s/).map(r => r.trim()).filter(Boolean).map(r => prefix + r);
}));

// The exam's own list first, then the other known rooms for sessions that need more
// (not the halves of a listed room: with E&C301 in the list, E&C301A and E&C301B are the same place)
export const roomPool = (mainList) => {
    const main = uniqueRooms(mainList || []);
    return uniqueRooms([...main, ...ROOM_LIST.filter(r => !/\d[AB]$/.test(r) || !main.includes(r.slice(0, -1)))]);
};

// Rooms in use in a session, one per person in a room
export const roomsInUse = (sessionInfo) => (sessionInfo?.invigilators || []).map(inv => inv.room).filter(isRoom).map(r => r.trim());

// Give a session a different set of rooms without changing the people, relievers or Tatkal. Whoever is in
// a room that stays keeps it; the others get the new rooms in order. null when the number does not match.
export const changeRooms = (sessionInfo, rooms) => {
    if (rooms.length !== roomsInUse(sessionInfo).length || new Set(rooms).size !== rooms.length) return null;
    const free = new Set(rooms);
    const kept = sessionInfo.invigilators.map(inv => isRoom(inv.room) && free.delete(inv.room.trim()));
    const next = [...free];
    return { ...sessionInfo, invigilators: sessionInfo.invigilators.map((inv, i) => (!isRoom(inv.room) || kept[i] ? inv : { ...inv, room: next.shift() })) };
};

// Fill a session's rooms again from the start of the pool, in list order
export const refillRooms = (sessionInfo, pool) => {
    let r = 0;
    if (roomsInUse(sessionInfo).length > pool.length) return null;
    return { ...sessionInfo, invigilators: (sessionInfo.invigilators || []).map(inv => (isRoom(inv.room) ? { ...inv, room: pool[r++] } : inv)) };
};

// One reliever for every 5 rooms, rounded up. A single room needs none, so its second person is a spare.
export const ROOMS_PER_RELIEVER = 5;
const relieversFor = (rooms) => (rooms > 1 ? Math.ceil(rooms / ROOMS_PER_RELIEVER) : 0);

// Places in list order for a session: 'Room', 'Reliever' or 'Extra', one per person.
// Rooms are shared evenly between the relievers (8 rooms: 4 + reliever, 4 + reliever) and whoever is
// left is extra. With too few people, rooms are filled first and the relievers there are share them.
export const seatPlan = (rooms, people, roomsAvailable = ROOM_LIST.length) => {
    const halls = Math.min(rooms, people, roomsAvailable);
    const relievers = Math.min(relieversFor(halls), people - halls);
    const groups = Math.max(1, relievers);
    const plan = [];
    for (let g = 0; g < groups; g++) {
        const size = Math.floor(halls / groups) + (g < halls % groups ? 1 : 0);
        plan.push(...Array(size).fill('Room'));
        if (g < relievers) plan.push('Reliever');
    }
    return [...plan, ...Array(people - plan.length).fill('Extra')];
};

// A session needs rooms when any invigilator has none (blank). 'Unassigned' is set by hand and is left alone.
export const needsRooms = (sessionInfo) =>
    (sessionInfo?.invigilators || []).some(inv => !String(inv.room || '').trim());

// Assign rooms, relievers and extras. With onlyMissing, sessions that already have rooms are not touched.
export const performAllocation = (data, onlyMissing = false, mainList = []) => {
    const pool = roomPool(mainList);
    console.log('Starting randomization logic...');
    const newSessionData = JSON.parse(JSON.stringify(data)); // Deep copy

    Object.keys(newSessionData).forEach(date => {
        Object.keys(newSessionData[date]).forEach(session => {
            const sessionInfo = newSessionData[date][session];
            if (onlyMissing && !needsRooms(sessionInfo)) return;

            if (sessionInfo.invigilators && sessionInfo.invigilators.length > 0) {
                // Shuffle Invigilators
                let invigilators = [...sessionInfo.invigilators];
                for (let i = invigilators.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [invigilators[i], invigilators[j]] = [invigilators[j], invigilators[i]];
                }

                // Assign Rooms
                let numberOfRooms = 0;
                if (sessionInfo.examInfo?.rooms) {
                    numberOfRooms = parseInt(sessionInfo.examInfo.rooms);
                } else if (sessionInfo.rooms) {
                    numberOfRooms = parseInt(sessionInfo.rooms);
                }

                console.log(`Date: ${date}, Session: ${session}, Rooms Configured: ${numberOfRooms}`);

                if (numberOfRooms === 0) {
                    console.warn(`Warning: No rooms configured for ${date} ${session}. All will be Extra.`);
                }

                // Give each person the next hall, or the reliever / extra place, in list order
                let r = 0; // room index in the pool
                seatPlan(numberOfRooms, invigilators.length, pool.length).forEach((seat, i) => {
                    invigilators[i].room = seat === 'Room' ? pool[r++] : seat;
                });

                // Renumber Sl No
                invigilators.forEach((inv, idx) => inv.slNo = idx + 1);

                sessionInfo.invigilators = invigilators;
            }
        });
    });
    return newSessionData;
};
