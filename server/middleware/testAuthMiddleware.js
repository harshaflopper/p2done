// Allows only accounts with the 'test' role into the Test Portal API.
// Use after `protect` so req.user is populated.
const testOnly = (req, res, next) => {
    if (req.user && req.user.role === 'test') {
        next();
    } else {
        res.status(401).json({ msg: 'Not authorized for the Test Portal' });
    }
};

module.exports = { testOnly };
