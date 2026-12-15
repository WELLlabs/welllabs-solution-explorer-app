// Role that matches the persona the user picked on the home page.
// Used by server.js (register, Google sign-in, invites) and the user migrations in utils/.
const roleForPersona = ({ persona, userType }) => {
  if (persona === 'funder' || ['CSR Fund', 'Foundations', 'Philanthropy'].includes(userType)) return 'Funder';
  if (userType === 'NGO') return 'NGO';
  if (persona === 'designer' || userType === 'Consultant') return 'Consultant';
  if (persona === 'govt') return 'GBA';
  return 'Citizen';
};

module.exports = { roleForPersona };
