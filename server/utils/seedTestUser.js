const User = require('../models/User');

// Ensures the default Test Portal account exists (test / test123)
const seedTestUser = async () => {
    try {
        const exists = await User.findOne({ username: 'test' });
        if (!exists) {
            await User.create({
                username: 'test',
                password: 'test123',
                role: 'test'
            });
            console.log('Test portal user created (test / test123)');
        }
    } catch (err) {
        console.error('Test user seed failed:', err.message);
    }
};

module.exports = seedTestUser;
